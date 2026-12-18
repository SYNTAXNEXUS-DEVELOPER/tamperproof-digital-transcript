"""Custom User model with institutional RBAC roles and TOTP MFA support."""

import uuid

from django.contrib.auth.models import AbstractBaseUser, BaseUserManager, PermissionsMixin
from django.db import models
from django.utils import timezone
import pyotp


class UserRole(models.TextChoices):
    SUPER_ADMIN = "SUPER_ADMIN", "Super Administrator"
    REGISTRY_OFFICER = "REGISTRY_OFFICER", "Registry Officer"
    EXAM_OFFICER = "EXAM_OFFICER", "Examination Officer"
    HOD = "HOD", "Head of Department"
    STUDENT = "STUDENT", "Student"
    AUDITOR = "AUDITOR", "Auditor"


class UserManager(BaseUserManager):
    def create_user(self, email: str, password: str | None = None, **extra_fields):
        if not email:
            raise ValueError("Users must have an email address.")
        email = self.normalize_email(email).lower()
        extra_fields.setdefault("mfa_secret", pyotp.random_base32())
        user = self.model(email=email, **extra_fields)
        if password:
            user.set_password(password)
        else:
            user.set_unusable_password()
        user.save(using=self._db)
        return user

    def create_superuser(self, email: str, password: str, **extra_fields):
        extra_fields.setdefault("role", UserRole.SUPER_ADMIN)
        extra_fields.setdefault("is_staff", True)
        extra_fields.setdefault("is_superuser", True)
        extra_fields.setdefault("is_active", True)
        extra_fields.setdefault("mfa_enabled", True)
        extra_fields.setdefault("full_name", "System Administrator")

        if extra_fields.get("is_staff") is not True:
            raise ValueError("Superuser must have is_staff=True.")
        if extra_fields.get("is_superuser") is not True:
            raise ValueError("Superuser must have is_superuser=True.")

        return self.create_user(email=email, password=password, **extra_fields)


class User(AbstractBaseUser, PermissionsMixin):
    """Institutional user account aligned with Team 1's User contract."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    email = models.EmailField(unique=True, db_index=True)
    full_name = models.CharField(max_length=255)
    role = models.CharField(
        max_length=32,
        choices=UserRole.choices,
        default=UserRole.STUDENT,
        db_index=True,
    )
    department = models.CharField(max_length=150, blank=True, default="")
    faculty = models.CharField(max_length=150, blank=True, default="")
    mfa_enabled = models.BooleanField(default=False)
    mfa_secret = models.CharField(max_length=64, blank=True, default="")
    is_active = models.BooleanField(default=True)
    is_staff = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    objects = UserManager()

    USERNAME_FIELD = "email"
    REQUIRED_FIELDS = ["full_name"]

    class Meta:
        ordering = ["full_name", "email"]

    def __str__(self) -> str:
        return f"{self.full_name} <{self.email}> ({self.role})"

    def save(self, *args, **kwargs):
        self.email = self.email.lower().strip()
        if not self.mfa_secret:
            self.mfa_secret = pyotp.random_base32()
        super().save(*args, **kwargs)

    def verify_totp(self, code: str) -> bool:
        """Validate a 6-digit TOTP authentication code."""
        cleaned = (code or "").strip()
        if len(cleaned) != 6 or not cleaned.isdigit():
            return False
        if not self.mfa_secret:
            return False
        return pyotp.TOTP(self.mfa_secret).verify(cleaned, valid_window=1)


class MFASession(models.Model):
    """Short-lived token issued after primary credential verification for MFA accounts."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="mfa_sessions")
    expires_at = models.DateTimeField()
    used_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    @property
    def is_valid(self) -> bool:
        return self.used_at is None and timezone.now() < self.expires_at
