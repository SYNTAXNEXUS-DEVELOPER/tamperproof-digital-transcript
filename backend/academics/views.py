"""API views for students, academic sessions, courses, and result verification."""

from django.db import transaction
from django.db.models import Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from academics.models import (
    AcademicSession,
    Course,
    CourseRegistration,
    Department,
    Faculty,
    Programme,
    Semester,
    StudentProfile,
    StudentResult,
    calculate_grade_and_point,
)
from academics.serializers import (
    AcademicSessionSerializer,
    CourseSerializer,
    DepartmentSerializer,
    FacultySerializer,
    ProgrammeSerializer,
    StudentProfileSerializer,
    StudentResultSerializer,
)
from accounts.models import Notification, UserRole
from accounts.permissions import IsExamOfficerOrAdmin, IsStaffMember, IsStudent, IsSuperAdmin
from accounts.services import create_notification
from audit.models import AuditEventType, AuditOutcome
from audit.services import log_audit_event
from transcripts.access import (
    EXAM_OFFICER,
    SUPER_ADMIN,
    can_access_department,
    department_of,
    is_student,
    role_of,
    scope_queryset_by_department,
)


def _forbidden(detail="You do not have permission to perform this action."):
    return Response({"detail": detail}, status=status.HTTP_403_FORBIDDEN)


def _exam_scope_denied(request, department: str):
    """Examination Officer writes are scoped to their department.

    A blank department means no write access to student records.
    Super Admin is central.
    """
    role = role_of(request.user)
    if role == SUPER_ADMIN:
        return None
    if role != EXAM_OFFICER:
        return _forbidden("Only Examination Officers or Super Admins can perform this action.")
    own = department_of(request.user)
    if not own:
        return _forbidden(
            "Examination Officer account has no department set, so it has no record access."
        )
    if (department or "").strip().lower() != own.lower():
        return _forbidden("Examination Officers may only work on records in their department.")
    return None


class StudentListView(APIView):
    """GET /api/v1/students/?search=... — Searchable student directory for staff roles."""

    permission_classes = [IsStaffMember]

    def get(self, request):
        queryset = StudentProfile.objects.select_related("user").all()
        queryset = scope_queryset_by_department(queryset, request.user, "department")
        search = (request.query_params.get("search") or "").strip()
        if search:
            queryset = queryset.filter(
                Q(matric_number__icontains=search)
                | Q(user__full_name__icontains=search)
                | Q(user__email__icontains=search)
                | Q(department__icontains=search)
                | Q(programme__icontains=search)
            )
        return Response(StudentProfileSerializer(queryset, many=True).data)


class StudentMyProfileView(APIView):
    """GET / PATCH /api/v1/students/me/profile/ — Authenticated student's own academic profile."""

    permission_classes = [IsStudent]

    def get(self, request):
        if not is_student(request.user):
            return _forbidden("Only students can view a student profile here.")
        profile = get_object_or_404(
            StudentProfile.objects.select_related("user"),
            user=request.user,
        )
        return Response(StudentProfileSerializer(profile).data)

    def patch(self, request):
        if not is_student(request.user):
            return _forbidden("Only students can update a student profile here.")
        profile = get_object_or_404(
            StudentProfile.objects.select_related("user"),
            user=request.user,
        )
        if "privacy_consent_public_award" in request.data:
            profile.privacy_consent_public_award = bool(request.data["privacy_consent_public_award"])
            profile.save(update_fields=["privacy_consent_public_award", "updated_at"])
        return Response(StudentProfileSerializer(profile).data)


class StudentDetailView(APIView):
    """GET /api/v1/students/{student_id}/ — Individual student profile."""

    permission_classes = [IsAuthenticated]

    def get(self, request, student_id):
        profile = get_object_or_404(
            StudentProfile.objects.select_related("user"),
            pk=student_id,
        )
        if is_student(request.user):
            if profile.user_id != request.user.id:
                return _forbidden("You do not have permission to view another student's profile.")
        elif not can_access_department(request.user, profile.department):
            return _forbidden("You do not have permission to view this student's profile.")
        return Response(StudentProfileSerializer(profile).data)


