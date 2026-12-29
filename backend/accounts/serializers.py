"""Serializers for authentication, MFA, password reset, notifications, support, and user administration."""

from django.contrib.auth.password_validation import validate_password
from rest_framework import serializers

from accounts.models import (
    InstitutionalSettings,
    Notification,
    PasswordChangeRequest,
    SupportMessage,
    SupportTicket,
    User,
    UserRole,
)


class UserSerializer(serializers.ModelSerializer):
    """Institutional user payload aligned with frontend User contract."""

    id = serializers.CharField(read_only=True)
    department = serializers.SerializerMethodField()
    faculty = serializers.SerializerMethodField()
    staff_id = serializers.SerializerMethodField()
    matric_number = serializers.SerializerMethodField()
    programme = serializers.SerializerMethodField()
    current_level = serializers.SerializerMethodField()
    account_status = serializers.SerializerMethodField()
    suspended_by_name = serializers.SerializerMethodField()
    mfa_enrolment_required = serializers.SerializerMethodField()
    account_setup_required = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            "id",
            "email",
            "personal_email",
            "school_email",
            "full_name",
            "role",
            "department",
            "faculty",
            "staff_id",
            "matric_number",
            "programme",
            "current_level",
            "email_verified",
            "must_change_password",
            "mfa_enabled",
            "mfa_enrolment_required",
            "account_setup_required",
            "is_active",
            "account_status",
            "failed_login_attempts",
            "locked_until",
            "suspension_reason",
            "suspended_at",
            "suspended_by_name",
            "created_at",
            "last_login",
        ]
        read_only_fields = ["id", "email", "personal_email", "school_email", "created_at", "last_login"]

    def get_department(self, obj: User):
        return obj.department or None

    def get_faculty(self, obj: User):
        return obj.faculty or None

    def get_staff_id(self, obj: User):
        staff = getattr(obj, "staff_profile", None)
        if staff:
            return staff.staff_id
        stu = getattr(obj, "student_profile", None)
        if stu:
            return stu.matric_number
        return None

    def get_matric_number(self, obj: User):
        stu = getattr(obj, "student_profile", None)
        return stu.matric_number if stu else None

    def get_programme(self, obj: User):
        stu = getattr(obj, "student_profile", None)
        return stu.programme if stu else None

    def get_current_level(self, obj: User):
        stu = getattr(obj, "student_profile", None)
        return stu.current_level if stu else None

    def get_account_status(self, obj: User) -> str:
        from django.utils import timezone

        if not obj.is_active:
            return "SUSPENDED"
        if obj.locked_until and timezone.now() < obj.locked_until:
            return "LOCKED"
        return "ACTIVE"

    def get_mfa_enrolment_required(self, obj: User) -> bool:
        return obj.mfa_enrolment_required

    def get_account_setup_required(self, obj: User) -> bool:
        return obj.account_setup_required

    def get_suspended_by_name(self, obj: User):
        return obj.suspended_by.full_name if obj.suspended_by else None


class UserCreateSerializer(serializers.Serializer):
    full_name = serializers.CharField(max_length=255)
    # ``email`` is accepted as a legacy alias for the required personal
    # email so older clients keep working. The admin form sends
    # ``personal_email`` and the optional ``school_email``.
    email = serializers.EmailField(required=False, allow_blank=True)
    personal_email = serializers.EmailField(required=False, allow_blank=True)
    school_email = serializers.EmailField(required=False, allow_blank=True, allow_null=True)
    role = serializers.ChoiceField(choices=UserRole.choices)
    department = serializers.CharField(max_length=150, required=False, allow_blank=True, default="")
    faculty = serializers.CharField(max_length=150, required=False, allow_blank=True, default="")
    staff_id = serializers.CharField(max_length=64, required=False, allow_blank=True, default="")
    matric_number = serializers.CharField(max_length=64, required=False, allow_blank=True, default="")
    programme = serializers.CharField(max_length=200, required=False, allow_blank=True, default="")
    current_level = serializers.IntegerField(required=False, default=100, min_value=100, max_value=900)
    admission_year = serializers.IntegerField(required=False, min_value=1950, max_value=2100)
    is_active = serializers.BooleanField(required=False, default=True)
    password = serializers.CharField(required=False, allow_blank=True, write_only=True, trim_whitespace=False)
    generate_password = serializers.BooleanField(required=False, default=False)
    must_change_password = serializers.BooleanField(required=False)
    mfa_enabled = serializers.BooleanField(required=False, default=False)

    def validate(self, attrs):
        personal_email = (attrs.get("personal_email") or attrs.get("email") or "").strip().lower()
        if not personal_email:
            raise serializers.ValidationError(
                {"personal_email": "Personal email is required."}
            )
        attrs["personal_email"] = personal_email
        attrs["email"] = personal_email
        school_email = (attrs.get("school_email") or "").strip().lower()
        attrs["school_email"] = school_email or None
        return attrs


class UserProfileUpdateSerializer(serializers.Serializer):
    """Allows Super Administrators to update full user profile, role, and status."""

    full_name = serializers.CharField(max_length=255, required=False)
    email = serializers.EmailField(required=False)
    personal_email = serializers.EmailField(required=False)
    school_email = serializers.EmailField(required=False, allow_blank=True, allow_null=True)
    role = serializers.ChoiceField(choices=UserRole.choices, required=False)
    department = serializers.CharField(max_length=150, required=False, allow_blank=True)
    faculty = serializers.CharField(max_length=150, required=False, allow_blank=True)
    staff_id = serializers.CharField(max_length=64, required=False, allow_blank=True)
    matric_number = serializers.CharField(max_length=64, required=False, allow_blank=True)
    programme = serializers.CharField(max_length=200, required=False, allow_blank=True)
    current_level = serializers.IntegerField(required=False, min_value=100, max_value=900)
    is_active = serializers.BooleanField(required=False)
    mfa_enabled = serializers.BooleanField(required=False)
    email_verified = serializers.BooleanField(required=False)
    must_change_password = serializers.BooleanField(required=False)


