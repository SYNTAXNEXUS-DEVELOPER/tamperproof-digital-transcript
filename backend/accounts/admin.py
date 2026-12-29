from django.contrib import admin
from django.contrib.auth.admin import UserAdmin as BaseUserAdmin

from accounts.models import MFASession, User


@admin.register(User)
class UserAdmin(BaseUserAdmin):
    list_display = ("email", "personal_email", "school_email", "full_name", "role", "department", "mfa_enabled", "is_active", "last_login")
    list_filter = ("role", "mfa_enabled", "is_active", "is_staff")
    search_fields = ("email", "personal_email", "school_email", "full_name", "department", "faculty")
    ordering = ("email",)

    fieldsets = (
        (None, {"fields": ("email", "personal_email", "school_email", "password")}),
        ("Personal & Academic Info", {"fields": ("full_name", "role", "faculty", "department")}),
        ("Security & MFA", {"fields": ("mfa_enabled", "mfa_enrolled_at", "must_change_password")}),
        ("Permissions", {"fields": ("is_active", "is_staff", "is_superuser", "groups", "user_permissions")}),
        ("Dates", {"fields": ("last_login",)}),
    )
    add_fieldsets = (
        (
            None,
            {
                "classes": ("wide",),
                "fields": ("email", "personal_email", "school_email", "full_name", "role", "password1", "password2", "mfa_enabled"),
            },
        ),
    )


@admin.register(MFASession)
class MFASessionAdmin(admin.ModelAdmin):
    list_display = ("id", "user", "expires_at", "used_at", "created_at")
    readonly_fields = ("id", "user", "expires_at", "used_at", "created_at")
