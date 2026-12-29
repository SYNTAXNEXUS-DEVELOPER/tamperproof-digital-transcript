"""JWT authentication that enforces first-login account setup server side.

A user who must change a provisioned or reset password, or a staff/admin
user who has not confirmed MFA enrolment, receives tokens at login so the
frontend can walk them through setup, but those tokens only work on the
setup endpoints below. Every other API endpoint returns 403 with a stable
code the frontend can route on. Enforcing here, rather than in each view's
permission classes, covers academics, transcripts and audit views too
without editing those apps.
"""

from rest_framework.exceptions import PermissionDenied
from rest_framework_simplejwt.authentication import JWTAuthentication

# Exact paths a restricted token may still use. Keep this list narrow.
SETUP_ALLOWED_PATHS = {
    "/api/v1/auth/change-password/",
    "/api/v1/auth/mfa/setup/",
    "/api/v1/auth/mfa/confirm/",
    "/api/v1/auth/mfa/status/",
    "/api/v1/auth/me/",
    "/api/v1/auth/logout/",
}


class AccountSetupJWTAuthentication(JWTAuthentication):
    def authenticate(self, request):
        result = super().authenticate(request)
        if result is None:
            return None
        user, token = result
        if user is not None and getattr(user, "account_setup_required", False):
            if request.path not in SETUP_ALLOWED_PATHS:
                if user.must_change_password:
                    code = "password_change_required"
                    detail = "You must change your password before continuing."
                else:
                    code = "mfa_enrolment_required"
                    detail = "You must set up two-factor authentication before continuing."
                raise PermissionDenied(detail=detail, code=code)
        return result
