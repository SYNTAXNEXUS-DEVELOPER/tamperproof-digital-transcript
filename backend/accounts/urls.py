from django.urls import path

from accounts.views import (
    ChangePasswordView,
    CurrentUserView,
    CustomTokenRefreshView,
    EmailVerificationConfirmView,
    EmailVerificationSendView,
    InstitutionalSettingsView,
    LoginView,
    LogoutView,
    MFAConfirmSetupView,
    MFADisableView,
    MFASetupView,
    MFAStatusView,
    MFAVerifyView,
    NotificationListView,
    NotificationMarkAllReadView,
    NotificationMarkReadView,
    PasswordChangeRequestListCreateView,
    PasswordChangeRequestReviewView,
    PasswordResetConfirmView,
    PasswordResetRequestView,
    SupportTicketDetailView,
    SupportTicketListCreateView,
    SupportTicketReplyView,
    UserDetailUpdateView,
    UserListView,
    UserReactivateView,
    UserResetMfaView,
    UserResetPasswordAdminView,
    UserSuspendView,
)

auth_urlpatterns = [
    path("login/", LoginView.as_view(), name="auth-login"),
    path("logout/", LogoutView.as_view(), name="auth-logout"),
    path("mfa/verify/", MFAVerifyView.as_view(), name="auth-mfa-verify"),
    path("mfa/status/", MFAStatusView.as_view(), name="auth-mfa-status"),
    path("mfa/setup/", MFASetupView.as_view(), name="auth-mfa-setup"),
    path("mfa/confirm/", MFAConfirmSetupView.as_view(), name="auth-mfa-confirm"),
    path("mfa/disable/", MFADisableView.as_view(), name="auth-mfa-disable"),
    path("refresh/", CustomTokenRefreshView.as_view(), name="auth-refresh"),
    path("me/", CurrentUserView.as_view(), name="auth-me"),
    path("change-password/", ChangePasswordView.as_view(), name="auth-change-password"),
    path("email/send-verification/", EmailVerificationSendView.as_view(), name="auth-email-send"),
    path("email/verify/", EmailVerificationConfirmView.as_view(), name="auth-email-verify"),
    path("password-reset/", PasswordResetRequestView.as_view(), name="auth-password-reset"),
    path("password-reset/confirm/", PasswordResetConfirmView.as_view(), name="auth-password-reset-confirm"),
    path("password-change-requests/", PasswordChangeRequestListCreateView.as_view(), name="auth-pwd-change-req"),
    path(
        "password-change-requests/<uuid:request_id>/review/",
        PasswordChangeRequestReviewView.as_view(),
        name="auth-pwd-change-review",
    ),
]

users_urlpatterns = [
    path("", UserListView.as_view(), name="user-list"),
    path("<uuid:user_id>/", UserDetailUpdateView.as_view(), name="user-detail-update"),
    path("<uuid:user_id>/reset-mfa/", UserResetMfaView.as_view(), name="user-reset-mfa"),
    path("<uuid:user_id>/reset-password/", UserResetPasswordAdminView.as_view(), name="user-reset-password"),
    path("<uuid:user_id>/suspend/", UserSuspendView.as_view(), name="user-suspend"),
    path("<uuid:user_id>/reactivate/", UserReactivateView.as_view(), name="user-reactivate"),
]

notifications_urlpatterns = [
    path("", NotificationListView.as_view(), name="notification-list"),
    path("read-all/", NotificationMarkAllReadView.as_view(), name="notification-read-all"),
    path("<uuid:notification_id>/read/", NotificationMarkReadView.as_view(), name="notification-read"),
]

support_urlpatterns = [
    path("tickets/", SupportTicketListCreateView.as_view(), name="support-ticket-list"),
    path("tickets/<uuid:ticket_id>/", SupportTicketDetailView.as_view(), name="support-ticket-detail"),
    path("tickets/<uuid:ticket_id>/reply/", SupportTicketReplyView.as_view(), name="support-ticket-reply"),
]

settings_urlpatterns = [
    path("settings/", InstitutionalSettingsView.as_view(), name="admin-institutional-settings"),
]
