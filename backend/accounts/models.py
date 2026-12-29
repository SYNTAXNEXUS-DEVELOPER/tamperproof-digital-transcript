"""Custom User model with institutional RBAC roles, encrypted TOTP MFA, notifications, and support."""

import hashlib
import secrets
import uuid

from django.contrib.auth.hashers import check_password, make_password
from django.contrib.auth.models import AbstractBaseUser, BaseUserManager, PermissionsMixin
from django.core.exceptions import ValidationError
from django.db import models
from django.db.models import Q
from django.db.models.functions import Lower
from django.utils import timezone
import pyotp

from accounts.crypto import decrypt_secret, encrypt_secret


class UserRole(models.TextChoices):
    SUPER_ADMIN = "SUPER_ADMIN", "Super Administrator"
    REGISTRY_OFFICER = "REGISTRY_OFFICER", "Registry Officer"
    EXAM_OFFICER = "EXAM_OFFICER", "Examination Officer"
    HOD = "HOD", "Head of Department"
    APPROVER = "APPROVER", "Authorized Approver"
    STUDENT = "STUDENT", "Student"
    AUDITOR = "AUDITOR", "Auditor"


STAFF_ROLES = {
    UserRole.SUPER_ADMIN,
    UserRole.REGISTRY_OFFICER,
    UserRole.EXAM_OFFICER,
    UserRole.HOD,
    UserRole.APPROVER,
    UserRole.AUDITOR,
}

STUDENT_ROLES = {
    UserRole.STUDENT,
}

APPROVER_ROLES = {
    UserRole.HOD,
    UserRole.APPROVER,
    UserRole.SUPER_ADMIN,
}

ADMIN_ROLES = {
    UserRole.SUPER_ADMIN,
}


class UserManager(BaseUserManager):
    def create_user(self, email: str, password: str | None = None, **extra_fields):
        personal_email = (extra_fields.get("personal_email") or "").strip().lower()
        if not email and personal_email:
            email = personal_email
        if not email:
            raise ValueError("Users must have an email address.")
        email = self.normalize_email(email).lower().strip()
        if not personal_email:
            personal_email = email
        extra_fields["personal_email"] = personal_email
        school_email = (extra_fields.get("school_email") or "").strip().lower()
        extra_fields["school_email"] = school_email or None
        raw_secret = extra_fields.pop("mfa_secret", None) or pyotp.random_base32()
        if not extra_fields.get("mfa_secret_encrypted"):
            extra_fields["mfa_secret_encrypted"] = encrypt_secret(raw_secret)
        user = self.model(email=email, **extra_fields)
        if password:
            user.set_password(password)
        else:
            user.set_unusable_password()
        user.save(using=self._db)
        return user

    def create_superuser(self, email: str, password: str, **extra_fields):
        extra_fields.setdefault("role", UserRole.SUPER_ADMIN)
        extra_fields.setdefault("is_staff", True)
        extra_fields.setdefault("is_superuser", True)
        extra_fields.setdefault("is_active", True)
        extra_fields.setdefault("email_verified", True)
        extra_fields.setdefault("mfa_enabled", True)
        extra_fields.setdefault("full_name", "System Administrator")

        if extra_fields.get("is_staff") is not True:
            raise ValueError("Superuser must have is_staff=True.")
        if extra_fields.get("is_superuser") is not True:
            raise ValueError("Superuser must have is_superuser=True.")

        return self.create_user(email=email, password=password, **extra_fields)


