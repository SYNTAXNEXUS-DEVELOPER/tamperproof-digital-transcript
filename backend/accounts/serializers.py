"""Serializers for authentication, MFA, password reset, and user administration."""

from django.contrib.auth.password_validation import validate_password
from rest_framework import serializers

from accounts.models import User, UserRole


class UserSerializer(serializers.ModelSerializer):
    """Matches Team 1's `User` TypeScript interface."""

    id = serializers.CharField(read_only=True)
    department = serializers.SerializerMethodField()
    faculty = serializers.SerializerMethodField()
    staff_id = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            "id",
            "email",
            "full_name",
            "role",
            "department",
            "faculty",
            "staff_id",
            "mfa_enabled",
            "is_active",
            "last_login",
        ]
        read_only_fields = ["id", "email", "last_login"]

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


class UserCreateSerializer(serializers.Serializer):
    full_name = serializers.CharField(max_length=255)
    email = serializers.EmailField()
    role = serializers.ChoiceField(choices=UserRole.choices)
    department = serializers.CharField(max_length=150, required=False, allow_blank=True, default="")
    staff_id = serializers.CharField(max_length=64, required=False, allow_blank=True, default="")


class UserRoleUpdateSerializer(serializers.ModelSerializer):
    """Allows Super Administrators to update user role, activation, or MFA flag."""

    role = serializers.ChoiceField(choices=UserRole.choices, required=False)
    is_active = serializers.BooleanField(required=False)
    mfa_enabled = serializers.BooleanField(required=False)

    class Meta:
        model = User
        fields = ["role", "is_active", "mfa_enabled"]


class LoginSerializer(serializers.Serializer):
    email = serializers.EmailField(required=False)
    identifier = serializers.CharField(required=False, allow_blank=False)
    password = serializers.CharField(write_only=True, trim_whitespace=False)

    def validate(self, attrs):
        raw_id = (attrs.get("identifier") or attrs.get("email") or "").strip()
        if not raw_id:
            raise serializers.ValidationError({"identifier": "Email, matriculation number, or staff ID is required."})
        attrs["identifier"] = raw_id
        return attrs


class MFAVerifySerializer(serializers.Serializer):
    mfa_session_token = serializers.UUIDField()
    code = serializers.CharField(min_length=6, max_length=6)


class PasswordResetRequestSerializer(serializers.Serializer):
    email = serializers.EmailField()


class PasswordResetConfirmSerializer(serializers.Serializer):
    uid = serializers.CharField()
    token = serializers.CharField()
    new_password = serializers.CharField(write_only=True, trim_whitespace=False)

    def validate_new_password(self, value: str) -> str:
        validate_password(value)
        return value
