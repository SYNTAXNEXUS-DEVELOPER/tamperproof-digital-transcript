"""TranscriptRequest lifecycle, issuance metadata, and versioning models."""

import re
import secrets
import uuid

from django.conf import settings
from django.db import models
from django.utils import timezone

from academics.models import StudentProfile


class TranscriptStatus(models.TextChoices):
    SUBMITTED = "SUBMITTED", "Submitted"
    PENDING_REVIEW = "PENDING_REVIEW", "Pending Review"
    UNDER_REVIEW = "UNDER_REVIEW", "Under Review"
    ACADEMIC_VERIFICATION = "ACADEMIC_VERIFICATION", "Academic Verification"
    APPROVED = "APPROVED", "Approved"
    PROCESSING = "PROCESSING", "Processing"
    GENERATED = "GENERATED", "Generated"
    DIGITALLY_SIGNED = "DIGITALLY_SIGNED", "Digitally Signed"
    ISSUED = "ISSUED", "Issued"
    REJECTED = "REJECTED", "Rejected"
    CANCELLED = "CANCELLED", "Cancelled"
    REVOKED = "REVOKED", "Revoked"


class DeliveryMode(models.TextChoices):
    DIGITAL = "DIGITAL", "Signed Digital PDF"
    OFFICIAL_PORTAL = "OFFICIAL_PORTAL", "Official Portal Dispatch"


def transcript_pdf_upload_path(instance: "TranscriptRequest", filename: str) -> str:
    safe_matric = re.sub(r"[^A-Za-z0-9._-]", "_", str(instance.student.matric_number or "student")).strip("._") or "student"
    safe_name = re.sub(r"[^A-Za-z0-9._-]", "_", str(filename or "transcript.pdf")).lstrip(".") or "transcript.pdf"
    return f"transcripts/{safe_matric}/{safe_name}"