class User(AbstractBaseUser, PermissionsMixin):
    """Institutional user account with RBAC, email verification, and encrypted TOTP MFA."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    # ``email`` remains the primary login identifier for compatibility with
    # existing accounts and Django's USERNAME_FIELD. New provisioned
    # accounts keep it in step with ``personal_email``.
    email = models.EmailField(unique=True, db_index=True)
    personal_email = models.EmailField(unique=True, db_index=True)
    school_email = models.EmailField(unique=True, db_index=True, null=True, blank=True)
    full_name = models.CharField(max_length=255)
    role = models.CharField(
        max_length=32,
        choices=UserRole.choices,
        default=UserRole.STUDENT,
        db_index=True,
    )
    department = models.CharField(max_length=150, blank=True, default="")
    faculty = models.CharField(max_length=150, blank=True, default="")

    email_verified = models.BooleanField(default=False)
    must_change_password = models.BooleanField(default=False)
    failed_login_attempts = models.PositiveSmallIntegerField(default=0)
    locked_until = models.DateTimeField(null=True, blank=True)

    mfa_enabled = models.BooleanField(default=False)
    # Set only when the user has confirmed a TOTP authenticator (or an admin
    # reset handed them a secret). mfa_enabled alone is not proof of
    # enrolment: provisioned staff must enrol before full access, and login
    # must not demand a code from an authenticator that was never set up.
    mfa_enrolled_at = models.DateTimeField(null=True, blank=True)
    mfa_secret = models.CharField(max_length=64, blank=True, default="")
    mfa_secret_encrypted = models.TextField(blank=True, default="")
    mfa_recovery_codes = models.JSONField(default=list, blank=True)

    is_active = models.BooleanField(default=True)
    is_staff = models.BooleanField(default=False)
    suspension_reason = models.TextField(blank=True, default="")
    suspended_at = models.DateTimeField(null=True, blank=True)
    suspended_by = models.ForeignKey(
        "self",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="suspended_users",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    objects = UserManager()

    USERNAME_FIELD = "email"
    REQUIRED_FIELDS = ["full_name"]

    class Meta:
        ordering = ["full_name", "email"]
        constraints = [
            models.UniqueConstraint(Lower("email"), name="user_email_lower_unique"),
            models.UniqueConstraint(
                Lower("personal_email"), name="user_personal_email_lower_unique"
            ),
            models.UniqueConstraint(
                Lower("school_email"), name="user_school_email_lower_unique"
            ),
            models.CheckConstraint(
                condition=Q(school_email__isnull=True)
                | ~Q(school_email__iexact=models.F("personal_email")),
                name="user_school_email_differs_from_personal",
            ),
            models.CheckConstraint(
                condition=Q(school_email__isnull=True)
                | ~Q(school_email__iexact=models.F("email")),
                name="user_school_email_differs_from_primary",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.full_name} <{self.email}> ({self.role})"

    @staticmethod
    def normalize_login_email(value: str | None) -> str:
        return (value or "").strip().lower()

    @property
    def login_emails(self) -> list[str]:
        """All email addresses that may be used to sign in, de-duplicated."""
        addresses = []
        for value in (self.personal_email, self.school_email, self.email):
            normalized = self.normalize_login_email(value)
            if normalized and normalized not in addresses:
                addresses.append(normalized)
        return addresses

    def validate_login_email_uniqueness(self) -> None:
        """Reject an address already used as any login email by another user.

        Per-column unique constraints cannot stop one account's school email
        matching another account's personal or primary email, so provisioning
        and profile edits also run this cross-field check.
        """
        candidates = set(self.login_emails)
        if not candidates:
            return
        query = Q()
        for candidate in candidates:
            query |= (
                Q(email__iexact=candidate)
                | Q(personal_email__iexact=candidate)
                | Q(school_email__iexact=candidate)
            )
        conflicts = type(self).objects.filter(query)
        if self.pk:
            conflicts = conflicts.exclude(pk=self.pk)
        if conflicts.exists():
            raise ValidationError(
                "That email address is already used by another account."
            )

    def clean(self):
        super().clean()
        self._normalize_login_emails()
        self.validate_login_email_uniqueness()

    def _normalize_login_emails(self) -> None:
        self.email = self.normalize_login_email(self.email)
        self.personal_email = self.normalize_login_email(self.personal_email)
        self.school_email = self.normalize_login_email(self.school_email) or None
        if not self.email and self.personal_email:
            self.email = self.personal_email
        if not self.personal_email and self.email:
            self.personal_email = self.email
        if self.school_email in {self.email, self.personal_email}:
            self.school_email = None

    @property
    def mfa_enrolled(self) -> bool:
        """True only when MFA is on and an authenticator was confirmed."""
        return bool(self.mfa_enabled and self.mfa_enrolled_at)

    @property
    def mfa_enrolment_required(self) -> bool:
        """Staff/admin always need MFA; anyone with MFA switched on but not
        yet enrolled must finish enrolment instead of facing a challenge
        they cannot answer."""
        if self.mfa_enrolled:
            return False
        return self.role in STAFF_ROLES or bool(self.mfa_enabled)

    @property
    def account_setup_required(self) -> bool:
        return bool(self.must_change_password or self.mfa_enrolment_required)

    def save(self, *args, **kwargs):
        update_fields = kwargs.get("update_fields")
        self._normalize_login_emails()
        if update_fields is not None:
            update_fields = set(update_fields)
            if update_fields & {"email", "personal_email", "school_email"}:
                update_fields.update({"email", "personal_email", "school_email"})
                kwargs["update_fields"] = update_fields
                self.validate_login_email_uniqueness()
        else:
            self.validate_login_email_uniqueness()
        if self.mfa_secret and not self.mfa_secret_encrypted:
            self.mfa_secret_encrypted = encrypt_secret(self.mfa_secret)
            self.mfa_secret = ""
        if not self.mfa_secret_encrypted:
            self.mfa_secret_encrypted = encrypt_secret(pyotp.random_base32())
        self.mfa_secret = ""
        super().save(*args, **kwargs)

    def get_mfa_secret(self) -> str:
        if self.mfa_secret_encrypted:
            return decrypt_secret(self.mfa_secret_encrypted)
        return self.mfa_secret or ""

    def set_mfa_secret(self, raw_secret: str) -> None:
        self.mfa_secret_encrypted = encrypt_secret(raw_secret)
        self.mfa_secret = ""

    def generate_recovery_codes(self, count: int = 8) -> list[str]:
        """Generate `count` single-use recovery codes, store salted hashes, return plaintext once."""
        alphabet = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"
        plain_codes = []
        hashed_codes = []
        for _ in range(count):
            part1 = "".join(secrets.choice(alphabet) for _ in range(4))
            part2 = "".join(secrets.choice(alphabet) for _ in range(4))
            code = f"{part1}-{part2}"
            plain_codes.append(code)
            hashed_codes.append(make_password(code))
        self.mfa_recovery_codes = hashed_codes
        return plain_codes

    def verify_recovery_code(self, code: str) -> bool:
        """Verify and consume a single-use MFA recovery code."""
        cleaned = (code or "").strip().upper()
        if not cleaned or not self.mfa_recovery_codes:
            return False
        for idx, hashed in enumerate(self.mfa_recovery_codes):
            if check_password(cleaned, hashed):
                remaining = list(self.mfa_recovery_codes)
                remaining.pop(idx)
                self.mfa_recovery_codes = remaining
                self.save(update_fields=["mfa_recovery_codes"])
                return True
        return False

    def verify_totp(self, code: str) -> bool:
        """Validate a 6-digit TOTP authentication code."""
        cleaned = (code or "").strip()
        if len(cleaned) != 6 or not cleaned.isdigit():
            return False
        secret = self.get_mfa_secret()
        if not secret:
            return False
        return pyotp.TOTP(secret).verify(cleaned, valid_window=1)


class MFASession(models.Model):
    """Short-lived token issued after primary credential verification for MFA accounts."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="mfa_sessions")
    expires_at = models.DateTimeField()
    used_at = models.DateTimeField(null=True, blank=True)
    failed_attempts = models.PositiveSmallIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    @property
    def is_valid(self) -> bool:
        return self.used_at is None and timezone.now() < self.expires_at


