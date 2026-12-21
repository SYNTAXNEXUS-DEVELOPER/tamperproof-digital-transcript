"""Controlled reset of demo/seeded data and clean initialization of the sole Super Admin."""

from datetime import timedelta
import secrets

from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone
from django.utils.encoding import force_bytes
from django.utils.http import urlsafe_base64_encode

from academics.models import (
    AcademicSession,
    Course,
    CourseRegistration,
    Department,
    Faculty,
    Programme,
    Semester,
    StaffProfile,
    StudentProfile,
    StudentResult,
)
from accounts.models import (
    EmailVerificationToken,
    InstitutionalSettings,
    MFASession,
    Notification,
    PasswordChangeRequest,
    PasswordResetToken,
    SupportMessage,
    SupportTicket,
    User,
    UserRole,
)
from accounts.services import generate_secure_password
from audit.models import AuditEvent
from transcripts.models import (
    ApprovalRecord,
    CryptographicKey,
    RevocationRecord,
    TranscriptRequest,
    TranscriptShare,
    VerificationLog,
)


class Command(BaseCommand):
    help = "Wipe all demonstration/seeded records while preserving schema & keys, then initialize admin@university.edu.ng."

    def add_arguments(self, parser):
        parser.add_argument(
            "--admin-email",
            default="admin@university.edu.ng",
            help="Email for the sole initial Super Administrator (default: admin@university.edu.ng).",
        )

    @transaction.atomic
    def handle(self, *args, **options):
        admin_email = options["admin_email"].lower().strip()

        # 1. Clear all application data in dependency order (preserve migrations, signing keys, InstitutionalSettings)
        SupportMessage.objects.all().delete()
        SupportTicket.objects.all().delete()
        Notification.objects.all().delete()
        PasswordChangeRequest.objects.all().delete()
        PasswordResetToken.objects.all().delete()
        EmailVerificationToken.objects.all().delete()
        MFASession.objects.all().delete()

        VerificationLog.objects.all().delete()
        TranscriptShare.objects.all().delete()
        RevocationRecord.objects.all().delete()
        ApprovalRecord.objects.all().delete()
        TranscriptRequest.objects.all().delete()

        StudentResult.objects.all().delete()
        CourseRegistration.objects.all().delete()
        Course.objects.all().delete()
        Semester.objects.all().delete()
        AcademicSession.objects.all().delete()
        StudentProfile.objects.all().delete()
        StaffProfile.objects.all().delete()
        Programme.objects.all().delete()
        Department.objects.all().delete()
        Faculty.objects.all().delete()

        User.objects.all().delete()
        # AuditEvent is immutable via .delete() override; use QuerySet._raw_delete or raw SQL only during controlled reset
        from django.db import connection
        with connection.cursor() as cursor:
            cursor.execute("DELETE FROM audit_auditevent")

        # 2. Ensure InstitutionalSettings singleton exists
        InstitutionalSettings.get_solo()

        # 3. Sync active public key metadata from existing signing certificate (if present)
        try:
            from transcript_engine.digital_signatures.key_manager import get_active_certificate_metadata, ensure_signing_materials

            _, cert_path, _ = ensure_signing_materials()
            meta = get_active_certificate_metadata()
            CryptographicKey.objects.all().delete()
            CryptographicKey.objects.create(
                key_id=f"KEY-{meta['serial'][:8]}",
                certificate_serial=meta["serial"],
                subject=meta["subject"],
                issuer=meta["issuer"],
                algorithm="RSA-3072 / SHA-256",
                public_key_pem=cert_path.read_text(encoding="utf-8"),
                status=CryptographicKey.KeyStatus.ACTIVE,
            )
        except Exception:
            pass

        # 4. Create sole Super Administrator with cryptographically generated temporary password + setup token
        temp_password = generate_secure_password(16)
        admin_user = User.objects.create_superuser(
            email=admin_email,
            password=temp_password,
            full_name="Chief System Administrator",
            role=UserRole.SUPER_ADMIN,
            department="ICT & Registry Security",
            faculty="Central Administration",
            mfa_enabled=False,  # Admin can enable 2FA after initial login & setup
            must_change_password=True,
            email_verified=True,
        )

        raw_token = secrets.token_urlsafe(32)
        PasswordResetToken.objects.create(
            user=admin_user,
            token_hash=PasswordResetToken.hash_token(raw_token),
            purpose=PasswordResetToken.Purpose.INITIAL_SETUP,
            expires_at=timezone.now() + timedelta(hours=24),
        )
        uid = urlsafe_base64_encode(force_bytes(admin_user.pk))

        self.stdout.write(self.style.SUCCESS("Clean system initialization complete."))
        self.stdout.write(f"Super Admin Email: {admin_user.email}")
        self.stdout.write(f"Temporary Password (must change on first login): {temp_password}")
        self.stdout.write(f"One-Time Setup Link: /reset-password?uid={uid}&token={raw_token}")
