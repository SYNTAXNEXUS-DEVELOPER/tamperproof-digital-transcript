"""Views for authentication, role separation, MFA, email verification, password workflows, notifications, support, and user management."""

from datetime import timedelta
import secrets
from urllib.parse import urlparse, urlunparse

from django.conf import settings
from django.contrib.auth.hashers import check_password as check_password_hash
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from django.db.models import Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from django.utils.encoding import force_bytes, force_str
from django.utils.http import urlsafe_base64_decode, urlsafe_base64_encode
from rest_framework import status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.views import TokenRefreshView
import pyotp

from accounts.models import (
    ADMIN_ROLES,
    EmailVerificationToken,
    InstitutionalSettings,
    MFASession,
    Notification,
    PasswordChangeRequest,
    PasswordResetToken,
    STAFF_ROLES,
    STUDENT_ROLES,
    SupportMessage,
    SupportTicket,
    User,
    UserRole,
)
from accounts.permissions import IsSuperAdmin
from accounts.serializers import (
    ChangePasswordSerializer,
    InstitutionalSettingsSerializer,
    LoginSerializer,
    MFAVerifySerializer,
    NotificationSerializer,
    PasswordChangeRequestCreateSerializer,
    PasswordChangeRequestReviewSerializer,
    PasswordChangeRequestSerializer,
    PasswordResetConfirmSerializer,
    PasswordResetRequestSerializer,
    SupportTicketSerializer,
    UserCreateSerializer,
    UserProfileUpdateSerializer,
    UserSerializer,
)
from accounts.services import (
    create_notification,
    find_user_by_login_email,
    generate_secure_password,
    generate_staff_initial_password,
    invalidate_mfa_sessions,
    revoke_all_refresh_tokens,
    get_role_portal_path,
    mark_notifications_read_for_ref,
    notify_roles,
    send_institutional_email,
    validate_institutional_email,
    validate_matric_number,
)
from audit.models import AuditEvent, AuditEventType, AuditOutcome
from audit.services import log_audit_event

CATEGORY_ALLOWED_ROLES = {
    "student": STUDENT_ROLES,
    "staff": STAFF_ROLES - ADMIN_ROLES,
    "admin": ADMIN_ROLES,
}


def _issue_jwt_pair(user: User) -> dict:
    refresh = RefreshToken.for_user(user)
    refresh["role"] = user.role
    refresh["email"] = user.email
    return {
        "access": str(refresh.access_token),
        "refresh": str(refresh),
    }


# Precomputed hash of a throwaway value, used only to spend similar time
# checking a password for an account that does not exist.
_DUMMY_PASSWORD_HASH = (
    "pbkdf2_sha256$600000$dummysaltdummysalt$"
    "0000000000000000000000000000000000000000000="
)


def _setup_flags(user: User) -> dict:
    return {
        "must_change_password": user.must_change_password,
        "mfa_enrolment_required": user.mfa_enrolment_required,
        "account_setup_required": user.account_setup_required,
    }


def _frontend_base_url() -> str:
    """Return the public frontend origin used in account emails.

    ``FRONTEND_BASE_URL`` wins when configured. Otherwise derive it from the
    public verification URL, whose final path segment is the verification
    route rather than part of the frontend origin.
    """
    configured = (getattr(settings, "FRONTEND_BASE_URL", "") or "").strip().rstrip("/")
    if configured:
        return configured
    base = (settings.PUBLIC_VERIFICATION_BASE_URL or "").strip().rstrip("/")
    parsed = urlparse(base)
    if not parsed.scheme or not parsed.netloc:
        return base
    path = parsed.path.rstrip("/")
    for suffix in ("/verify", "/transcript"):
        if path.endswith(suffix):
            path = path[: -len(suffix)]
            break
    else:
        # A bare origin has no route segment to remove. For a nested
        # verification path, keep any frontend subpath before the last
        # segment.
        if path and "/" in path.strip("/"):
            path = path.rsplit("/", 1)[0]
        elif path:
            path = ""
    return urlunparse((parsed.scheme, parsed.netloc, path, "", "", "")).rstrip("/")


def _login_category_for_role(role: str) -> str:
    if role == UserRole.STUDENT:
        return "student"
    if role == UserRole.SUPER_ADMIN:
        return "admin"
    return "staff"


def _send_welcome_email(user: User, temporary_password: str, login_id: str = ""):
    """Send the provisioning welcome email without hiding delivery failure.

    Returns ``(sent, warning, recipients)``. Console and dummy backends do
    not deliver mail, and the console backend would print the temporary
    password to server logs, so both are reported as not configured.
    """
    recipients = []
    for address in (user.personal_email, user.school_email):
        normalized = (address or "").strip().lower()
        if normalized and normalized not in recipients:
            recipients.append(normalized)

    backend = (getattr(settings, "EMAIL_BACKEND", "") or "").lower()
    if backend.endswith("console.emailbackend") or backend.endswith("dummy.emailbackend"):
        return (
            False,
            "Account created, but the welcome email was not sent because email delivery is not configured on the server. Give the initial password to the user privately and check the SMTP settings.",
            recipients,
        )

    login_link = f"{_frontend_base_url()}/login?category={_login_category_for_role(user.role)}"
    identifier_lines = [f"Personal email: {user.personal_email}"]
    if user.school_email:
        identifier_lines.append(f"School email: {user.school_email}")
    if login_id:
        label = "Matriculation number" if user.role == UserRole.STUDENT else "Staff ID"
        identifier_lines.append(f"{label}: {login_id}")
    identifiers = "\n".join(identifier_lines)
    message = (
        f"Hello {user.full_name},\n\n"
        f"Your {user.get_role_display()} account has been created.\n\n"
        f"Login page: {login_link}\n"
        f"You can sign in with any of these:\n{identifiers}\n\n"
        f"Temporary password: {temporary_password}\n\n"
        "You must change this temporary password when you sign in for the first time. "
        "Do not share it with anyone.\n"
    )
    sent, _mail_error = send_institutional_email(
        subject="Your account is ready",
        message=message,
        recipient_list=recipients,
    )
    if not sent:
        return (
            False,
            "Account created, but the welcome email could not be sent. Give the initial password to the user privately and check the SMTP settings.",
            recipients,
        )
    return True, None, recipients


