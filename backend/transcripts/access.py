"""Role and department scoping helpers for transcript and academic records.

Role model used here:
- Super Admin: central, all departments.
- Registry Officer: central registry workflow (review, route, generate, sign).
  A blank department is normal for this role and keeps central access.
- HOD and Authorized Approver: approval only, scoped to their department.
  A blank department means no department access.
- Examination Officer: scoped to their department. Blank means no access
  to student, result, or transcript records.
- Auditor: central read-only oversight, with no PDF download and no writes.
- Student: own records only.

Legacy role values that are no longer part of the product get no access
through these helpers, even if an old account row still carries one.
"""

SUPER_ADMIN = "SUPER_ADMIN"
REGISTRY_OFFICER = "REGISTRY_OFFICER"
EXAM_OFFICER = "EXAM_OFFICER"
HOD = "HOD"
APPROVER = "APPROVER"
AUDITOR = "AUDITOR"
STUDENT = "STUDENT"

CENTRAL_ROLES = {SUPER_ADMIN, REGISTRY_OFFICER}
DEPARTMENT_SCOPED_ROLES = {HOD, APPROVER, EXAM_OFFICER}
APPROVAL_ROLES = {HOD, APPROVER, SUPER_ADMIN}
REGISTRY_WORKFLOW_ROLES = {REGISTRY_OFFICER, SUPER_ADMIN}
STAFF_READ_ROLES = CENTRAL_ROLES | DEPARTMENT_SCOPED_ROLES | {AUDITOR}


def role_of(user) -> str:
    return (getattr(user, "role", "") or "").strip().upper()


def department_of(user) -> str:
    return (getattr(user, "department", "") or "").strip()


def is_student(user) -> bool:
    return role_of(user) == STUDENT


def can_access_department(user, department: str) -> bool:
    """True if the user may access records for the given student department."""
    role = role_of(user)
    if role in CENTRAL_ROLES or role == AUDITOR:
        return True
    if role in DEPARTMENT_SCOPED_ROLES:
        own = department_of(user)
        target = (department or "").strip()
        return bool(own and target and own.lower() == target.lower())
    return False


def can_approve_department(user, department: str) -> bool:
    """Approval is HOD or Authorized Approver scoped, plus Super Admin."""
    role = role_of(user)
    if role == SUPER_ADMIN:
        return True
    if role in {HOD, APPROVER}:
        own = department_of(user)
        target = (department or "").strip()
        return bool(own and target and own.lower() == target.lower())
    return False


def scope_queryset_by_department(queryset, user, department_field: str):
    """Scope a staff list queryset by student department.

    Central roles and the read-only Auditor see all rows. Department scoped
    roles see only their department, and a blank department sees nothing.
    Any other role sees nothing.
    """
    role = role_of(user)
    if role in CENTRAL_ROLES or role == AUDITOR:
        return queryset
    if role in DEPARTMENT_SCOPED_ROLES:
        own = department_of(user)
        if not own:
            return queryset.none()
        return queryset.filter(**{f"{department_field}__iexact": own})
    return queryset.none()


def can_download_transcript(user, transcript) -> bool:
    """PDF download rules.

    Students download only their own issued PDF. Draft PDFs are limited to
    Super Admin, Registry Officer, and department scoped HOD, Authorized
    Approver, or Examination Officer. The Auditor gets no PDF download.
    Issued and revoked PDFs follow the same staff scoping, without the
    student access that only applies while issued.
    """
    role = role_of(user)
    status = (getattr(transcript, "status", "") or "").upper()
    if role == STUDENT:
        return (
            transcript.student.user_id == user.id
            and status == "ISSUED"
        )
    if role == AUDITOR:
        return False
    if role in CENTRAL_ROLES:
        return True
    if role in DEPARTMENT_SCOPED_ROLES:
        return can_access_department(user, transcript.student.department)
    return False
