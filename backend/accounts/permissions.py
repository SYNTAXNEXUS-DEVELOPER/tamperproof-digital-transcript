"""Role-Based Access Control (RBAC) permission classes for VeriTranscript."""

from rest_framework.permissions import BasePermission

from accounts.models import UserRole


class HasRole(BasePermission):
    """Base permission checking authenticated active user against allowed roles."""

    allowed_roles: tuple[str, ...] = ()

    def has_permission(self, request, view) -> bool:
        user = request.user
        return bool(
            user
            and user.is_authenticated
            and user.is_active
            and user.role in self.allowed_roles
        )


class IsSuperAdmin(HasRole):
    allowed_roles = (UserRole.SUPER_ADMIN,)


class IsRegistryOrAdmin(HasRole):
    allowed_roles = (UserRole.REGISTRY_OFFICER, UserRole.SUPER_ADMIN)


class IsExamOfficerOrAdmin(HasRole):
    allowed_roles = (UserRole.EXAM_OFFICER, UserRole.SUPER_ADMIN)


class IsHodOrAdmin(HasRole):
    allowed_roles = (UserRole.HOD, UserRole.SUPER_ADMIN)


class IsStudent(HasRole):
    allowed_roles = (UserRole.STUDENT,)


class IsAuditViewer(HasRole):
    allowed_roles = (UserRole.AUDITOR, UserRole.SUPER_ADMIN)


class IsOverviewViewer(HasRole):
    allowed_roles = (UserRole.SUPER_ADMIN, UserRole.AUDITOR, UserRole.REGISTRY_OFFICER)


class IsStaffMember(HasRole):
    allowed_roles = (
        UserRole.SUPER_ADMIN,
        UserRole.REGISTRY_OFFICER,
        UserRole.EXAM_OFFICER,
        UserRole.HOD,
        UserRole.AUDITOR,
    )
