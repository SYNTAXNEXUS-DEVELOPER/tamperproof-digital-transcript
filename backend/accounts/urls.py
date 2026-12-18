from django.urls import path

from accounts.views import (
    CurrentUserView,
    CustomTokenRefreshView,
    LoginView,
    MFAVerifyView,
    PasswordResetConfirmView,
    PasswordResetRequestView,
    UserDetailUpdateView,
    UserListView,
)

auth_urlpatterns = [
    path("login/", LoginView.as_view(), name="auth-login"),
    path("mfa/verify/", MFAVerifyView.as_view(), name="auth-mfa-verify"),
    path("refresh/", CustomTokenRefreshView.as_view(), name="auth-refresh"),
    path("me/", CurrentUserView.as_view(), name="auth-me"),
    path("password-reset/", PasswordResetRequestView.as_view(), name="auth-password-reset"),
    path(
        "password-reset/confirm/",
        PasswordResetConfirmView.as_view(),
        name="auth-password-reset-confirm",
    ),
]

users_urlpatterns = [
    path("", UserListView.as_view(), name="user-list"),
    path("<uuid:user_id>/", UserDetailUpdateView.as_view(), name="user-detail-update"),
]