class LoginView(APIView):
    """POST /api/v1/auth/login/ - Authenticate credentials, enforce role-category separation & MFA."""

    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "auth"

    def post(self, request):
        serializer = LoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        raw_identifier = serializer.validated_data["identifier"].strip()
        password = serializer.validated_data["password"]
        login_category = (serializer.validated_data.get("login_category") or "").strip().lower()

        email = raw_identifier.lower()
        if "@" not in raw_identifier:
            from academics.models import StaffProfile, StudentProfile

            norm_id = "".join(raw_identifier.upper().split())
            stu = (
                StudentProfile.objects.select_related("user")
                .filter(Q(matric_number__iexact=raw_identifier) | Q(matric_normalized=norm_id))
                .first()
            )
            if stu:
                email = stu.user.email
            else:
                stf = (
                    StaffProfile.objects.select_related("user")
                    .filter(Q(staff_id__iexact=raw_identifier) | Q(staff_id__iexact=norm_id))
                    .first()
                )
                if stf:
                    email = stf.user.email

        existing = find_user_by_login_email(email)
        policy = InstitutionalSettings.get_solo()

        # Verify the password before revealing anything about the account.
        # Locked or suspended status is only disclosed after a correct
        # password, so this endpoint cannot be used to enumerate accounts.
        if existing is not None:
            password_ok = existing.check_password(password)
        else:
            check_password_hash(password, _DUMMY_PASSWORD_HASH)
            password_ok = False

        if not password_ok:
            if existing is not None and existing.is_active:
                already_locked = bool(
                    existing.locked_until and timezone.now() < existing.locked_until
                )
                if not already_locked:
                    existing.failed_login_attempts += 1
                    if existing.failed_login_attempts >= max(3, policy.max_failed_logins):
                        existing.locked_until = timezone.now() + timedelta(
                            minutes=max(1, policy.lockout_minutes)
                        )
                    existing.save(update_fields=["failed_login_attempts", "locked_until"])

            log_audit_event(
                event_type=AuditEventType.LOGIN,
                actor_name=existing.full_name if existing else email,
                actor_role=existing.role if existing else "UNKNOWN",
                target_ref=email,
                outcome=AuditOutcome.FAILURE,
                request=request,
                details="Invalid credentials.",
            )
            return Response(
                {"detail": "Invalid email/ID or password."},
                status=status.HTTP_401_UNAUTHORIZED,
            )

        user = existing

        if user.locked_until and timezone.now() < user.locked_until:
            log_audit_event(
                event_type=AuditEventType.LOGIN,
                actor_name=user.full_name,
                actor_role=user.role,
                target_ref=email,
                outcome=AuditOutcome.FAILURE,
                request=request,
                details="Login rejected: account temporarily locked due to repeated failed attempts.",
            )
            return Response(
                {"detail": "Account temporarily locked due to repeated failed login attempts. Try again later."},
                status=status.HTTP_403_FORBIDDEN,
            )

        if not user.is_active:
            log_audit_event(
                event_type=AuditEventType.LOGIN,
                actor_name=user.full_name,
                actor_role=user.role,
                target_ref=email,
                outcome=AuditOutcome.FAILURE,
                request=request,
                details="Login rejected: account is suspended.",
            )
            return Response(
                {"detail": "This account has been suspended. Contact the Super Administrator."},
                status=status.HTTP_403_FORBIDDEN,
            )

        # Enforce backend login-category role separation
        if login_category in CATEGORY_ALLOWED_ROLES:
            allowed_roles = CATEGORY_ALLOWED_ROLES[login_category]
            if user.role not in allowed_roles:
                log_audit_event(
                    event_type=AuditEventType.LOGIN,
                    actor=user,
                    target_ref=user.email,
                    outcome=AuditOutcome.FAILURE,
                    request=request,
                    details=f"Login category mismatch: role '{user.role}' attempted '{login_category}' login.",
                )
                category_labels = {
                    "student": "Student",
                    "staff": "Staff & Approver",
                    "admin": "Administrator",
                }
                return Response(
                    {
                        "detail": (
                            f"Access denied: your account role ({user.get_role_display()}) is not authorized "
                            f"for the {category_labels.get(login_category, login_category)} login portal."
                        )
                    },
                    status=status.HTTP_403_FORBIDDEN,
                )

        if user.failed_login_attempts or user.locked_until:
            user.failed_login_attempts = 0
            user.locked_until = None
            user.save(update_fields=["failed_login_attempts", "locked_until"])

        if user.mfa_enrolled:
            invalidate_mfa_sessions(user)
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
            details=f"User authenticated via '{login_category or 'direct'}' portal.",
        )

        return Response(
            {
                "mfa_required": False,
                **_setup_flags(user),
                "tokens": tokens,
                "user": UserSerializer(user).data,
            },
            status=status.HTTP_200_OK,
        )


