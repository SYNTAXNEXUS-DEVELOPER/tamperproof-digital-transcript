"""Shared services for notifications, email delivery, and institutional validation."""

import re
import secrets
import string
from typing import Iterable, Optional

from django.conf import settings
from django.core.mail import send_mail

from accounts.models import InstitutionalSettings, Notification, User


PERSONAL_EMAIL_DOMAINS = {
    "gmail.com",
    "yahoo.com",
    "yahoo.co.uk",
    "hotmail.com",
    "outlook.com",
    "live.com",
    "aol.com",
    "icloud.com",
    "protonmail.com",
    "mail.com",
}


def generate_secure_password(length: int = 10) -> str:
    """Generate a readable, unique temporary password (e.g. VT-4829-Km) easy to communicate."""
    upper = "ABCDEFGHJKLMNPQRSTUVWXYZ"
    lower = "abcdefghijkmnopqrstuvwxyz"
    digits = "23456789"
    num_part = "".join(secrets.choice(digits) for _ in range(4))
    alpha_part = f"{secrets.choice(upper)}{secrets.choice(lower)}{secrets.choice(upper)}"
    if length > 10:
        extra = "".join(secrets.choice(upper + lower + digits) for _ in range(length - 10))
        return f"VT-{num_part}-{alpha_part}{extra}"
    return f"VT-{num_part}-{alpha_part}"


def get_role_portal_path(role: str) -> str:
    """Return the frontend dashboard path for a given institutional role."""
    mapping = {
        "SUPER_ADMIN": "/admin",
        "REGISTRY_OFFICER": "/registry",
        "REGISTRAR": "/registry",
        "HOD": "/hod",
        "APPROVER": "/hod",
        "EXAM_OFFICER": "/exam",
        "AUDITOR": "/auditor",
        "STUDENT": "/student",
        "GRADUATE": "/student",
    }
    return mapping.get((role or "").upper(), "/student")


def is_personal_email(email: str) -> bool:
    domain = (email or "").split("@")[-1].strip().lower()
    return domain in PERSONAL_EMAIL_DOMAINS


def validate_institutional_email(email: str) -> tuple[bool, Optional[str]]:
    """Check email against institutional domain policy."""
    cleaned = (email or "").strip().lower()
    if "@" not in cleaned:
        return False, "Enter a valid institutional email address."
    domain = cleaned.split("@")[-1]
    policy = InstitutionalSettings.get_solo()

    if policy.enforce_email_domain:
        allowed = [d.strip().lower().lstrip("@") for d in (policy.allowed_email_domains or []) if d.strip()]
        if allowed and not any(domain == d or domain.endswith("." + d) for d in allowed):
            return (
                False,
                f"Email domain '{domain}' is not permitted. Allowed institutional domains: {', '.join(allowed)}.",
            )
        if domain in PERSONAL_EMAIL_DOMAINS:
            return False, "Personal email addresses (e.g. Gmail, Yahoo) are not permitted for institutional accounts."

    return True, None


def validate_matric_number(matric_number: str) -> tuple[bool, Optional[str]]:
    """Validate matriculation number using configurable institutional rules."""
    cleaned = (matric_number or "").strip()
    if not cleaned:
        return False, "Matriculation number is required."
    if len(cleaned) < 4 or len(cleaned) > 64:
        return False, "Matriculation number must be between 4 and 64 characters."
    policy = InstitutionalSettings.get_solo()
    pattern = (policy.matric_number_pattern or "").strip()
    if pattern:
        try:
            if not re.match(pattern, cleaned):
                return (
                    False,
                    "Matriculation number must be alphanumeric (letters, numbers, '/', '-', '_' allowed).",
                )
        except re.error:
            pass
    return True, None


def send_institutional_email(subject: str, message: str, recipient_list: list[str]) -> tuple[bool, Optional[str]]:
    """Send email via configured backend; never silently hide real SMTP failures."""
    try:
        send_mail(
            subject=subject,
            message=message,
            from_email=settings.DEFAULT_FROM_EMAIL,
            recipient_list=recipient_list,
            fail_silently=False,
        )
        return True, None
    except Exception as exc:
        return False, str(exc)


def create_notification(
    *,
    recipient: User,
    title: str,
    message: str,
    category: str = Notification.Category.TRANSCRIPT,
    tone: str = Notification.Tone.INFO,
    target_url: str = "",
    target_ref: str = "",
) -> Notification:
    return Notification.objects.create(
        recipient=recipient,
        title=title[:200],
        message=message,
        category=category,
        tone=tone,
        target_url=target_url,
        target_ref=target_ref,
    )


def notify_roles(
    roles: Iterable[str],
    *,
    title: str,
    message: str,
    category: str = Notification.Category.TRANSCRIPT,
    tone: str = Notification.Tone.INFO,
    target_url: str = "",
    target_query_by_role: Optional[dict[str, str]] = None,
    target_ref: str = "",
    department: str = "",
) -> list[Notification]:
    qs = User.objects.filter(role__in=list(roles), is_active=True)
    if department:
        qs = qs.filter(department__iexact=department)
    created = []
    for u in qs:
        resolved_url = target_url
        if target_query_by_role:
            query = target_query_by_role.get(u.role, target_query_by_role.get("DEFAULT", ""))
            resolved_url = f"{get_role_portal_path(u.role)}{query}"
        created.append(
            create_notification(
                recipient=u,
                title=title,
                message=message,
                category=category,
                tone=tone,
                target_url=resolved_url,
                target_ref=target_ref,
            )
        )
    return created


def mark_notifications_read_for_ref(user: User, category: str, target_ref: str) -> int:
    """Mark unread notifications matching category + target_ref as read for a user."""
    if not target_ref or not user or not user.is_authenticated:
        return 0
    from django.utils import timezone

    return Notification.objects.filter(
        recipient=user,
        category=category,
        target_ref=target_ref,
        is_read=False,
    ).update(is_read=True, read_at=timezone.now())
