from django.contrib import admin

from transcripts.models import (
    ApprovalRecord,
    CryptographicKey,
    RevocationRecord,
    TranscriptRequest,
    VerificationLog,
)


@admin.register(TranscriptRequest)
class TranscriptRequestAdmin(admin.ModelAdmin):
    list_display = (
        "reference_code",
        "student",
        "version",
        "status",
        "verification_id",
        "submitted_at",
        "issued_at",
    )
    list_filter = ("status", "delivery_mode")
    search_fields = ("reference_code", "student__matric_number", "student__user__full_name", "verification_id")
    readonly_fields = ("sha256_hash", "certificate_serial", "academic_snapshot", "submitted_at", "updated_at")


@admin.register(CryptographicKey)
class CryptographicKeyAdmin(admin.ModelAdmin):
    list_display = ("key_id", "certificate_serial", "algorithm", "status", "valid_from", "valid_until")
    list_filter = ("status", "algorithm")
    search_fields = ("key_id", "certificate_serial", "subject", "issuer")


@admin.register(VerificationLog)
class VerificationLogAdmin(admin.ModelAdmin):
    list_display = ("verification_id_queried", "method", "outcome", "ip_address", "timestamp")
    list_filter = ("method", "outcome")
    search_fields = ("verification_id_queried", "ip_address")
    readonly_fields = [f.name for f in VerificationLog._meta.fields]


@admin.register(ApprovalRecord)
class ApprovalRecordAdmin(admin.ModelAdmin):
    list_display = ("transcript", "reviewer", "reviewer_role", "decision", "decided_at")
    list_filter = ("decision", "reviewer_role")
    readonly_fields = [f.name for f in ApprovalRecord._meta.fields]


@admin.register(RevocationRecord)
class RevocationRecordAdmin(admin.ModelAdmin):
    list_display = ("transcript", "initiated_by", "approved_by", "revoked_at")
    readonly_fields = [f.name for f in RevocationRecord._meta.fields]