class InstitutionalSettings(models.Model):
    """Institution-configurable policy settings (email domains, matric rules, security)."""

    id = models.PositiveSmallIntegerField(primary_key=True, default=1)
    institution_name = models.CharField(max_length=255, default="University of Science and Technology")
    allowed_email_domains = models.JSONField(default=list, blank=True)
    enforce_email_domain = models.BooleanField(default=False)
    require_admin_password_approval = models.BooleanField(default=True)
    matric_number_pattern = models.CharField(
        max_length=128,
        default=r"^[A-Za-z0-9][A-Za-z0-9/\-_]{3,31}$",
        blank=True,
    )
    dual_control_revocation = models.BooleanField(default=True)
    max_failed_logins = models.PositiveSmallIntegerField(default=5)
    lockout_minutes = models.PositiveSmallIntegerField(default=15)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name_plural = "Institutional Settings"

    @classmethod
    def get_solo(cls) -> "InstitutionalSettings":
        obj, _ = cls.objects.get_or_create(
            pk=1,
            defaults={
                "allowed_email_domains": ["university.edu.ng", "student.university.edu.ng"],
                "enforce_email_domain": False,
                "require_admin_password_approval": True,
                "matric_number_pattern": r"^[A-Za-z0-9][A-Za-z0-9/\-_]{3,31}$",
            },
        )
        return obj