class LoginSerializer(serializers.Serializer):
    email = serializers.EmailField(required=False)
    identifier = serializers.CharField(required=False, allow_blank=False)
    password = serializers.CharField(write_only=True, trim_whitespace=False)
    login_category = serializers.ChoiceField(
        choices=["student", "staff", "admin"],
        required=False,
        allow_blank=True,
    )

    def validate(self, attrs):
        raw_id = (attrs.get("identifier") or attrs.get("email") or "").strip()
        if not raw_id:
            raise serializers.ValidationError({"identifier": "Email, matriculation number, or staff ID is required."})
        attrs["identifier"] = raw_id
        return attrs


class MFAVerifySerializer(serializers.Serializer):
    mfa_session_token = serializers.UUIDField()
    code = serializers.CharField(min_length=6, max_length=16)


class ChangePasswordSerializer(serializers.Serializer):
    current_password = serializers.CharField(required=False, allow_blank=True, write_only=True, trim_whitespace=False)
    new_password = serializers.CharField(write_only=True, trim_whitespace=False)

    def validate_new_password(self, value: str) -> str:
        validate_password(value)
        return value


class PasswordResetRequestSerializer(serializers.Serializer):
    email = serializers.EmailField()


class PasswordResetConfirmSerializer(serializers.Serializer):
    uid = serializers.CharField(required=False, allow_blank=True)
    token = serializers.CharField()
    new_password = serializers.CharField(write_only=True, trim_whitespace=False)

    def validate_new_password(self, value: str) -> str:
        validate_password(value)
        return value


class PasswordChangeRequestCreateSerializer(serializers.Serializer):
    reason = serializers.CharField(min_length=10, max_length=1000)


class PasswordChangeRequestReviewSerializer(serializers.Serializer):
    decision = serializers.ChoiceField(choices=["APPROVED", "REJECTED"])
    review_notes = serializers.CharField(required=False, allow_blank=True, default="", max_length=1000)


class PasswordChangeRequestSerializer(serializers.ModelSerializer):
    id = serializers.CharField(read_only=True)
    user_id = serializers.CharField(source="user.id", read_only=True)
    user_name = serializers.CharField(source="user.full_name", read_only=True)
    user_email = serializers.EmailField(source="user.email", read_only=True)
    matric_number = serializers.SerializerMethodField()
    reviewed_by_name = serializers.SerializerMethodField()

    class Meta:
        model = PasswordChangeRequest
        fields = [
            "id",
            "user_id",
            "user_name",
            "user_email",
            "matric_number",
            "reason",
            "status",
            "reviewed_by_name",
            "review_notes",
            "reviewed_at",
            "created_at",
        ]

    def get_matric_number(self, obj: PasswordChangeRequest):
        stu = getattr(obj.user, "student_profile", None)
        return stu.matric_number if stu else None

    def get_reviewed_by_name(self, obj: PasswordChangeRequest):
        return obj.reviewed_by.full_name if obj.reviewed_by else None


class InstitutionalSettingsSerializer(serializers.ModelSerializer):
    class Meta:
        model = InstitutionalSettings
        fields = [
            "institution_name",
            "allowed_email_domains",
            "enforce_email_domain",
            "require_admin_password_approval",
            "matric_number_pattern",
            "dual_control_revocation",
            "max_failed_logins",
            "lockout_minutes",
            "updated_at",
        ]
        read_only_fields = ["updated_at"]


class NotificationSerializer(serializers.ModelSerializer):
    id = serializers.CharField(read_only=True)

    class Meta:
        model = Notification
        fields = [
            "id",
            "title",
            "message",
            "category",
            "tone",
            "target_url",
            "target_ref",
            "is_read",
            "read_at",
            "created_at",
        ]


class SupportMessageSerializer(serializers.ModelSerializer):
    id = serializers.CharField(read_only=True)
    sender_name = serializers.SerializerMethodField()
    sender_role = serializers.SerializerMethodField()

    class Meta:
        model = SupportMessage
        fields = ["id", "sender_name", "sender_role", "message", "is_staff_reply", "created_at"]

    def get_sender_name(self, obj: SupportMessage):
        return obj.sender.full_name if obj.sender else "System"

    def get_sender_role(self, obj: SupportMessage):
        return obj.sender.role if obj.sender else "SYSTEM"


class SupportTicketSerializer(serializers.ModelSerializer):
    id = serializers.CharField(read_only=True)
    user_name = serializers.CharField(source="user.full_name", read_only=True)
    user_email = serializers.EmailField(source="user.email", read_only=True)
    user_role = serializers.CharField(source="user.role", read_only=True)
    assigned_to_name = serializers.SerializerMethodField()
    messages = SupportMessageSerializer(many=True, read_only=True)

    class Meta:
        model = SupportTicket
        fields = [
            "id",
            "ticket_ref",
            "user_name",
            "user_email",
            "user_role",
            "category",
            "subject",
            "description",
            "status",
            "assigned_to_name",
            "resolved_at",
            "created_at",
            "updated_at",
            "messages",
        ]

    def get_assigned_to_name(self, obj: SupportTicket):
        return obj.assigned_to.full_name if obj.assigned_to else None