class FacultyListCreateView(APIView):
    """GET / POST /api/v1/academics/faculties/ — List or create faculties."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        return Response(FacultySerializer(Faculty.objects.all(), many=True).data)

    def post(self, request):
        if request.user.role != UserRole.SUPER_ADMIN:
            return Response({"detail": "Only Super Administrators can manage faculties."}, status=status.HTTP_403_FORBIDDEN)
        code = (request.data.get("code") or "").strip().upper()
        name = (request.data.get("name") or "").strip()
        if not code or not name:
            return Response({"detail": "Faculty code and name are required."}, status=status.HTTP_400_BAD_REQUEST)
        if Faculty.objects.filter(Q(code__iexact=code) | Q(name__iexact=name)).exists():
            return Response({"detail": "A faculty with this code or name already exists."}, status=status.HTTP_400_BAD_REQUEST)
        faculty = Faculty.objects.create(code=code, name=name, is_active=bool(request.data.get("is_active", True)))
        log_audit_event(
            event_type=AuditEventType.ACADEMIC_STRUCTURE_UPDATED,
            actor=request.user,
            target_ref=faculty.code,
            outcome=AuditOutcome.SUCCESS,
            request=request,
            details=f"Created faculty {faculty.name} ({faculty.code}).",
        )
        return Response(FacultySerializer(faculty).data, status=status.HTTP_201_CREATED)


class FacultyDetailView(APIView):
    """PATCH /api/v1/academics/faculties/{id}/ — Edit or activate/deactivate faculty."""

    permission_classes = [IsSuperAdmin]

    def patch(self, request, faculty_id):
        faculty = get_object_or_404(Faculty, pk=faculty_id)
        if "name" in request.data and request.data["name"].strip():
            faculty.name = request.data["name"].strip()
        if "code" in request.data and request.data["code"].strip():
            faculty.code = request.data["code"].strip().upper()
        if "is_active" in request.data:
            faculty.is_active = bool(request.data["is_active"])
        faculty.save()
        log_audit_event(
            event_type=AuditEventType.ACADEMIC_STRUCTURE_UPDATED,
            actor=request.user,
            target_ref=faculty.code,
            outcome=AuditOutcome.SUCCESS,
            request=request,
            details=f"Updated faculty {faculty.name} (active={faculty.is_active}).",
        )
        return Response(FacultySerializer(faculty).data)


class DepartmentListCreateView(APIView):
    """GET / POST /api/v1/academics/departments/ — List or create departments."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        depts = Department.objects.select_related("faculty").all()
        return Response(DepartmentSerializer(depts, many=True).data)

    def post(self, request):
        if request.user.role != UserRole.SUPER_ADMIN:
            return Response({"detail": "Only Super Administrators can manage departments."}, status=status.HTTP_403_FORBIDDEN)
        faculty_id = request.data.get("faculty_id")
        code = (request.data.get("code") or "").strip().upper()
        name = (request.data.get("name") or "").strip()
        if not faculty_id or not code or not name:
            return Response({"detail": "Faculty, department code, and name are required."}, status=status.HTTP_400_BAD_REQUEST)
        faculty = get_object_or_404(Faculty, pk=faculty_id)
        if Department.objects.filter(Q(code__iexact=code) | Q(name__iexact=name)).exists():
            return Response({"detail": "Department code or name already exists."}, status=status.HTTP_400_BAD_REQUEST)
        dept = Department.objects.create(
            faculty=faculty,
            code=code,
            name=name,
            is_active=bool(request.data.get("is_active", True)),
            is_approved=bool(request.data.get("is_approved", True)),
        )
        log_audit_event(
            event_type=AuditEventType.ACADEMIC_STRUCTURE_UPDATED,
            actor=request.user,
            target_ref=dept.code,
            outcome=AuditOutcome.SUCCESS,
            request=request,
            details=f"Created department {dept.name} under {faculty.name}.",
        )
        return Response(DepartmentSerializer(dept).data, status=status.HTTP_201_CREATED)


