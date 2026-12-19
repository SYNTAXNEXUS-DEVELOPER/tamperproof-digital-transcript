"""Views for authentication, MFA, password reset, and user management."""

from datetime import timedelta

from django.conf import settings
from django.contrib.auth import authenticate
from django.contrib.auth.tokens import default_token_generator
from django.core.mail import send_mail
from django.shortcuts import get_object_or_404
from django.utils import timezone
from django.utils.encoding import force_bytes, force_str
from django.utils.http import urlsafe_base64_decode, urlsafe_base64_encode
from rest_framework import status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.views import TokenRefreshView
import pyotp

from accounts.models import MFASession, User, UserRole
from accounts.permissions import IsSuperAdmin
from accounts.serializers import (
    LoginSerializer,
    MFAVerifySerializer,
    PasswordResetConfirmSerializer,
    PasswordResetRequestSerializer,
    UserCreateSerializer,
    UserRoleUpdateSerializer,
    UserSerializer,
)
from audit.models import AuditEventType, AuditOutcome
from audit.services import log_audit_event


def _issue_jwt_pair(user: User) -> dict:
    refresh = RefreshToken.for_user(user)
    refresh["role"] = user.role
    refresh["email"] = user.email
    return {
        "access": str(refresh.access_token),
        "refresh": str(refresh),
    }


class LoginView(APIView):
    """POST /api/v1/auth/login/ — Authenticate credentials and enforce MFA if enabled."""

    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "auth"

    def post(self, request):
        serializer = LoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        raw_identifier = serializer.validated_data["identifier"].strip()
        password = serializer.validated_data["password"]

        email = raw_identifier.lower()
        if "@" not in raw_identifier:
            from academics.models import StaffProfile, StudentProfile

            stu = StudentProfile.objects.select_related("user").filter(matric_number__iexact=raw_identifier).first()
            if stu:
                email = stu.user.email
            else:
                stf = StaffProfile.objects.select_related("user").filter(staff_id__iexact=raw_identifier).first()
                if stf:
                    email = stf.user.email

        existing = User.objects.filter(email=email).first()
        if existing and not existing.is_active:
            log_audit_event(
                event_type=AuditEventType.LOGIN,
                actor_name=existing.full_name,
                actor_role=existing.role,
                target_ref=email,
                outcome=AuditOutcome.FAILURE,
                request=request,
                details="Login rejected: account is suspended.",
            )
            return Response(
                {"detail": "This account has been suspended. Contact the Super Administrator."},
                status=status.HTTP_403_FORBIDDEN,
            )

        user = authenticate(request, username=email, password=password)
        if user is None:
            log_audit_event(
                event_type=AuditEventType.LOGIN,
                actor_name=existing.full_name if existing else email,
                actor_role=existing.role if existing else "UNKNOWN",
                target_ref=email,
                outcome=AuditOutcome.FAILURE,
                request=request,
                details="Invalid email or password.",
            )
            return Response(
                {"detail": "Invalid institutional email or password."},
                status=status.HTTP_401_UNAUTHORIZED,
            )

        if user.mfa_enabled:
            mfa_session = MFASession.objects.create(
                user=user,
                expires_at=timezone.now() + timedelta(minutes=settings.MFA_SESSION_TTL_MINUTES),
            )
            return Response(
                {
                    "mfa_required": True,
                    "mfa_session_token": str(mfa_session.id),
                    "user": UserSerializer(user).data,
                },
                status=status.HTTP_200_OK,
            )

        user.last_login = timezone.now()
        user.save(update_fields=["last_login"])
        tokens = _issue_jwt_pair(user)

        log_audit_event(
            event_type=AuditEventType.LOGIN,
            actor=user,
            target_ref=user.email,
            outcome=AuditOutcome.SUCCESS,
            request=request,
            details="User authenticated via email and password.",
        )

        return Response(
            {
                "mfa_required": False,
                "tokens": tokens,
                "user": UserSerializer(user).data,
            },
            status=status.HTTP_200_OK,
        )


