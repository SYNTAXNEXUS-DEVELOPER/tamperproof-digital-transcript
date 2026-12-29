"""Serializers for TranscriptRequest, VerificationResult, and SystemOverview."""

from rest_framework import serializers

from transcripts.models import ApprovalRecord, DeliveryMode, TranscriptRequest


class ApprovalRecordSerializer(serializers.ModelSerializer):
    id = serializers.CharField(read_only=True)
    reviewer_name = serializers.SerializerMethodField()

    class Meta:
        model = ApprovalRecord
        fields = ["id", "reviewer_name", "reviewer_role", "decision", "notes", "decided_at"]

    def get_reviewer_name(self, obj: ApprovalRecord):
        return obj.reviewer.full_name if obj.reviewer else "System"


class TranscriptRequestSerializer(serializers.ModelSerializer):
    """Matches frontend TranscriptRequest interface with full governance & snapshot details."""

    id = serializers.CharField(read_only=True)
    student_id = serializers.CharField(source="student.id", read_only=True)
    matric_number = serializers.CharField(source="student.matric_number", read_only=True)
    student_name = serializers.CharField(source="student.user.full_name", read_only=True)
    programme = serializers.CharField(source="student.programme", read_only=True)
    department = serializers.CharField(source="student.department", read_only=True)
    faculty = serializers.CharField(source="student.faculty", read_only=True)
    verification_id = serializers.SerializerMethodField()
    sha256_hash = serializers.SerializerMethodField()
    certificate_serial = serializers.SerializerMethodField()
    rejection_reason = serializers.SerializerMethodField()
    revocation_reason = serializers.SerializerMethodField()
    replacement_reason = serializers.SerializerMethodField()
    supersedes_ref = serializers.SerializerMethodField()
    approval_records = ApprovalRecordSerializer(many=True, read_only=True)
    cgpa = serializers.SerializerMethodField()
    gpa_scale = serializers.SerializerMethodField()
    award_class = serializers.SerializerMethodField()
    approved_results_count = serializers.SerializerMethodField()
    pending_results_count = serializers.SerializerMethodField()

    class Meta:
        model = TranscriptRequest
        fields = [
            "id",
            "reference_code",
            "student_id",
            "matric_number",
            "student_name",
            "programme",
            "department",
            "faculty",
            "recipient_name",
            "recipient_organization",
            "recipient_email",
            "purpose",
            "delivery_mode",
            "status",
            "version",
            "supersedes_ref",
            "replacement_reason",
            "verification_id",
            "sha256_hash",
            "certificate_serial",
            "rejection_reason",
            "revocation_reason",
            "approval_records",
            "submitted_at",
            "updated_at",
            "issued_at",
            "revoked_at",
            "cgpa",
            "gpa_scale",
            "award_class",
            "approved_results_count",
            "pending_results_count",
        ]

    def get_verification_id(self, obj: TranscriptRequest):
        # Do not expose the verification ID before issuance. It is the
        # public lookup key, so it only appears once issued or revoked.
        if obj.status not in {"ISSUED", "REVOKED"}:
            return None
        return str(obj.verification_id) if obj.verification_id else None

    def get_sha256_hash(self, obj: TranscriptRequest):
        return obj.sha256_hash or None

    def get_certificate_serial(self, obj: TranscriptRequest):
        return obj.certificate_serial or None

    def get_rejection_reason(self, obj: TranscriptRequest):
        return obj.rejection_reason or None

    def get_revocation_reason(self, obj: TranscriptRequest):
        return obj.revocation_reason or None

    def get_replacement_reason(self, obj: TranscriptRequest):
        return obj.replacement_reason or None

    def get_supersedes_ref(self, obj: TranscriptRequest):
        return obj.replaces.reference_code if obj.replaces else None

    def get_award_class(self, obj: TranscriptRequest):
        return obj.award_class_snapshot or obj.student.compute_academic_metrics()["standing"]

    def get_cgpa(self, obj: TranscriptRequest) -> float:
        if obj.cgpa_snapshot is not None:
            return obj.cgpa_snapshot
        return obj.student.compute_academic_metrics()["cgpa"]

    def get_gpa_scale(self, obj: TranscriptRequest) -> float:
        if obj.gpa_scale_snapshot is not None:
            return obj.gpa_scale_snapshot
        return obj.student.gpa_scale

    def get_approved_results_count(self, obj: TranscriptRequest) -> int:
        return obj.student.results.filter(approved=True).count()

    def get_pending_results_count(self, obj: TranscriptRequest) -> int:
        return obj.student.results.filter(approved=False).count()


class CreateTranscriptRequestSerializer(serializers.Serializer):
    recipient_name = serializers.CharField(max_length=255)
    recipient_organization = serializers.CharField(max_length=255)
    recipient_email = serializers.EmailField()
    purpose = serializers.CharField(max_length=255)
    delivery_mode = serializers.ChoiceField(
        choices=DeliveryMode.choices,
        default=DeliveryMode.DIGITAL,
    )


class ReasonActionSerializer(serializers.Serializer):
    reason = serializers.CharField(min_length=3, max_length=1000)


class DocumentVerifyUploadSerializer(serializers.Serializer):
    file = serializers.FileField()
    verification_id = serializers.CharField(required=False, allow_blank=True, default="")