class DepartmentDetailView(APIView):
    """PATCH /api/v1/academics/departments/{id}/ — Edit, approve, or assign faculty."""

    permission_classes = [IsSuperAdmin]

    def patch(self, request, dept_id):
        dept = get_object_or_404(Department.objects.select_related("faculty"), pk=dept_id)
        if "faculty_id" in request.data and request.data["faculty_id"]:
            dept.faculty = get_object_or_404(Faculty, pk=request.data["faculty_id"])
        if "name" in request.data and request.data["name"].strip():
            dept.name = request.data["name"].strip()
        if "code" in request.data and request.data["code"].strip():
            dept.code = request.data["code"].strip().upper()
        if "is_active" in request.data:
            dept.is_active = bool(request.data["is_active"])
        if "is_approved" in request.data:
            dept.is_approved = bool(request.data["is_approved"])
        dept.save()
        log_audit_event(
            event_type=AuditEventType.ACADEMIC_STRUCTURE_UPDATED,
            actor=request.user,
            target_ref=dept.code,
            outcome=AuditOutcome.SUCCESS,
            request=request,
            details=f"Updated department {dept.name} (approved={dept.is_approved}, active={dept.is_active}).",
        )
        return Response(DepartmentSerializer(dept).data)


class ProgrammeListView(APIView):
    """GET / POST /api/v1/academics/programmes/ — List or create degree programmes."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        programmes = Programme.objects.select_related("department__faculty").all()
        return Response(ProgrammeSerializer(programmes, many=True).data)

    def post(self, request):
        if request.user.role != UserRole.SUPER_ADMIN:
            return Response({"detail": "Only Super Administrators can create programmes."}, status=status.HTTP_403_FORBIDDEN)
        dept_id = request.data.get("department_id")
        code = (request.data.get("degree_code") or request.data.get("code") or "").strip().upper()
        name = (request.data.get("programme") or request.data.get("name") or "").strip()
        if not dept_id or not code or not name:
            return Response({"detail": "Department, degree code, and programme name are required."}, status=status.HTTP_400_BAD_REQUEST)
        dept = get_object_or_404(Department, pk=dept_id)
        if Programme.objects.filter(Q(code__iexact=code) | Q(name__iexact=name)).exists():
            return Response({"detail": "Programme code or name already exists."}, status=status.HTTP_400_BAD_REQUEST)
        prog = Programme.objects.create(
            department=dept,
            code=code,
            name=name,
            gpa_scale=float(request.data.get("gpa_scale") or 5.0),
            duration_years=int(request.data.get("duration_years") or 4),
            min_graduation_credits=int(request.data.get("min_graduation_credits") or 134),
            is_active=bool(request.data.get("is_active", True)),
            is_approved=bool(request.data.get("is_approved", True)),
        )
        log_audit_event(
            event_type=AuditEventType.ACADEMIC_STRUCTURE_UPDATED,
            actor=request.user,
            target_ref=prog.code,
            outcome=AuditOutcome.SUCCESS,
            request=request,
            details=f"Created programme {prog.name} ({prog.code}) under {dept.name}.",
        )
        return Response(ProgrammeSerializer(prog).data, status=status.HTTP_201_CREATED)


class ProgrammeDetailView(APIView):
    """PATCH /api/v1/academics/programmes/{id}/ — Edit, approve, or assign department."""

    permission_classes = [IsSuperAdmin]

    def patch(self, request, prog_id):
        prog = get_object_or_404(Programme.objects.select_related("department__faculty"), pk=prog_id)
        if "department_id" in request.data and request.data["department_id"]:
            prog.department = get_object_or_404(Department, pk=request.data["department_id"])
        if "programme" in request.data or "name" in request.data:
            nm = (request.data.get("programme") or request.data.get("name") or "").strip()
            if nm:
                prog.name = nm
        if "degree_code" in request.data or "code" in request.data:
            cd = (request.data.get("degree_code") or request.data.get("code") or "").strip().upper()
            if cd:
                prog.code = cd
        if "gpa_scale" in request.data:
            prog.gpa_scale = float(request.data["gpa_scale"])
        if "min_graduation_credits" in request.data:
            prog.min_graduation_credits = int(request.data["min_graduation_credits"])
        if "is_active" in request.data:
            prog.is_active = bool(request.data["is_active"])
        if "is_approved" in request.data:
            prog.is_approved = bool(request.data["is_approved"])
        prog.save()
        log_audit_event(
            event_type=AuditEventType.ACADEMIC_STRUCTURE_UPDATED,
            actor=request.user,
            target_ref=prog.code,
            outcome=AuditOutcome.SUCCESS,
            request=request,
            details=f"Updated programme {prog.name} (approved={prog.is_approved}, active={prog.is_active}).",
        )
        return Response(ProgrammeSerializer(prog).data)


class AcademicSessionDetailView(APIView):
    """PATCH /api/v1/academics/sessions/{id}/ — Set current academic session."""

    permission_classes = [IsAuthenticated]

    def patch(self, request, session_id):
        if request.user.role not in (UserRole.EXAM_OFFICER, UserRole.SUPER_ADMIN):
            return Response({"detail": "Only Examination Officers or Super Admins can update sessions."}, status=status.HTTP_403_FORBIDDEN)
        session = get_object_or_404(AcademicSession, pk=session_id)
        if request.data.get("is_current"):
            AcademicSession.objects.exclude(pk=session.pk).update(is_current=False)
            session.is_current = True
            session.save(update_fields=["is_current"])
        return Response(AcademicSessionSerializer(session).data)


class AcademicSessionListView(APIView):
    """GET / POST /api/v1/academics/sessions/ — List or create academic sessions."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        sessions = AcademicSession.objects.prefetch_related("semesters").all()
        return Response(AcademicSessionSerializer(sessions, many=True).data)

    def post(self, request):
        if request.user.role not in (UserRole.EXAM_OFFICER, UserRole.SUPER_ADMIN):
            return Response({"detail": "Only Examination Officers or Super Admins can create sessions."}, status=status.HTTP_403_FORBIDDEN)
        name = (request.data.get("name") or "").strip()
        if not name:
            return Response({"detail": "Session name is required."}, status=status.HTTP_400_BAD_REQUEST)
        if AcademicSession.objects.filter(name__iexact=name).exists():
            return Response({"detail": f"Academic session {name} already exists."}, status=status.HTTP_400_BAD_REQUEST)
        is_current = bool(request.data.get("is_current", False))
        if is_current:
            AcademicSession.objects.update(is_current=False)
        session = AcademicSession.objects.create(name=name, is_current=is_current)
        Semester.objects.create(session=session, name=Semester.SemesterName.FIRST)
        Semester.objects.create(session=session, name=Semester.SemesterName.SECOND)
        return Response(AcademicSessionSerializer(session).data, status=status.HTTP_201_CREATED)