class TranscriptRequest(models.Model):
    """Official transcript request, workflow state, cryptographic artefact metadata, and version chain."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    reference_code = models.CharField(max_length=64, unique=True, db_index=True)
    student = models.ForeignKey(
        StudentProfile,
        on_delete=models.PROTECT,
        related_name="transcript_requests",
    )
    recipient_name = models.CharField(max_length=255)
    recipient_organization = models.CharField(max_length=255)
    recipient_email = models.EmailField()
    purpose = models.CharField(max_length=255)
    delivery_mode = models.CharField(
        max_length=32,
        choices=DeliveryMode.choices,
        default=DeliveryMode.DIGITAL,
    )
    status = models.CharField(
        max_length=32,
        choices=TranscriptStatus.choices,
        default=TranscriptStatus.SUBMITTED,
        db_index=True,
    )
    version = models.PositiveIntegerField(default=1)
    replaces = models.ForeignKey(
        "self",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="replacements",
    )

    # Academic snapshot captured upon generation/issuance
    cgpa_snapshot = models.FloatField(null=True, blank=True)
    gpa_scale_snapshot = models.FloatField(null=True, blank=True)
    award_class_snapshot = models.CharField(max_length=100, blank=True, default="")
    academic_snapshot = models.JSONField(default=dict, blank=True)

    # Cryptographic & Team 3 artefact metadata
    verification_id = models.CharField(max_length=32, null=True, blank=True, unique=True, db_index=True)
    replacement_reason = models.TextField(blank=True, default="")
    sha256_hash = models.CharField(max_length=64, blank=True, default="", db_index=True)
    certificate_serial = models.CharField(max_length=128, blank=True, default="")
    certificate_subject = models.CharField(max_length=255, blank=True, default="")
    certificate_issuer = models.CharField(max_length=255, blank=True, default="")
    pdf_file = models.FileField(
        upload_to=transcript_pdf_upload_path,
        null=True,
        blank=True,
    )

    # Workflow governance fields
    approved_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="approved_transcripts",
    )
    approved_at = models.DateTimeField(null=True, blank=True)
    issued_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="issued_transcripts",
    )
    issued_at = models.DateTimeField(null=True, blank=True)
    rejected_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="rejected_transcripts",
    )
    rejection_reason = models.TextField(blank=True, default="")
    revoked_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="revoked_transcripts",
    )
    revocation_reason = models.TextField(blank=True, default="")
    revoked_at = models.DateTimeField(null=True, blank=True)

    submitted_at = models.DateTimeField(default=timezone.now, db_index=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-submitted_at"]
        indexes = [
            models.Index(fields=["status", "submitted_at"]),
            models.Index(fields=["student", "status"]),
        ]

    def __str__(self) -> str:
        return f"{self.reference_code} v{self.version} ({self.status})"

    @classmethod
    def generate_verification_id(cls) -> str:
        """Generate a short, opaque, human-readable 12-char verification code (e.g. TX7K9M2P4Q8R)."""
        alphabet = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"
        while True:
            code = "TX" + "".join(secrets.choice(alphabet) for _ in range(10))
            if not cls.objects.filter(verification_id=code).exists():
                return code

    @classmethod
    def generate_reference_code(cls) -> str:
        """Generate a unique sequential institutional reference code like TRX-2026-0001."""
        year = timezone.now().year
        prefix = f"TRX-{year}-"
        existing_count = cls.objects.filter(reference_code__startswith=prefix, replaces__isnull=True).count()
        seq = existing_count + 1
        while True:
            candidate = f"{prefix}{seq:04d}"
            if not cls.objects.filter(reference_code=candidate).exists():
                return candidate
            seq += 1


class CryptographicKey(models.Model):
    """
    Public-key & certificate trust registry (Section 5 of Development Guide).
    NEVER stores production private keys.
    """

    class KeyStatus(models.TextChoices):
        ACTIVE = "ACTIVE", "Active"
        ROTATION_DUE = "ROTATION_DUE", "Rotation Due"
        REVOKED = "REVOKED", "Revoked"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    key_id = models.CharField(max_length=64, unique=True, db_index=True)
    certificate_serial = models.CharField(max_length=128, unique=True)
    subject = models.CharField(max_length=255)
    issuer = models.CharField(max_length=255)
    algorithm = models.CharField(max_length=64, default="RSA-3072 / SHA-256")
    public_key_pem = models.TextField(blank=True, default="")
    valid_from = models.DateTimeField(default=timezone.now)
    valid_until = models.DateTimeField(null=True, blank=True)
    status = models.CharField(
        max_length=20,
        choices=KeyStatus.choices,
        default=KeyStatus.ACTIVE,
        db_index=True,
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self) -> str:
        return f"{self.key_id} ({self.status})"


class VerificationLog(models.Model):
    """Dedicated verification attempt record for QR lookups and PDF upload checks."""

    class VerificationMethod(models.TextChoices):
        QR_LOOKUP = "QR_LOOKUP", "QR / Verification ID Lookup"
        PDF_UPLOAD = "PDF_UPLOAD", "PDF Upload Validation"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    transcript = models.ForeignKey(
        TranscriptRequest,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="verification_logs",
    )
    verification_id_queried = models.CharField(max_length=128, db_index=True)
    method = models.CharField(max_length=20, choices=VerificationMethod.choices)
    outcome = models.CharField(max_length=20, db_index=True)
    ip_address = models.GenericIPAddressField(null=True, blank=True)
    user_agent = models.CharField(max_length=255, blank=True, default="")
    timestamp = models.DateTimeField(default=timezone.now, db_index=True)

    class Meta:
        ordering = ["-timestamp"]

    def __str__(self) -> str:
        return f"{self.method} -> {self.verification_id_queried} ({self.outcome})"


class ApprovalRecord(models.Model):
    """Explicit governance record of transcript approval or rejection decisions."""

    class Decision(models.TextChoices):
        APPROVED = "APPROVED", "Approved"
        REJECTED = "REJECTED", "Rejected"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    transcript = models.ForeignKey(
        TranscriptRequest,
        on_delete=models.CASCADE,
        related_name="approval_records",
    )
    reviewer = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        related_name="transcript_approval_decisions",
    )
    reviewer_role = models.CharField(max_length=32)
    decision = models.CharField(max_length=16, choices=Decision.choices)
    notes = models.TextField(blank=True, default="")
    decided_at = models.DateTimeField(default=timezone.now)

    class Meta:
        ordering = ["-decided_at"]

    def __str__(self) -> str:
        return f"{self.transcript.reference_code} -> {self.decision}"


class RevocationRecord(models.Model):
    """Explicit revocation record with reason, initiating officer, and optional secondary approver."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    transcript = models.OneToOneField(
        TranscriptRequest,
        on_delete=models.CASCADE,
        related_name="revocation_record",
    )
    initiated_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        related_name="initiated_revocations",
    )
    approved_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="approved_revocations",
    )
    reason = models.TextField()
    revoked_at = models.DateTimeField(default=timezone.now)

    class Meta:
        ordering = ["-revoked_at"]

    def __str__(self) -> str:
        return f"Revocation: {self.transcript.reference_code}"


class TranscriptShare(models.Model):
    """Authorized institutional share or public QR share of an issued transcript."""

    class ShareKind(models.TextChoices):
        DIRECT = "DIRECT", "Direct Institutional Share"
        PUBLIC = "PUBLIC", "Public Verification URL / QR"

    class ShareStatus(models.TextChoices):
        ACTIVE = "ACTIVE", "Active"
        ACCESSED = "ACCESSED", "Accessed"
        REVOKED = "REVOKED", "Revoked"
        EXPIRED = "EXPIRED", "Expired"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    transcript = models.ForeignKey(
        TranscriptRequest,
        on_delete=models.CASCADE,
        related_name="shares",
    )
    recipient_name = models.CharField(max_length=255)
    recipient_email = models.EmailField(blank=True, default="")
    kind = models.CharField(max_length=16, choices=ShareKind.choices, default=ShareKind.DIRECT)
    status = models.CharField(max_length=16, choices=ShareStatus.choices, default=ShareStatus.ACTIVE)
    view_count = models.PositiveIntegerField(default=0)
    expires_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(default=timezone.now)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self) -> str:
        return f"Share {self.transcript.reference_code} -> {self.recipient_name}"