class MFAVerifyView(APIView):
    """POST /api/v1/auth/mfa/verify/ — Complete 6-digit TOTP MFA verification."""

    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "auth"

    def post(self, request):
        serializer = MFAVerifySerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        token_id = serializer.validated_data["mfa_session_token"]
        code = serializer.validated_data["code"].strip()

        mfa_session = MFASession.objects.select_related("user").filter(id=token_id).first()
        if not mfa_session or not mfa_session.is_valid:
            return Response(
                {"detail": "MFA session is invalid or has expired. Please sign in again."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        user = mfa_session.user
        if not user.is_active:
            return Response(
                {"detail": "This account has been suspended."},
                status=status.HTTP_403_FORBIDDEN,
            )

        dev_bypass = settings.MFA_DEV_BYPASS_CODE
        code_valid = user.verify_totp(code) or (bool(dev_bypass) and code == dev_bypass)
        if not code_valid:
            log_audit_event(
                event_type=AuditEventType.MFA_VERIFIED,
                actor=user,
                target_ref=user.email,
                outcome=AuditOutcome.FAILURE,
                request=request,
                details="Invalid 6-digit MFA verification code supplied.",
            )
            return Response(
                {"detail": "Invalid 6-digit authentication code."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        now = timezone.now()
        mfa_session.used_at = now
        mfa_session.save(update_fields=["used_at"])

        user.last_login = now
        user.save(update_fields=["last_login"])
        tokens = _issue_jwt_pair(user)

        log_audit_event(
            event_type=AuditEventType.MFA_VERIFIED,
            actor=user,
            target_ref=user.email,
            outcome=AuditOutcome.SUCCESS,
            request=request,
            details="Multi-factor authentication succeeded and JWT session issued.",
        )

        return Response(
            {
                "mfa_required": False,
                "tokens": tokens,
                "user": UserSerializer(user).data,
            },
            status=status.HTTP_200_OK,
        )


class CurrentUserView(APIView):
    """GET /api/v1/auth/me/ — Return authenticated user profile."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        return Response(UserSerializer(request.user).data)


class CustomTokenRefreshView(TokenRefreshView):
    """POST /api/v1/auth/refresh/ — Exchange refresh token for a new access token."""

    permission_classes = [AllowAny]


class PasswordResetRequestView(APIView):
    """POST /api/v1/auth/password-reset/ — Trigger password reset email."""

    permission_classes = [AllowAny]

    def post(self, request):
        serializer = PasswordResetRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        email = serializer.validated_data["email"].lower().strip()
        user = User.objects.filter(email=email, is_active=True).first()
        if user:
            uid = urlsafe_base64_encode(force_bytes(user.pk))
            token = default_token_generator.make_token(user)
            reset_link = f"{settings.PUBLIC_VERIFICATION_BASE_URL.rsplit('/verify', 1)[0]}/reset-password?uid={uid}&token={token}"
            send_mail(
                subject="VeriTranscript — Password Reset Request",
                message=(
                    f"Hello {user.full_name},\n\n"
                    f"Use the following link to reset your VeriTranscript password:\n{reset_link}\n\n"
                    f"UID: {uid}\nToken: {token}\n"
                ),
                from_email=settings.DEFAULT_FROM_EMAIL,
                recipient_list=[user.email],
                fail_silently=True,
            )

        return Response(
            {"detail": f"If an account exists for {email}, a password reset link has been sent."},
            status=status.HTTP_200_OK,
        )


class PasswordResetConfirmView(APIView):
    """POST /api/v1/auth/password-reset/confirm/ — Validate uid/token and update password."""

    permission_classes = [AllowAny]

    def post(self, request):
        serializer = PasswordResetConfirmSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        uid = serializer.validated_data["uid"]
        token = serializer.validated_data["token"]
        new_password = serializer.validated_data["new_password"]

        try:
            user_id = force_str(urlsafe_base64_decode(uid))
            user = User.objects.get(pk=user_id, is_active=True)
        except (ValueError, TypeError, OverflowError, User.DoesNotExist):
            return Response(
                {"detail": "Invalid password reset link."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if not default_token_generator.check_token(user, token):
            return Response(
                {"detail": "Password reset token is invalid or has expired."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        user.set_password(new_password)
        user.save(update_fields=["password"])
        return Response(
            {"detail": "Your password has been updated. You may now sign in."},
            status=status.HTTP_200_OK,
        )


class UserListView(APIView):
    """GET / POST /api/v1/users/ — List or provision institutional user accounts (Super Admin only)."""

    permission_classes = [IsSuperAdmin]

    def get(self, request):
        users = User.objects.select_related("staff_profile", "student_profile").all()
        return Response(UserSerializer(users, many=True).data)

    def post(self, request):
        serializer = UserCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        email = data["email"].lower().strip()
        if User.objects.filter(email=email).exists():
            return Response(
                {"detail": "An account with this institutional email already exists."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        role = data["role"]
        user = User.objects.create_user(
            email=email,
            password=None,
            full_name=data["full_name"].strip(),
            role=role,
            department=data.get("department", "").strip(),
            mfa_enabled=(role != UserRole.STUDENT),
            is_staff=(role == UserRole.SUPER_ADMIN),
        )
        staff_id = data.get("staff_id", "").strip()
        if staff_id and role != UserRole.STUDENT:
            from academics.models import StaffProfile

            StaffProfile.objects.get_or_create(
                user=user,
                defaults={"staff_id": staff_id, "designation": role},
            )

        log_audit_event(
            event_type=AuditEventType.USER_ROLE_UPDATED,
            actor=request.user,
            target_ref=user.email,
            outcome=AuditOutcome.SUCCESS,
            request=request,
            details=f"Provisioned user account {user.email} with role {role}.",
        )
        return Response(UserSerializer(user).data, status=status.HTTP_201_CREATED)


class UserDetailUpdateView(APIView):
    """PATCH /api/v1/users/{id}/ — Update user role or activation status (Super Admin only)."""

    permission_classes = [IsSuperAdmin]

    def patch(self, request, user_id):
        target_user = get_object_or_404(User, pk=user_id)
        old_role = target_user.role
        old_active = target_user.is_active

        serializer = UserRoleUpdateSerializer(target_user, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)

        if target_user.pk == request.user.pk and serializer.validated_data.get("is_active") is False:
            return Response(
                {"detail": "You cannot suspend your own Super Administrator account."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        serializer.save()

        log_audit_event(
            event_type=AuditEventType.USER_ROLE_UPDATED,
            actor=request.user,
            target_ref=target_user.email,
            outcome=AuditOutcome.SUCCESS,
            request=request,
            details=(
                f"Updated account governance for {target_user.email}: "
                f"role {old_role} -> {target_user.role}, "
                f"is_active {old_active} -> {target_user.is_active}."
            ),
        )

        return Response(UserSerializer(target_user).data)


class UserResetMfaView(APIView):
    """POST /api/v1/users/{id}/reset-mfa/ — Rotate TOTP MFA secret & return authenticator setup URI."""

    permission_classes = [IsSuperAdmin]

    def post(self, request, user_id):
        target_user = get_object_or_404(User, pk=user_id)
        target_user.mfa_secret = pyotp.random_base32()
        target_user.mfa_enabled = True
        target_user.save(update_fields=["mfa_secret", "mfa_enabled"])
        MFASession.objects.filter(user=target_user).delete()

        otpauth_uri = pyotp.TOTP(target_user.mfa_secret).provisioning_uri(
            name=target_user.email,
            issuer_name=settings.INSTITUTION_NAME,
        )

        log_audit_event(
            event_type=AuditEventType.USER_ROLE_UPDATED,
            actor=request.user,
            target_ref=target_user.email,
            outcome=AuditOutcome.SUCCESS,
            request=request,
            details=f"Rotated TOTP MFA authenticator secret for {target_user.email}.",
        )

        return Response(
            {
                "user_id": str(target_user.id),
                "email": target_user.email,
                "full_name": target_user.full_name,
                "mfa_enabled": True,
                "mfa_secret": target_user.mfa_secret,
                "otpauth_uri": otpauth_uri,
            },
            status=status.HTTP_200_OK,
        )