class CourseListView(APIView):
    """GET / POST /api/v1/academics/courses/ — List or create institutional courses."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        courses = Course.objects.all()
        department = (request.query_params.get("department") or "").strip()
        if department:
            courses = courses.filter(department__iexact=department)
        return Response(CourseSerializer(courses, many=True).data)

    def post(self, request):
        if request.user.role not in (UserRole.EXAM_OFFICER, UserRole.SUPER_ADMIN):
            return Response({"detail": "Only Examination Officers or Super Admins can create courses."}, status=status.HTTP_403_FORBIDDEN)
        code = (request.data.get("course_code") or "").strip().upper()
        title = (request.data.get("course_title") or "").strip()
        if not code or not title:
            return Response({"detail": "Course code and title are required."}, status=status.HTTP_400_BAD_REQUEST)
        if Course.objects.filter(course_code__iexact=code).exists():
            return Response({"detail": f"Course {code} already exists."}, status=status.HTTP_400_BAD_REQUEST)
        course_department = (request.data.get("department") or "").strip()
        if role_of(request.user) == EXAM_OFFICER:
            denied = _exam_scope_denied(
                request, course_department or department_of(request.user)
            )
            if denied is not None:
                return denied
            course_department = course_department or department_of(request.user)
        course = Course.objects.create(
            course_code=code,
            course_title=title,
            credit_unit=int(request.data.get("credit_unit") or 3),
            department=course_department or "General",
            level=int(request.data.get("level") or 400),
        )
        return Response(CourseSerializer(course).data, status=status.HTTP_201_CREATED)


class StudentResultListView(APIView):
    """GET / POST /api/v1/results/ — List or record course results."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        queryset = StudentResult.objects.select_related(
            "student__user",
            "semester__session",
            "course",
            "registration",
            "verified_by",
        )
        if is_student(request.user):
            queryset = queryset.filter(student__user=request.user)
        else:
            queryset = scope_queryset_by_department(
                queryset, request.user, "student__department"
            )
        return Response(StudentResultSerializer(queryset, many=True).data)

    @transaction.atomic
    def post(self, request):
        if request.user.role not in (UserRole.EXAM_OFFICER, UserRole.SUPER_ADMIN):
            return Response({"detail": "Only Examination Officers or Super Admins can record results."}, status=status.HTTP_403_FORBIDDEN)

        student_id = request.data.get("student_id")
        course_id = request.data.get("course_id")
        session_name = (request.data.get("session_name") or "").strip()
        semester_name = (request.data.get("semester") or "First").strip()
        if not student_id or not course_id or not session_name:
            return Response(
                {"detail": "Student, course, and academic session are required."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            score_val = int(round(float(request.data.get("score"))))
        except (TypeError, ValueError):
            return Response({"detail": "Score must be a valid number between 0 and 100."}, status=status.HTTP_400_BAD_REQUEST)
        if score_val < 0 or score_val > 100:
            return Response({"detail": "Score must be between 0 and 100."}, status=status.HTTP_400_BAD_REQUEST)

        if semester_name not in Semester.SemesterName.values:
            return Response(
                {"detail": f"Invalid semester '{semester_name}'. Must be one of: {', '.join(Semester.SemesterName.values)}."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        student = get_object_or_404(StudentProfile, pk=student_id)
        denied = _exam_scope_denied(request, student.department)
        if denied is not None:
            return denied
        course = get_object_or_404(Course, pk=course_id)
        session = get_object_or_404(AcademicSession, name=session_name)
        semester, _ = Semester.objects.get_or_create(session=session, name=semester_name)

        if StudentResult.objects.filter(student=student, course=course, semester=semester).exists():
            return Response(
                {"detail": f"Duplicate registration: {student.matric_number} already has a result for {course.course_code} in {session.name} ({semester.name})."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        grade, gp = calculate_grade_and_point(score_val)
        reg, _ = CourseRegistration.objects.get_or_create(
            student=student,
            course=course,
            semester=semester,
            defaults={"is_carryover": bool(request.data.get("is_carryover", False))},
        )
        result = StudentResult.objects.create(
            student=student,
            course=course,
            semester=semester,
            registration=reg,
            score=score_val,
            grade=grade,
            grade_point=gp,
            approved=False,
        )

        log_audit_event(
            event_type=AuditEventType.RESULT_RECORDED,
            actor=request.user,
            target_ref=f"{student.matric_number}:{course.course_code}",
            outcome=AuditOutcome.SUCCESS,
            request=request,
            details=f"Recorded score {score_val} ({grade}) for {student.matric_number} in {course.course_code} ({session.name} {semester.name}).",
        )
        return Response(StudentResultSerializer(result).data, status=status.HTTP_201_CREATED)


class StudentResultUpdateView(APIView):
    """PATCH /api/v1/results/{result_id}/edit/ — Edit an unapproved result."""

    permission_classes = [IsExamOfficerOrAdmin]

    @transaction.atomic
    def patch(self, request, result_id):
        result = get_object_or_404(StudentResult.objects.select_related("student", "course", "semester__session", "registration"), pk=result_id)
        denied = _exam_scope_denied(request, result.student.department)
        if denied is not None:
            return denied
        if result.approved and request.user.role != UserRole.SUPER_ADMIN:
            return Response(
                {"detail": "Verified results cannot be modified by an Examination Officer."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if "score" in request.data:
            try:
                score_val = int(round(float(request.data["score"])))
            except (TypeError, ValueError):
                return Response({"detail": "Score must be between 0 and 100."}, status=status.HTTP_400_BAD_REQUEST)
            if score_val < 0 or score_val > 100:
                return Response({"detail": "Score must be between 0 and 100."}, status=status.HTTP_400_BAD_REQUEST)
            result.score = score_val
        if "is_carryover" in request.data and result.registration:
            result.registration.is_carryover = bool(request.data["is_carryover"])
            result.registration.save(update_fields=["is_carryover"])
        result.save()
        log_audit_event(
            event_type=AuditEventType.RESULT_UPDATED,
            actor=request.user,
            target_ref=f"{result.student.matric_number}:{result.course.course_code}",
            outcome=AuditOutcome.SUCCESS,
            request=request,
            details=f"Updated result to score {result.score} ({result.grade}).",
        )
        return Response(StudentResultSerializer(result).data)


class StudentResultByStudentView(APIView):
    """GET /api/v1/results/{student_id}/ — List course results for a specific student."""

    permission_classes = [IsAuthenticated]

    def get(self, request, student_id):
        profile = get_object_or_404(StudentProfile, pk=student_id)
        if is_student(request.user):
            if profile.user_id != request.user.id:
                return _forbidden("You do not have permission to view another student's results.")
        elif not can_access_department(request.user, profile.department):
            return _forbidden("You do not have permission to view this student's results.")
        results = StudentResult.objects.filter(student=profile).select_related(
            "student__user",
            "semester__session",
            "course",
            "verified_by",
        )
        return Response(StudentResultSerializer(results, many=True).data)


class VerifyResultView(APIView):
    """POST /api/v1/results/{result_id}/verify/ — Exam Officer verifies & approves a result."""

    permission_classes = [IsExamOfficerOrAdmin]

    def post(self, request, result_id):
        result = get_object_or_404(
            StudentResult.objects.select_related(
                "student__user",
                "semester__session",
                "course",
                "verified_by",
            ),
            pk=result_id,
        )
        denied = _exam_scope_denied(request, result.student.department)
        if denied is not None:
            return denied
        result.approved = True
        result.verified_by = request.user
        result.verified_at = timezone.now()
        result.save(update_fields=["approved", "verified_by", "verified_at", "updated_at"])

        log_audit_event(
            event_type=AuditEventType.RESULT_VERIFIED,
            actor=request.user,
            target_ref=f"{result.student.matric_number}:{result.course.course_code}",
            outcome=AuditOutcome.SUCCESS,
            request=request,
            details=(
                f"Verified result for {result.student.matric_number} in "
                f"{result.course.course_code} ({result.semester.session.name} {result.semester.name}): "
                f"score {result.score}, grade {result.grade}."
            ),
        )
        create_notification(
            recipient=result.student.user,
            title=f"Course Result Verified ({result.course.course_code})",
            message=f"Your grade for {result.course.course_code} ({result.grade}) has been verified.",
            category=Notification.Category.RESULT,
            tone=Notification.Tone.SUCCESS,
            target_url="/student?tab=records",
            target_ref=result.course.course_code,
        )
        return Response(StudentResultSerializer(result).data)


class VerifyAllPendingResultsView(APIView):
    """POST /api/v1/results/verify-all/ — Exam Officer verifies all pending unapproved results."""

    permission_classes = [IsExamOfficerOrAdmin]

    @transaction.atomic
    def post(self, request):
        queryset = StudentResult.objects.filter(approved=False).select_related(
            "student__user", "course", "semester__session"
        )
        if request.user.role == UserRole.EXAM_OFFICER:
            own_department = department_of(request.user)
            if not own_department:
                return _forbidden(
                    "Examination Officer account has no department set, so it has no record access."
                )
            queryset = queryset.filter(student__department__iexact=own_department)

        pending = list(queryset)
        if not pending:
            return Response({"verified_count": 0, "detail": "No pending results to verify."})

        now = timezone.now()
        notified_users = set()
        for r in pending:
            r.approved = True
            r.verified_by = request.user
            r.verified_at = now
            r.save(update_fields=["approved", "verified_by", "verified_at", "updated_at"])
            if r.student.user_id not in notified_users:
                notified_users.add(r.student.user_id)
                create_notification(
                    recipient=r.student.user,
                    title="Course Results Verified",
                    message="Your academic course results have been verified by the Examination Office.",
                    category=Notification.Category.RESULT,
                    tone=Notification.Tone.SUCCESS,
                    target_url="/student?tab=records",
                )

        log_audit_event(
            event_type=AuditEventType.RESULT_VERIFIED,
            actor=request.user,
            target_ref="BATCH_RESULTS",
            outcome=AuditOutcome.SUCCESS,
            request=request,
            details=f"Batch verified {len(pending)} pending course result(s).",
        )
        return Response({"verified_count": len(pending), "detail": f"Verified {len(pending)} pending result(s)."})
