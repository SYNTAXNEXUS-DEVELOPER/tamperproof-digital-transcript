"""Serializers for authentication, MFA, password reset, and user administration."""

from django.contrib.auth.password_validation import validate_password
from rest_framework import serializers

from accounts.models import User, UserRole


class UserSerializer(serializers.ModelSerializer):
    """Matches Team 1's `User` TypeScript interface."""

    id = serializers.CharField(read_only=True)
    department = serializers.SerializerMethodField()
    faculty = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            "id",
            "email",
            "full_name",
            "role",
            "department",
            "faculty",
            "mfa_enabled",
            "is_active",
            "last_login",
        ]
        read_only_fields = ["id", "email", "last_login"]

    def get_department(self, obj: User):
        return obj.department or None

    def get_faculty(self, obj: User):
        return obj.faculty or None


class UserRoleUpdateSerializer(serializers.ModelSerializer):
    """Allows Super Administrators to update user role, activation, or MFA flag."""

    role = serializers.ChoiceField(choices=UserRole.choices, required=False)
    is_active = serializers.BooleanField(required=False)
    mfa_enabled = serializers.BooleanField(required=False)

    class Meta:
        model = User
        fields = ["role", "is_active", "mfa_enabled"]


class LoginSerializer(serializers.Serializer):
    email = serializers.EmailField()
    password = serializers.CharField(write_only=True, trim_whitespace=False)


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