class EmailVerificationToken(models.Model):
    """Time-limited, single-use institutional email verification token."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="email_verification_tokens")
    token_hash = models.CharField(max_length=64, unique=True, db_index=True)
    expires_at = models.DateTimeField()
    used_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    @staticmethod
    def hash_token(raw_token: str) -> str:
        return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()

    @property
    def is_valid(self) -> bool:
        return self.used_at is None and timezone.now() < self.expires_at


class PasswordResetToken(models.Model):
    """Time-limited, single-use password reset or initial setup token."""

    class Purpose(models.TextChoices):
        RESET = "RESET", "Forgot Password Reset"
        ADMIN_APPROVED = "ADMIN_APPROVED", "Admin-Approved Reset"
        INITIAL_SETUP = "INITIAL_SETUP", "Initial Account Setup"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="password_reset_tokens")
    token_hash = models.CharField(max_length=64, unique=True, db_index=True)
    purpose = models.CharField(max_length=24, choices=Purpose.choices, default=Purpose.RESET)
    expires_at = models.DateTimeField()
    used_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    @staticmethod
    def hash_token(raw_token: str) -> str:
        return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()

    @property
    def is_valid(self) -> bool:
        return self.used_at is None and timezone.now() < self.expires_at


class PasswordChangeRequest(models.Model):
    """Student-submitted password change request subject to Super Admin review."""

    class Status(models.TextChoices):
        PENDING = "PENDING", "Pending Review"
        APPROVED = "APPROVED", "Approved"
        REJECTED = "REJECTED", "Rejected"
        COMPLETED = "COMPLETED", "Completed"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="password_change_requests")
    reason = models.TextField()
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.PENDING, db_index=True)
    reviewed_by = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="reviewed_password_requests",
    )
    review_notes = models.TextField(blank=True, default="")
    reviewed_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]


class Notification(models.Model):
    """Backend-generated notification for authenticated users."""

    class Category(models.TextChoices):
        TRANSCRIPT = "TRANSCRIPT", "Transcript"
        ACCOUNT = "ACCOUNT", "Account"
        RESULT = "RESULT", "Academic Result"
        SECURITY = "SECURITY", "Security"
        SUPPORT = "SUPPORT", "Support"

    class Tone(models.TextChoices):
        INFO = "info", "Info"
        SUCCESS = "success", "Success"
        WARNING = "warning", "Warning"
        ERROR = "error", "Error"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    recipient = models.ForeignKey(User, on_delete=models.CASCADE, related_name="notifications")
    title = models.CharField(max_length=200)
    message = models.TextField()
    category = models.CharField(max_length=24, choices=Category.choices, default=Category.TRANSCRIPT)
    tone = models.CharField(max_length=16, choices=Tone.choices, default=Tone.INFO)
    target_url = models.CharField(max_length=255, blank=True, default="")
    target_ref = models.CharField(max_length=64, blank=True, default="")
    is_read = models.BooleanField(default=False, db_index=True)
    read_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ["-created_at"]


class SupportTicket(models.Model):
    """Help & Support ticket persisted in database with admin/support responses."""

    class Category(models.TextChoices):
        TRANSCRIPT = "TRANSCRIPT", "Transcript Request"
        ACCOUNT = "ACCOUNT", "Account & Login"
        RESULTS = "RESULTS", "Academic Results"
        VERIFICATION = "VERIFICATION", "QR & Verification"
        TECHNICAL = "TECHNICAL", "Technical Issue"
        OTHER = "OTHER", "Other"

    class Status(models.TextChoices):
        OPEN = "OPEN", "Open"
        IN_PROGRESS = "IN_PROGRESS", "In Progress"
        RESOLVED = "RESOLVED", "Resolved"
        CLOSED = "CLOSED", "Closed"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    ticket_ref = models.CharField(max_length=32, unique=True, db_index=True)
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="support_tickets")
    category = models.CharField(max_length=24, choices=Category.choices, default=Category.OTHER)
    subject = models.CharField(max_length=255)
    description = models.TextField()
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.OPEN, db_index=True)
    assigned_to = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="assigned_support_tickets",
    )
    resolved_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]

    @classmethod
    def generate_ticket_ref(cls) -> str:
        year = timezone.now().year
        prefix = f"SUP-{year}-"
        seq = cls.objects.filter(ticket_ref__startswith=prefix).count() + 1
        while True:
            candidate = f"{prefix}{seq:04d}"
            if not cls.objects.filter(ticket_ref=candidate).exists():
                return candidate
            seq += 1


class SupportMessage(models.Model):
    """Thread reply on a SupportTicket."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    ticket = models.ForeignKey(SupportTicket, on_delete=models.CASCADE, related_name="messages")
    sender = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, related_name="support_messages")
    message = models.TextField()
    is_staff_reply = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["created_at"]