class LogoutView(APIView):
    """POST /api/v1/auth/logout/ - Revoke the supplied refresh token and audit.

    The frontend should send {"refresh": "<refresh token>"}. Without it the
    access token simply expires, but the refresh token stays usable, so
    sending it is part of signing out properly.
    """

    permission_classes = [IsAuthenticated]

    def post(self, request):
        raw_refresh = (request.data.get("refresh") or "").strip()
        if raw_refresh:
            try:
                refresh = RefreshToken(raw_refresh)
            except TokenError:
                return Response(
                    {"detail": "Refresh token is invalid or has already been revoked."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            if str(refresh.get("user_id")) != str(request.user.pk):
                return Response(
                    {"detail": "Refresh token does not belong to this account."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            refresh.blacklist()
        log_audit_event(
            event_type=AuditEventType.LOGOUT,
            actor=request.user,
            target_ref=request.user.email,
            outcome=AuditOutcome.SUCCESS,
            request=request,
            details="User signed out.",
        )
        return Response({"detail": "Signed out successfully."})


class MFAVerifyView(APIView):
    """POST /api/v1/auth/mfa/verify/ - Complete 6-digit TOTP or single-use recovery code verification."""

    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "auth"

    def post(self, request):
        serializer = MFAVerifySerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        token_id = serializer.validated_data["mfa_session_token"]
        code = serializer.validated_data["code"].strip()

        with transaction.atomic():
            mfa_session = (
                MFASession.objects.select_for_update()
                .select_related("user")
                .filter(id=token_id)
                .first()
            )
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

            # TOTP or a single-use recovery code only. No shared bypass
            # code exists in any environment.
            code_valid = user.verify_totp(code) or user.verify_recovery_code(code)
            if not code_valid:
                mfa_session.failed_attempts += 1
                if mfa_session.failed_attempts >= getattr(settings, "MFA_MAX_FAILED_ATTEMPTS", 5):
                    mfa_session.used_at = timezone.now()
                mfa_session.save(update_fields=["failed_attempts", "used_at"])
                log_audit_event(
                    event_type=AuditEventType.MFA_VERIFIED,
                    actor=user,
                    target_ref=user.email,
                    outcome=AuditOutcome.FAILURE,
                    request=request,
                    details="Invalid MFA verification or recovery code supplied.",
                )
                return Response(
                    {"detail": "Invalid 6-digit authentication code or recovery code."},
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
                **_setup_flags(user),
                "tokens": tokens,
                "user": UserSerializer(user).data,
            },
            status=status.HTTP_200_OK,
        )


class MFAStatusView(APIView):
    """GET /api/v1/auth/mfa/status/ - Current user's 2FA status."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        return Response(
            {
                "mfa_enabled": request.user.mfa_enabled,
                "mfa_enrolled": request.user.mfa_enrolled,
                **_setup_flags(request.user),
                "recovery_codes_remaining": len(request.user.mfa_recovery_codes or []),
            }
        )


class MFASetupView(APIView):
    """POST /api/v1/auth/mfa/setup/ - Generate new encrypted TOTP secret & QR provisioning URI."""

    permission_classes = [IsAuthenticated]

    def post(self, request):
        user = request.user
        if user.mfa_enrolled:
            return Response(
                {"detail": "Two-factor authentication is already enabled. Disable it first before configuring a new authenticator."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        new_secret = pyotp.random_base32()
        user.set_mfa_secret(new_secret)
        user.save(update_fields=["mfa_secret_encrypted", "mfa_secret"])
        otpauth_uri = pyotp.TOTP(new_secret).provisioning_uri(
            name=user.email,
            issuer_name=settings.INSTITUTION_NAME,
        )
        return Response(
            {
                "mfa_secret": new_secret,
                "otpauth_uri": otpauth_uri,
            }
        )


class MFAConfirmSetupView(APIView):
    """POST /api/v1/auth/mfa/confirm/ - Verify TOTP code, enable 2FA, and issue recovery codes."""

    permission_classes = [IsAuthenticated]

    def post(self, request):
        code = (request.data.get("code") or "").strip()
        user = request.user
        if not user.verify_totp(code):
            return Response(
                {"detail": "Invalid 6-digit authenticator code. Please try again."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        user.mfa_enabled = True
        user.mfa_enrolled_at = timezone.now()
        recovery_codes = user.generate_recovery_codes(8)
        user.save(update_fields=["mfa_enabled", "mfa_enrolled_at", "mfa_recovery_codes"])

        log_audit_event(
            event_type=AuditEventType.MFA_CONFIGURED,
            actor=user,
            target_ref=user.email,
            outcome=AuditOutcome.SUCCESS,
            request=request,
            details="User enabled Two-Factor Authentication (TOTP) and generated recovery codes.",
        )
        create_notification(
            recipient=user,
            title="Two-Factor Authentication Enabled",
            message="TOTP 2FA is now active on your account. Keep your recovery codes in a safe place.",
            category=Notification.Category.SECURITY,
            tone=Notification.Tone.SUCCESS,
        )

        return Response(
            {
                "mfa_enabled": True,
                "recovery_codes": recovery_codes,
                "detail": "Two-factor authentication is now enabled.",
            }
        )


class MFADisableView(APIView):
    """POST /api/v1/auth/mfa/disable/ - Disable 2FA after verifying password and TOTP/recovery code."""

    permission_classes = [IsAuthenticated]

    def post(self, request):
        password = request.data.get("password") or ""
        code = (request.data.get("code") or "").strip()
        user = request.user

        if user.role in STAFF_ROLES:
            return Response(
                {"detail": "Two-factor authentication is required for staff and administrator accounts and cannot be disabled."},
                status=status.HTTP_403_FORBIDDEN,
            )
        if not user.check_password(password):
            return Response({"detail": "Current password is incorrect."}, status=status.HTTP_400_BAD_REQUEST)
        if user.mfa_enabled and not (user.verify_totp(code) or user.verify_recovery_code(code)):
            return Response(
                {"detail": "Valid 6-digit authenticator code or recovery code is required to disable 2FA."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        user.mfa_enabled = False
        user.mfa_enrolled_at = None
        user.mfa_recovery_codes = []
        user.save(update_fields=["mfa_enabled", "mfa_enrolled_at", "mfa_recovery_codes"])
        invalidate_mfa_sessions(user)
        revoke_all_refresh_tokens(user)

        log_audit_event(
            event_type=AuditEventType.MFA_CONFIGURED,
            actor=user,
            target_ref=user.email,
            outcome=AuditOutcome.WARNING,
            request=request,
            details="User disabled Two-Factor Authentication.",
        )
        return Response({"mfa_enabled": False, "detail": "Two-factor authentication has been disabled."})


class CurrentUserView(APIView):
    """GET /api/v1/auth/me/ - Return authenticated user profile."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        return Response(UserSerializer(request.user).data)


class CustomTokenRefreshView(TokenRefreshView):
    """POST /api/v1/auth/refresh/ - Exchange refresh token for a new access token."""

    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "auth"


class ChangePasswordView(APIView):
    """POST /api/v1/auth/change-password/ - Change own password (including first-login forced change)."""

    permission_classes = [IsAuthenticated]

    def post(self, request):
        serializer = ChangePasswordSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        user = request.user
        current_pw = serializer.validated_data.get("current_password") or ""
        new_pw = serializer.validated_data["new_password"]

        if not user.must_change_password:
            if not current_pw or not user.check_password(current_pw):
                return Response(
                    {"detail": "Current password is incorrect."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

        try:
            validate_password(new_pw, user=user)
        except DjangoValidationError as exc:
            return Response({"detail": " ".join(exc.messages)}, status=status.HTTP_400_BAD_REQUEST)
        if user.check_password(new_pw):
            return Response(
                {"detail": "New password must be different from the current password."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        user.set_password(new_pw)
        user.must_change_password = False
        user.save(update_fields=["password", "must_change_password"])
        # Old refresh tokens die with the old password. Issue a fresh pair
        # so this session can continue (still gated if MFA enrolment is due).
        revoke_all_refresh_tokens(user)
        invalidate_mfa_sessions(user)
        tokens = _issue_jwt_pair(user)

        log_audit_event(
            event_type=AuditEventType.PASSWORD_CHANGED,
            actor=user,
            target_ref=user.email,
            outcome=AuditOutcome.SUCCESS,
            request=request,
            details="User changed account password.",
        )
        return Response(
            {
                "detail": "Password updated successfully.",
                **_setup_flags(user),
                "tokens": tokens,
                "user": UserSerializer(user).data,
            }
        )


class EmailVerificationSendView(APIView):
    """POST /api/v1/auth/email/send-verification/ - Send single-use institutional email verification link."""

    permission_classes = [IsAuthenticated]

    def post(self, request):
        user = request.user
        verification_email = user.school_email or user.personal_email or user.email
        if user.school_email:
            ok_domain, err_msg = validate_institutional_email(user.school_email)
            if not ok_domain:
                return Response({"detail": err_msg}, status=status.HTTP_400_BAD_REQUEST)

        # Invalidate previous unused tokens
        EmailVerificationToken.objects.filter(user=user, used_at__isnull=True).update(used_at=timezone.now())

        raw_token = secrets.token_urlsafe(32)
        EmailVerificationToken.objects.create(
            user=user,
            token_hash=EmailVerificationToken.hash_token(raw_token),
            expires_at=timezone.now() + timedelta(hours=24),
        )
        uid = urlsafe_base64_encode(force_bytes(user.pk))
        verify_link = f"{_frontend_base_url()}/verify-email?uid={uid}&token={raw_token}"

        sent, mail_err = send_institutional_email(
            subject="VeriTranscript - Verify Your Email",
            message=(
                f"Hello {user.full_name},\n\n"
                f"Verify your email by opening the link below (expires in 24 hours):\n"
                f"{verify_link}\n\nVerification Token: {raw_token}\n"
            ),
            recipient_list=[verification_email],
        )
        if not sent:
            return Response(
                {
                    "detail": f"Email delivery failed ({mail_err}). Check SMTP configuration.",
                    "email_configured": False,
                },
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

        return Response({"detail": f"Verification email sent to {verification_email}.", "email_configured": True})


class EmailVerificationConfirmView(APIView):
    """POST /api/v1/auth/email/verify/ - Verify single-use email token."""

    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "auth"

    def post(self, request):
        raw_token = (request.data.get("token") or "").strip()
        if not raw_token:
            return Response({"detail": "Verification token is required."}, status=status.HTTP_400_BAD_REQUEST)

        token_hash = EmailVerificationToken.hash_token(raw_token)
        tok = EmailVerificationToken.objects.select_related("user").filter(token_hash=token_hash).first()
        if not tok or not tok.is_valid:
            return Response({"detail": "Verification token is invalid or has expired."}, status=status.HTTP_400_BAD_REQUEST)
        if not tok.user.is_active:
            return Response({"detail": "This account has been suspended."}, status=status.HTTP_403_FORBIDDEN)

        tok.used_at = timezone.now()
        tok.save(update_fields=["used_at"])
        tok.user.email_verified = True
        tok.user.save(update_fields=["email_verified"])

        log_audit_event(
            event_type=AuditEventType.EMAIL_VERIFIED,
            actor=tok.user,
            target_ref=tok.user.email,
            outcome=AuditOutcome.SUCCESS,
            request=request,
            details="Email address verified.",
        )
        return Response({"detail": "Email verified successfully.", "email_verified": True})


class PasswordResetRequestView(APIView):
    """POST /api/v1/auth/password-reset/ - Time-limited single-use password reset link."""

    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "auth"

    def post(self, request):
        serializer = PasswordResetRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        email = serializer.validated_data["email"].lower().strip()
        user = find_user_by_login_email(email, active_only=True)
        if user:
            policy = InstitutionalSettings.get_solo()
            if policy.require_admin_password_approval and user.role in STUDENT_ROLES:
                # Create an admin-reviewable request instead of bypassing approval policy
                PasswordChangeRequest.objects.create(
                    user=user,
                    reason="Forgot password recovery request submitted from login portal.",
                    status=PasswordChangeRequest.Status.PENDING,
                )
                notify_roles(
                    ADMIN_ROLES,
                    title="New Password Recovery Request",
                    message=f"{user.full_name} ({user.email}) requested password recovery.",
                    category=Notification.Category.SECURITY,
                    tone=Notification.Tone.WARNING,
                    target_url="/admin?tab=users",
                    target_ref=user.email,
                )
                log_audit_event(
                    event_type=AuditEventType.PASSWORD_RESET_REQUESTED,
                    actor=user,
                    target_ref=user.email,
                    outcome=AuditOutcome.SUCCESS,
                    request=request,
                    details="Student password recovery queued for Super Admin approval per policy.",
                )
            else:
                PasswordResetToken.objects.filter(user=user, used_at__isnull=True).update(used_at=timezone.now())
                raw_token = secrets.token_urlsafe(32)
                PasswordResetToken.objects.create(
                    user=user,
                    token_hash=PasswordResetToken.hash_token(raw_token),
                    purpose=PasswordResetToken.Purpose.RESET,
                    expires_at=timezone.now() + timedelta(minutes=30),
                )
                uid = urlsafe_base64_encode(force_bytes(user.pk))
                reset_link = f"{_frontend_base_url()}/reset-password?uid={uid}&token={raw_token}"
                sent, mail_err = send_institutional_email(
                    subject="VeriTranscript - Password Reset Request",
                    message=(
                        f"Hello {user.full_name},\n\n"
                        f"Use the single-use link below to reset your password (expires in 30 minutes):\n"
                        f"{reset_link}\n\nUID: {uid}\nToken: {raw_token}\n"
                    ),
                    recipient_list=[email],
                )
                log_audit_event(
                    event_type=AuditEventType.PASSWORD_RESET_REQUESTED,
                    actor=user,
                    target_ref=user.email,
                    outcome=AuditOutcome.SUCCESS if sent else AuditOutcome.FAILURE,
                    request=request,
                    details="Password reset link issued." if sent else f"Email delivery failed: {mail_err}",
                )
                if not sent:
                    return Response(
                        {"detail": f"Password reset email could not be delivered: {mail_err}"},
                        status=status.HTTP_503_SERVICE_UNAVAILABLE,
                    )

        return Response(
            {
                "detail": (
                    f"If an active account exists for {email}, recovery instructions have been processed "
                    "according to institutional policy."
                )
            },
            status=status.HTTP_200_OK,
        )


class PasswordResetConfirmView(APIView):
    """POST /api/v1/auth/password-reset/confirm/ - Validate single-use token and update password."""

    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "auth"

    def post(self, request):
        serializer = PasswordResetConfirmSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        uid = (serializer.validated_data.get("uid") or "").strip()
        raw_token = serializer.validated_data["token"].strip()
        new_password = serializer.validated_data["new_password"]

        token_hash = PasswordResetToken.hash_token(raw_token)
        tok = PasswordResetToken.objects.select_related("user").filter(token_hash=token_hash).first()
        if not tok or not tok.is_valid or not tok.user.is_active:
            return Response(
                {"detail": "Password reset token is invalid or has expired."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if uid:
            try:
                decoded_uid = force_str(urlsafe_base64_decode(uid))
                if str(tok.user_id) != decoded_uid:
                    return Response({"detail": "Invalid password reset link."}, status=status.HTTP_400_BAD_REQUEST)
            except Exception:
                return Response({"detail": "Invalid password reset link."}, status=status.HTTP_400_BAD_REQUEST)

        user = tok.user
        user.set_password(new_password)
        user.must_change_password = False
        user.failed_login_attempts = 0
        user.locked_until = None
        user.save(update_fields=["password", "must_change_password", "failed_login_attempts", "locked_until"])

        revoke_all_refresh_tokens(user)
        invalidate_mfa_sessions(user)
        tok.used_at = timezone.now()
        tok.save(update_fields=["used_at"])
        # Invalidate any other outstanding reset tokens
        PasswordResetToken.objects.filter(user=user, used_at__isnull=True).update(used_at=timezone.now())
        PasswordChangeRequest.objects.filter(
            user=user, status=PasswordChangeRequest.Status.APPROVED
        ).update(status=PasswordChangeRequest.Status.COMPLETED)

        log_audit_event(
            event_type=AuditEventType.PASSWORD_CHANGED,
            actor=user,
            target_ref=user.email,
            outcome=AuditOutcome.SUCCESS,
            request=request,
            details=f"Password updated using single-use {tok.purpose} token.",
        )

        return Response(
            {"detail": "Your password has been updated. You may now sign in."},
            status=status.HTTP_200_OK,
        )


class PasswordChangeRequestListCreateView(APIView):
    """GET / POST /api/v1/auth/password-change-requests/ - Student submits or Super Admin views requests."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        qs = PasswordChangeRequest.objects.select_related("user__student_profile", "reviewed_by")
        if request.user.role != UserRole.SUPER_ADMIN:
            qs = qs.filter(user=request.user)
        return Response(PasswordChangeRequestSerializer(qs, many=True).data)

    def post(self, request):
        serializer = PasswordChangeRequestCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        req_obj = PasswordChangeRequest.objects.create(
            user=request.user,
            reason=serializer.validated_data["reason"].strip(),
            status=PasswordChangeRequest.Status.PENDING,
        )
        notify_roles(
            ADMIN_ROLES,
            title="New Password Change Request",
            message=f"{request.user.full_name} submitted a password change request.",
            category=Notification.Category.SECURITY,
            tone=Notification.Tone.WARNING,
            target_url="/admin?tab=users",
            target_ref=request.user.email,
        )
        log_audit_event(
            event_type=AuditEventType.PASSWORD_CHANGE_REQUESTED,
            actor=request.user,
            target_ref=request.user.email,
            outcome=AuditOutcome.SUCCESS,
            request=request,
            details=f"Submitted password change request: {req_obj.reason[:120]}",
        )
        return Response(PasswordChangeRequestSerializer(req_obj).data, status=status.HTTP_201_CREATED)


class PasswordChangeRequestReviewView(APIView):
    """POST /api/v1/auth/password-change-requests/{id}/review/ - Super Admin approves/rejects."""

    permission_classes = [IsSuperAdmin]

    def post(self, request, request_id):
        req_obj = get_object_or_404(PasswordChangeRequest.objects.select_related("user"), pk=request_id)
        if req_obj.status != PasswordChangeRequest.Status.PENDING:
            return Response(
                {"detail": "This password change request has already been reviewed."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        serializer = PasswordChangeRequestReviewSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        decision = serializer.validated_data["decision"]
        notes = serializer.validated_data.get("review_notes", "").strip()

        req_obj.status = decision
        req_obj.reviewed_by = request.user
        req_obj.review_notes = notes
        req_obj.reviewed_at = timezone.now()
        req_obj.save()

        reset_link = None
        if decision == "APPROVED":
            PasswordResetToken.objects.filter(user=req_obj.user, used_at__isnull=True).update(used_at=timezone.now())
            raw_token = secrets.token_urlsafe(32)
            PasswordResetToken.objects.create(
                user=req_obj.user,
                token_hash=PasswordResetToken.hash_token(raw_token),
                purpose=PasswordResetToken.Purpose.ADMIN_APPROVED,
                expires_at=timezone.now() + timedelta(hours=24),
            )
            uid = urlsafe_base64_encode(force_bytes(req_obj.user.pk))
            reset_link = f"{_frontend_base_url()}/reset-password?uid={uid}&token={raw_token}"
            send_institutional_email(
                subject="VeriTranscript - Password Change Request Approved",
                message=(
                    f"Hello {req_obj.user.full_name},\n\n"
                    f"Your password change request has been approved by the Super Administrator.\n"
                    f"Use this single-use link to set your new password:\n{reset_link}\n"
                ),
                recipient_list=req_obj.user.login_emails,
            )
            create_notification(
                recipient=req_obj.user,
                title="Password Change Request Approved",
                message="Your password change request was approved. Check your email for the reset link.",
                category=Notification.Category.SECURITY,
                tone=Notification.Tone.SUCCESS,
            )
        else:
            create_notification(
                recipient=req_obj.user,
                title="Password Change Request Rejected",
                message=f"Your password change request was declined. {notes}".strip(),
                category=Notification.Category.SECURITY,
                tone=Notification.Tone.WARNING,
            )

        log_audit_event(
            event_type=AuditEventType.PASSWORD_CHANGE_REVIEWED,
            actor=request.user,
            target_ref=req_obj.user.email,
            outcome=AuditOutcome.SUCCESS,
            request=request,
            details=f"Password change request {decision}. Notes: {notes}",
        )

        payload = PasswordChangeRequestSerializer(req_obj).data
        if reset_link:
            payload["reset_link"] = reset_link
        return Response(payload)


class UserListView(APIView):
    """GET / POST /api/v1/users/ - Searchable user directory & full account provisioning."""

    permission_classes = [IsSuperAdmin]

    def get(self, request):
        users = User.objects.select_related("staff_profile", "student_profile").all()
        search = (request.query_params.get("search") or "").strip()
        role = (request.query_params.get("role") or "").strip().upper()
        status_filter = (request.query_params.get("status") or "").strip().lower()

        if search:
            users = users.filter(
                Q(full_name__icontains=search)
                | Q(email__icontains=search)
                | Q(personal_email__icontains=search)
                | Q(school_email__icontains=search)
                | Q(department__icontains=search)
                | Q(staff_profile__staff_id__icontains=search)
                | Q(student_profile__matric_number__icontains=search)
            )
        if role and role != "ALL":
            users = users.filter(role=role)
        if status_filter == "active":
            users = users.filter(is_active=True)
        elif status_filter == "inactive":
            users = users.filter(is_active=False)

        return Response(UserSerializer(users, many=True).data)

    def post(self, request):
        from academics.models import StaffProfile, StudentProfile

        serializer = UserCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        personal_email = data["personal_email"]
        school_email = data.get("school_email") or None
        if school_email == personal_email:
            school_email = None

        # Institutional-domain policy applies to the school address only.
        # The required personal address may be Gmail, Yahoo, or another
        # personal provider.
        if school_email:
            ok_domain, domain_err = validate_institutional_email(school_email)
            if not ok_domain:
                return Response({"detail": domain_err}, status=status.HTTP_400_BAD_REQUEST)

        candidate_emails = {personal_email}
        if school_email:
            candidate_emails.add(school_email)
        collision_query = Q()
        for candidate in candidate_emails:
            collision_query |= (
                Q(email__iexact=candidate)
                | Q(personal_email__iexact=candidate)
                | Q(school_email__iexact=candidate)
            )
        if User.objects.filter(collision_query).exists():
            return Response(
                {
                    "detail": "An account with that personal or school email already exists."
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        role = data["role"]
        is_student = role in STUDENT_ROLES
        matric_number = (data.get("matric_number") or "").strip()
        staff_id = (data.get("staff_id") or "").strip()

        if is_student:
            if not matric_number:
                return Response(
                    {"detail": "Matriculation number is required for Student accounts."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            ok_mat, mat_err = validate_matric_number(matric_number)
            if not ok_mat:
                return Response({"detail": mat_err}, status=status.HTTP_400_BAD_REQUEST)
            norm_mat = "".join(matric_number.upper().split())
            if StudentProfile.objects.filter(Q(matric_number__iexact=matric_number) | Q(matric_normalized=norm_mat)).exists():
                return Response(
                    {"detail": f"Matriculation number '{matric_number}' is already registered."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
        elif staff_id:
            if StaffProfile.objects.filter(staff_id__iexact=staff_id).exists():
                return Response(
                    {"detail": f"Staff ID '{staff_id}' is already assigned to another user."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

        # The backend is authoritative for first-login passwords. Student
        # and ordinary staff passwords follow the requested simple formats
        # even if a client sends generate/supplied password fields. Super
        # Administrator accounts never receive a predictable password.
        supplied_password = data.get("password") or ""
        if is_student:
            temporary_password = "student"
        elif role != UserRole.SUPER_ADMIN:
            temporary_password = generate_staff_initial_password()
        elif data.get("generate_password") or not supplied_password.strip():
            temporary_password = generate_secure_password()
        else:
            temporary_password = supplied_password
            probe = User(
                email=personal_email,
                personal_email=personal_email,
                school_email=school_email,
                full_name=data["full_name"].strip(),
                role=role,
            )
            try:
                validate_password(temporary_password, user=probe)
            except DjangoValidationError as exc:
                return Response(
                    {"detail": " ".join(exc.messages)},
                    status=status.HTTP_400_BAD_REQUEST,
                )

        # A provisioned password was not chosen by the account holder, so
        # first login always forces a change. Staff and admin accounts also
        # have to enrol in MFA before full access.
        with transaction.atomic():
            user = User.objects.create_user(
                email=personal_email,
                personal_email=personal_email,
                school_email=school_email,
                password=temporary_password,
                full_name=data["full_name"].strip(),
                role=role,
                department=data.get("department", "").strip(),
                faculty=data.get("faculty", "").strip(),
                mfa_enabled=bool(data.get("mfa_enabled", False)),
                is_active=data.get("is_active", True),
                is_staff=(role == UserRole.SUPER_ADMIN),
                must_change_password=True,
            )

            if is_student:
                StudentProfile.objects.create(
                    user=user,
                    matric_number=matric_number,
                    faculty=data.get("faculty", "").strip() or "General",
                    department=data.get("department", "").strip() or "General",
                    programme=data.get("programme", "").strip() or "Undergraduate Programme",
                    current_level=data.get("current_level") or 100,
                    admission_year=data.get("admission_year") or timezone.now().year,
                )
            elif staff_id:
                StaffProfile.objects.create(
                    user=user,
                    staff_id=staff_id,
                    title=user.get_role_display(),
                )

            log_audit_event(
                event_type=AuditEventType.ACCOUNT_CREATED,
                actor=request.user,
                target_ref=user.email,
                outcome=AuditOutcome.SUCCESS,
                request=request,
                details=f"Provisioned account {user.email} with role {role}.",
            )
            create_notification(
                recipient=user,
                title="Welcome",
                message="Your account has been created. Please change your temporary password at first login.",
                category=Notification.Category.ACCOUNT,
                tone=Notification.Tone.INFO,
            )

        # Send after the account transaction commits. A mail failure is
        # reported to the administrator and never rolls the account back.
        login_id = matric_number if is_student else staff_id
        try:
            email_sent, email_warning, email_recipients = _send_welcome_email(
                user, temporary_password, login_id
            )
        except Exception:
            email_sent = False
            email_warning = (
                "Account created, but the welcome email could not be sent. "
                "Give the initial password to the user privately and check the SMTP settings."
            )
            email_recipients = user.login_emails

        res_data = UserSerializer(user).data
        res_data.update(_setup_flags(user))
        res_data.update(
            {
                "initial_password": temporary_password,
                "generated_password": temporary_password,
                "email_sent": email_sent,
                "welcome_email_sent": email_sent,
                "email_recipients": email_recipients,
                "email_warning": email_warning,
            }
        )
        return Response(res_data, status=status.HTTP_201_CREATED)


class UserDetailUpdateView(APIView):
    """GET / PATCH /api/v1/users/{id}/ - View profile + activity or update user details."""

    permission_classes = [IsSuperAdmin]

    def get(self, request, user_id):
        target_user = get_object_or_404(
            User.objects.select_related("staff_profile", "student_profile"), pk=user_id
        )
        activity = AuditEvent.objects.filter(Q(actor=target_user) | Q(target_ref__in=target_user.login_emails))[:25]
        pwd_requests = PasswordChangeRequest.objects.filter(user=target_user)[:10]
        from audit.serializers import AuditEventSerializer

        return Response(
            {
                "user": UserSerializer(target_user).data,
                "activity": AuditEventSerializer(activity, many=True).data,
                "password_requests": PasswordChangeRequestSerializer(pwd_requests, many=True).data,
            }
        )

    @transaction.atomic
    def patch(self, request, user_id):
        from academics.models import StaffProfile, StudentProfile

        target_user = get_object_or_404(
            User.objects.select_related("staff_profile", "student_profile"), pk=user_id
        )
        old_role = target_user.role
        old_active = target_user.is_active
        old_mfa_enabled = target_user.mfa_enabled

        serializer = UserProfileUpdateSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        if target_user.pk == request.user.pk and data.get("is_active") is False:
            return Response(
                {"detail": "You cannot suspend your own Super Administrator account."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if {"email", "personal_email", "school_email"} & set(data):
            # ``email`` remains a legacy alias for the personal address.
            # Keeping the primary field in step with personal_email preserves
            # existing login and token behaviour.
            personal_email = (
                data.get("personal_email")
                or data.get("email")
                or target_user.personal_email
                or target_user.email
            ).strip().lower()
            if "school_email" in data:
                school_email = (data.get("school_email") or "").strip().lower() or None
            else:
                school_email = target_user.school_email
            if school_email == personal_email:
                school_email = None
            if school_email:
                ok_domain, domain_err = validate_institutional_email(school_email)
                if not ok_domain:
                    return Response(
                        {"detail": domain_err}, status=status.HTTP_400_BAD_REQUEST
                    )
            candidate_emails = {personal_email}
            if school_email:
                candidate_emails.add(school_email)
            collision_query = Q()
            for candidate in candidate_emails:
                collision_query |= (
                    Q(email__iexact=candidate)
                    | Q(personal_email__iexact=candidate)
                    | Q(school_email__iexact=candidate)
                )
            if User.objects.filter(collision_query).exclude(pk=target_user.pk).exists():
                return Response(
                    {"detail": "That email address is already used by another account."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            target_user.email = personal_email
            target_user.personal_email = personal_email
            target_user.school_email = school_email

        for field in ("full_name", "role", "department", "faculty", "is_active", "mfa_enabled", "email_verified", "must_change_password"):
            if field in data:
                setattr(target_user, field, data[field])

        if data.get("is_active") is True:
            target_user.failed_login_attempts = 0
            target_user.locked_until = None
            target_user.suspension_reason = ""
            target_user.suspended_at = None
            target_user.suspended_by = None

        target_user.is_staff = target_user.role == UserRole.SUPER_ADMIN
        target_user.is_superuser = target_user.role == UserRole.SUPER_ADMIN
        if "mfa_enabled" in data and data["mfa_enabled"] is False and old_mfa_enabled:
            # Switching MFA off clears enrolment; staff will be forced to
            # enrol again on next login by the setup gate.
            target_user.mfa_enrolled_at = None
            target_user.mfa_recovery_codes = []
        target_user.save()

        if (
            old_role != target_user.role
            or (old_active and not target_user.is_active)
            or ("mfa_enabled" in data and data["mfa_enabled"] != old_mfa_enabled)
        ):
            revoke_all_refresh_tokens(target_user)
            invalidate_mfa_sessions(target_user)

        # Sync StudentProfile or StaffProfile fields
        stu = getattr(target_user, "student_profile", None)
        if stu:
            if "matric_number" in data and data["matric_number"].strip():
                mat = data["matric_number"].strip()
                norm = "".join(mat.upper().split())
                if StudentProfile.objects.exclude(pk=stu.pk).filter(Q(matric_number__iexact=mat) | Q(matric_normalized=norm)).exists():
                    return Response({"detail": "Matriculation number already exists."}, status=status.HTTP_400_BAD_REQUEST)
                stu.matric_number = mat
            if "department" in data:
                stu.department = data["department"].strip()
            if "faculty" in data:
                stu.faculty = data["faculty"].strip()
            if "programme" in data:
                stu.programme = data["programme"].strip()
            if "current_level" in data:
                stu.current_level = data["current_level"]
            stu.save()

        if "staff_id" in data and target_user.role not in STUDENT_ROLES:
            sid = data["staff_id"].strip()
            if sid:
                if StaffProfile.objects.exclude(user=target_user).filter(staff_id__iexact=sid).exists():
                    return Response({"detail": "Staff ID already assigned."}, status=status.HTTP_400_BAD_REQUEST)
                StaffProfile.objects.update_or_create(
                    user=target_user,
                    defaults={"staff_id": sid, "title": target_user.get_role_display()},
                )

        ev_type = (
            AuditEventType.ACCOUNT_DEACTIVATED
            if old_active and not target_user.is_active
            else AuditEventType.USER_ROLE_UPDATED
            if old_role != target_user.role
            else AuditEventType.ACCOUNT_UPDATED
        )
        log_audit_event(
            event_type=ev_type,
            actor=request.user,
            target_ref=target_user.email,
            outcome=AuditOutcome.SUCCESS,
            request=request,
            details=(
                f"Updated user profile {target_user.email}: "
                f"role {old_role} -> {target_user.role}, is_active {old_active} -> {target_user.is_active}."
            ),
        )

        return Response(UserSerializer(target_user).data)


class UserResetPasswordAdminView(APIView):
    """POST /api/v1/users/{id}/reset-password/ - Super Admin securely resets user password."""

    permission_classes = [IsSuperAdmin]

    def post(self, request, user_id):
        target_user = get_object_or_404(User, pk=user_id)
        custom_pw = request.data.get("password") or ""
        if custom_pw.strip():
            try:
                validate_password(custom_pw, user=target_user)
            except DjangoValidationError as exc:
                return Response(
                    {"detail": " ".join(exc.messages)},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            new_pw = custom_pw
        else:
            custom_pw = ""
            new_pw = generate_secure_password()

        target_user.set_password(new_pw)
        # A reset password is temporary by definition.
        target_user.must_change_password = True
        target_user.failed_login_attempts = 0
        target_user.locked_until = None
        target_user.save(update_fields=["password", "must_change_password", "failed_login_attempts", "locked_until"])
        revoke_all_refresh_tokens(target_user)
        invalidate_mfa_sessions(target_user)

        log_audit_event(
            event_type=AuditEventType.PASSWORD_CHANGED,
            actor=request.user,
            target_ref=target_user.email,
            outcome=AuditOutcome.SUCCESS,
            request=request,
            details=f"Super Administrator reset password for {target_user.email}.",
        )
        return Response(
            {
                "user_id": str(target_user.id),
                "temporary_password": new_pw if not custom_pw else None,
                "must_change_password": True,
                "detail": f"Password reset for {target_user.full_name}.",
            }
        )


class UserSuspendView(APIView):
    """POST /api/v1/users/{id}/suspend/ - Super Admin manually suspends an account with reason."""

    permission_classes = [IsSuperAdmin]

    def post(self, request, user_id):
        target_user = get_object_or_404(User, pk=user_id)
        if target_user.pk == request.user.pk:
            return Response(
                {"detail": "You cannot suspend your own Super Administrator account."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        reason = (request.data.get("reason") or "").strip()
        if not reason:
            return Response(
                {"detail": "A suspension reason is required."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        now = timezone.now()
        target_user.is_active = False
        target_user.suspension_reason = reason
        target_user.suspended_at = now
        target_user.suspended_by = request.user
        target_user.save(update_fields=["is_active", "suspension_reason", "suspended_at", "suspended_by"])
        revoke_all_refresh_tokens(target_user)
        invalidate_mfa_sessions(target_user)

        log_audit_event(
            event_type=AuditEventType.ACCOUNT_SUSPENDED,
            actor=request.user,
            target_ref=target_user.email,
            outcome=AuditOutcome.WARNING,
            request=request,
            details=f"Account manually suspended by {request.user.full_name}. Reason: {reason}",
        )
        return Response(UserSerializer(target_user).data)


class UserReactivateView(APIView):
    """POST /api/v1/users/{id}/reactivate/ - Lift administrative suspension and/or login lockout."""

    permission_classes = [IsSuperAdmin]

    def post(self, request, user_id):
        target_user = get_object_or_404(User, pk=user_id)
        was_suspended = not target_user.is_active
        was_locked = bool(target_user.locked_until and timezone.now() < target_user.locked_until)

        target_user.is_active = True
        target_user.failed_login_attempts = 0
        target_user.locked_until = None
        target_user.suspension_reason = ""
        target_user.suspended_at = None
        target_user.suspended_by = None
        target_user.save(
            update_fields=[
                "is_active",
                "failed_login_attempts",
                "locked_until",
                "suspension_reason",
                "suspended_at",
                "suspended_by",
            ]
        )

        ev_type = AuditEventType.ACCOUNT_REACTIVATED if was_suspended else AuditEventType.ACCOUNT_UNLOCKED
        action_desc = "Lifted administrative suspension" if was_suspended else "Cleared temporary login lockout"
        if was_suspended and was_locked:
            action_desc = "Lifted administrative suspension and cleared temporary login lockout"

        log_audit_event(
            event_type=ev_type,
            actor=request.user,
            target_ref=target_user.email,
            outcome=AuditOutcome.SUCCESS,
            request=request,
            details=f"{action_desc} for {target_user.email} by {request.user.full_name}.",
        )
        return Response(UserSerializer(target_user).data)


class UserResetMfaView(APIView):
    """POST /api/v1/users/{id}/reset-mfa/ - Rotate TOTP MFA secret & return authenticator setup URI."""

    permission_classes = [IsSuperAdmin]

    def post(self, request, user_id):
        target_user = get_object_or_404(User, pk=user_id)
        new_secret = pyotp.random_base32()
        target_user.set_mfa_secret(new_secret)
        target_user.mfa_enabled = True
        # The admin hands this secret to the user out of band, so the
        # account counts as enrolled and login will challenge with it.
        target_user.mfa_enrolled_at = timezone.now()
        recovery_codes = target_user.generate_recovery_codes(8)
        target_user.save(
            update_fields=[
                "mfa_secret_encrypted",
                "mfa_secret",
                "mfa_enabled",
                "mfa_enrolled_at",
                "mfa_recovery_codes",
            ]
        )
        MFASession.objects.filter(user=target_user).delete()
        revoke_all_refresh_tokens(target_user)

        otpauth_uri = pyotp.TOTP(new_secret).provisioning_uri(
            name=target_user.email,
            issuer_name=settings.INSTITUTION_NAME,
        )

        log_audit_event(
            event_type=AuditEventType.MFA_CONFIGURED,
            actor=request.user,
            target_ref=target_user.email,
            outcome=AuditOutcome.SUCCESS,
            request=request,
            details=f"Super Admin rotated TOTP MFA authenticator secret for {target_user.email}.",
        )

        return Response(
            {
                "user_id": str(target_user.id),
                "email": target_user.email,
                "full_name": target_user.full_name,
                "mfa_enabled": True,
                "mfa_secret": new_secret,
                "otpauth_uri": otpauth_uri,
                "recovery_codes": recovery_codes,
            },
            status=status.HTTP_200_OK,
        )


class InstitutionalSettingsView(APIView):
    """GET / PATCH /api/v1/admin/settings/ - Manage email domain, matric & security policies."""

    permission_classes = [IsSuperAdmin]

    def get(self, request):
        return Response(InstitutionalSettingsSerializer(InstitutionalSettings.get_solo()).data)

    def patch(self, request):
        obj = InstitutionalSettings.get_solo()
        serializer = InstitutionalSettingsSerializer(obj, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()

        log_audit_event(
            event_type=AuditEventType.SECURITY_CONFIG_UPDATED,
            actor=request.user,
            target_ref="INSTITUTIONAL_SETTINGS",
            outcome=AuditOutcome.SUCCESS,
            request=request,
            details="Updated institutional security, email domain, or matriculation policy.",
        )
        return Response(serializer.data)


class NotificationListView(APIView):
    """GET /api/v1/notifications/ - Return user's notifications and unread count."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        qs = Notification.objects.filter(recipient=request.user)[:50]
        unread = Notification.objects.filter(recipient=request.user, is_read=False).count()
        return Response(
            {
                "unread_count": unread,
                "items": NotificationSerializer(qs, many=True).data,
            }
        )


class NotificationMarkReadView(APIView):
    """POST /api/v1/notifications/{id}/read/ - Mark one notification as read."""

    permission_classes = [IsAuthenticated]

    def post(self, request, notification_id):
        notif = get_object_or_404(Notification, pk=notification_id, recipient=request.user)
        if not notif.is_read:
            notif.is_read = True
            notif.read_at = timezone.now()
            notif.save(update_fields=["is_read", "read_at"])
        return Response(NotificationSerializer(notif).data)


class NotificationMarkAllReadView(APIView):
    """POST /api/v1/notifications/read-all/ - Mark all notifications as read."""

    permission_classes = [IsAuthenticated]

    def post(self, request):
        Notification.objects.filter(recipient=request.user, is_read=False).update(
            is_read=True, read_at=timezone.now()
        )
        return Response({"unread_count": 0})


class SupportTicketListCreateView(APIView):
    """GET / POST /api/v1/support/tickets/ - Real database-backed support tickets."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        qs = SupportTicket.objects.select_related("user", "assigned_to").prefetch_related("messages__sender")
        if request.user.role not in {UserRole.SUPER_ADMIN, UserRole.REGISTRY_OFFICER}:
            qs = qs.filter(user=request.user)
        return Response(SupportTicketSerializer(qs, many=True).data)

    def post(self, request):
        category = (request.data.get("category") or SupportTicket.Category.OTHER).strip().upper()
        subject = (request.data.get("subject") or "").strip()
        description = (request.data.get("description") or "").strip()
        if not subject or not description:
            return Response(
                {"detail": "Subject and description are required."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        ticket = SupportTicket.objects.create(
            ticket_ref=SupportTicket.generate_ticket_ref(),
            user=request.user,
            category=category if category in SupportTicket.Category.values else SupportTicket.Category.OTHER,
            subject=subject,
            description=description,
        )
        notify_roles(
            {UserRole.SUPER_ADMIN, UserRole.REGISTRY_OFFICER},
            title=f"New Support Ticket {ticket.ticket_ref}",
            message=f"{request.user.full_name}: {ticket.subject}",
            category=Notification.Category.SUPPORT,
            tone=Notification.Tone.INFO,
            target_query_by_role={"DEFAULT": f"?tab=help&ticket={ticket.ticket_ref}"},
            target_ref=ticket.ticket_ref,
        )
        log_audit_event(
            event_type=AuditEventType.SUPPORT_TICKET_UPDATED,
            actor=request.user,
            target_ref=ticket.ticket_ref,
            outcome=AuditOutcome.SUCCESS,
            request=request,
            details=f"Created support ticket: {ticket.subject}",
        )
        return Response(SupportTicketSerializer(ticket).data, status=status.HTTP_201_CREATED)


class SupportTicketDetailView(APIView):
    """GET / PATCH /api/v1/support/tickets/{id}/ - View or update ticket status."""

    permission_classes = [IsAuthenticated]

    def get(self, request, ticket_id):
        ticket = get_object_or_404(
            SupportTicket.objects.select_related("user", "assigned_to").prefetch_related("messages__sender"),
            pk=ticket_id,
        )
        if ticket.user_id != request.user.id and request.user.role not in {
            UserRole.SUPER_ADMIN,
            UserRole.REGISTRY_OFFICER,
        }:
            return Response({"detail": "Forbidden."}, status=status.HTTP_403_FORBIDDEN)
        mark_notifications_read_for_ref(request.user, Notification.Category.SUPPORT, ticket.ticket_ref)
        return Response(SupportTicketSerializer(ticket).data)

    def patch(self, request, ticket_id):
        if request.user.role not in {UserRole.SUPER_ADMIN, UserRole.REGISTRY_OFFICER}:
            return Response({"detail": "Only support administrators can update ticket status."}, status=status.HTTP_403_FORBIDDEN)
        ticket = get_object_or_404(SupportTicket, pk=ticket_id)
        new_status = (request.data.get("status") or "").strip().upper()
        if new_status not in SupportTicket.Status.values:
            return Response({"detail": "Invalid ticket status."}, status=status.HTTP_400_BAD_REQUEST)
        ticket.status = new_status
        ticket.assigned_to = request.user
        if new_status in {SupportTicket.Status.RESOLVED, SupportTicket.Status.CLOSED}:
            ticket.resolved_at = timezone.now()
        ticket.save()

        mark_notifications_read_for_ref(request.user, Notification.Category.SUPPORT, ticket.ticket_ref)
        create_notification(
            recipient=ticket.user,
            title=f"Support Ticket {ticket.ticket_ref} Updated",
            message=f"Ticket status changed to {ticket.get_status_display()}.",
            category=Notification.Category.SUPPORT,
            tone=Notification.Tone.SUCCESS if new_status == SupportTicket.Status.RESOLVED else Notification.Tone.INFO,
            target_url=f"{get_role_portal_path(ticket.user.role)}?tab=help&ticket={ticket.ticket_ref}",
            target_ref=ticket.ticket_ref,
        )
        log_audit_event(
            event_type=AuditEventType.SUPPORT_TICKET_UPDATED,
            actor=request.user,
            target_ref=ticket.ticket_ref,
            outcome=AuditOutcome.SUCCESS,
            request=request,
            details=f"Updated support ticket status to {new_status}.",
        )
        return Response(SupportTicketSerializer(ticket).data)


class SupportTicketReplyView(APIView):
    """POST /api/v1/support/tickets/{id}/reply/ - Add message to support ticket."""

    permission_classes = [IsAuthenticated]

    def post(self, request, ticket_id):
        ticket = get_object_or_404(SupportTicket, pk=ticket_id)
        is_staff = request.user.role in {UserRole.SUPER_ADMIN, UserRole.REGISTRY_OFFICER}
        if ticket.user_id != request.user.id and not is_staff:
            return Response({"detail": "Forbidden."}, status=status.HTTP_403_FORBIDDEN)

        message_text = (request.data.get("message") or "").strip()
        if not message_text:
            return Response({"detail": "Reply message is required."}, status=status.HTTP_400_BAD_REQUEST)

        SupportMessage.objects.create(
            ticket=ticket,
            sender=request.user,
            message=message_text,
            is_staff_reply=is_staff,
        )
        if is_staff:
            mark_notifications_read_for_ref(request.user, Notification.Category.SUPPORT, ticket.ticket_ref)
            if ticket.status == SupportTicket.Status.OPEN:
                ticket.status = SupportTicket.Status.IN_PROGRESS
                ticket.assigned_to = request.user
                ticket.save(update_fields=["status", "assigned_to", "updated_at"])

            if ticket.user_id != request.user.id:
                create_notification(
                    recipient=ticket.user,
                    title=f"New Reply on Ticket {ticket.ticket_ref}",
                    message=message_text[:160],
                    category=Notification.Category.SUPPORT,
                    tone=Notification.Tone.INFO,
                    target_url=f"{get_role_portal_path(ticket.user.role)}?tab=help&ticket={ticket.ticket_ref}",
                    target_ref=ticket.ticket_ref,
                )
        else:
            notify_roles(
                {UserRole.SUPER_ADMIN, UserRole.REGISTRY_OFFICER},
                title=f"Student Reply on Ticket {ticket.ticket_ref}",
                message=f"{request.user.full_name}: {message_text[:140]}",
                category=Notification.Category.SUPPORT,
                tone=Notification.Tone.INFO,
                target_query_by_role={"DEFAULT": f"?tab=help&ticket={ticket.ticket_ref}"},
                target_ref=ticket.ticket_ref,
            )

        return Response(SupportTicketSerializer(ticket).data, status=status.HTTP_201_CREATED)
