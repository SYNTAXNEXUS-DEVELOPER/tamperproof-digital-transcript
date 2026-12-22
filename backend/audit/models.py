"""Tamper-evident hash-chained AuditEvent model."""

from datetime import timezone as dt_timezone
import hashlib
import uuid

from django.conf import settings
from django.db import models
from django.utils import timezone


class AuditEventType(models.TextChoices):
    LOGIN = "LOGIN", "Login"
    LOGOUT = "LOGOUT", "Logout"
    MFA_VERIFIED = "MFA_VERIFIED", "MFA Verified"
    MFA_CONFIGURED = "MFA_CONFIGURED", "MFA Configured"
    ACCOUNT_CREATED = "ACCOUNT_CREATED", "Account Created"
    ACCOUNT_UPDATED = "ACCOUNT_UPDATED", "Account Updated"
    ACCOUNT_DEACTIVATED = "ACCOUNT_DEACTIVATED", "Account Deactivated"
    ACCOUNT_SUSPENDED = "ACCOUNT_SUSPENDED", "Account Suspended"
    ACCOUNT_REACTIVATED = "ACCOUNT_REACTIVATED", "Account Reactivated"
    ACCOUNT_UNLOCKED = "ACCOUNT_UNLOCKED", "Account Lockout Lifted"
    EMAIL_VERIFIED = "EMAIL_VERIFIED", "Email Verified"
    PASSWORD_RESET_REQUESTED = "PASSWORD_RESET_REQUESTED", "Password Reset Requested"
    PASSWORD_CHANGED = "PASSWORD_CHANGED", "Password Changed"
    PASSWORD_CHANGE_REQUESTED = "PASSWORD_CHANGE_REQUESTED", "Password Change Requested"
    PASSWORD_CHANGE_REVIEWED = "PASSWORD_CHANGE_REVIEWED", "Password Change Reviewed"
    REQUEST_SUBMITTED = "REQUEST_SUBMITTED", "Request Submitted"
    RESULT_RECORDED = "RESULT_RECORDED", "Result Recorded"
    RESULT_UPDATED = "RESULT_UPDATED", "Result Updated"
    RESULT_VERIFIED = "RESULT_VERIFIED", "Result Verified"
    TRANSCRIPT_APPROVED = "TRANSCRIPT_APPROVED", "Transcript Approved"
    TRANSCRIPT_REJECTED = "TRANSCRIPT_REJECTED", "Transcript Rejected"
    TRANSCRIPT_CANCELLED = "TRANSCRIPT_CANCELLED", "Transcript Cancelled"
    PDF_GENERATED = "PDF_GENERATED", "PDF Generated"
    PDF_SIGNED = "PDF_SIGNED", "PDF Signed"
    TRANSCRIPT_ISSUED = "TRANSCRIPT_ISSUED", "Transcript Issued"
    TRANSCRIPT_DOWNLOADED = "TRANSCRIPT_DOWNLOADED", "Transcript Downloaded"
    TRANSCRIPT_REVOKED = "TRANSCRIPT_REVOKED", "Transcript Revoked"
    TRANSCRIPT_REPLACED = "TRANSCRIPT_REPLACED", "Transcript Replaced"
    VERIFICATION_LOOKUP = "VERIFICATION_LOOKUP", "Verification Lookup"
    VERIFICATION_PDF_UPLOAD = "VERIFICATION_PDF_UPLOAD", "Verification PDF Upload"
    USER_ROLE_UPDATED = "USER_ROLE_UPDATED", "User Role Updated"
    ACADEMIC_STRUCTURE_UPDATED = "ACADEMIC_STRUCTURE_UPDATED", "Academic Structure Updated"
    SECURITY_CONFIG_UPDATED = "SECURITY_CONFIG_UPDATED", "Security Config Updated"
    SUPPORT_TICKET_UPDATED = "SUPPORT_TICKET_UPDATED", "Support Ticket Updated"


class AuditOutcome(models.TextChoices):
    SUCCESS = "SUCCESS", "Success"
    FAILURE = "FAILURE", "Failure"
    WARNING = "WARNING", "Warning"


GENESIS_HASH = "0" * 64


class AuditEvent(models.Model):
    """Append-only, SHA-256 hash-chained audit trail record."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    sequence = models.PositiveBigIntegerField(unique=True, editable=False)
    event_type = models.CharField(max_length=40, choices=AuditEventType.choices, db_index=True)
    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="audit_events",
    )
    actor_name = models.CharField(max_length=255)
    actor_role = models.CharField(max_length=50)
    target_ref = models.CharField(max_length=255, db_index=True)
    outcome = models.CharField(
        max_length=16,
        choices=AuditOutcome.choices,
        default=AuditOutcome.SUCCESS,
        db_index=True,
    )
    ip_address = models.GenericIPAddressField(null=True, blank=True)
    user_agent = models.CharField(max_length=255, blank=True, default="")
    metadata = models.JSONField(default=dict, blank=True)
    previous_hash = models.CharField(max_length=64, editable=False)
    chain_hash = models.CharField(max_length=64, unique=True, editable=False)
    timestamp = models.DateTimeField(default=timezone.now, db_index=True)
    details = models.TextField(blank=True, default="")

    class Meta:
        ordering = ["-sequence"]
        indexes = [
            models.Index(fields=["event_type", "timestamp"]),
            models.Index(fields=["outcome", "timestamp"]),
        ]

    def __str__(self) -> str:
        return f"#{self.sequence} {self.event_type} ({self.outcome}) -> {self.target_ref}"

    def compute_chain_hash(self) -> str:
        """Deterministically compute the SHA-256 chain hash for this event."""
        ts_iso = self.timestamp.astimezone(dt_timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.%fZ")
        payload = "|".join(
            [
                self.previous_hash or GENESIS_HASH,
                str(self.sequence),
                self.event_type,
                self.actor_name,
                self.actor_role,
                self.target_ref,
                self.outcome,
                self.ip_address or "",
                ts_iso,
                self.details,
            ]
        )
        return hashlib.sha256(payload.encode("utf-8")).hexdigest()

    def save(self, *args, **kwargs):
        if not self._state.adding:
            raise ValueError("AuditEvent records are immutable and cannot be modified.")
        super().save(*args, **kwargs)

    def delete(self, *args, **kwargs):
        raise ValueError("AuditEvent records are immutable and cannot be deleted.")
