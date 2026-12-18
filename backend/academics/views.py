"""API views for students, academic sessions, courses, and result verification."""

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
    Programme,
    Semester,
    StudentProfile,
    StudentResult,
)
from academics.serializers import (
    AcademicSessionSerializer,
    CourseSerializer,
    ProgrammeSerializer,
    StudentProfileSerializer,
    StudentResultSerializer,
)
from accounts.models import UserRole
from accounts.permissions import IsExamOfficerOrAdmin, IsStaffMember, IsStudent
from audit.models import AuditEventType, AuditOutcome
from audit.services import log_audit_event


class StudentListView(APIView):
    """GET /api/v1/students/?search=... — Searchable student directory for staff roles."""

    permission_classes = [IsStaffMember]

    def get(self, request):
        queryset = StudentProfile.objects.select_related("user").all()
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
        profile = get_object_or_404(
            StudentProfile.objects.select_related("user"),
            user=request.user,
        )
        return Response(StudentProfileSerializer(profile).data)

    def patch(self, request):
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
        if request.user.role == UserRole.STUDENT and profile.user_id != request.user.id:
            return Response(
                {"detail": "You do not have permission to view another student's profile."},
                status=status.HTTP_403_FORBIDDEN,
            )
        return Response(StudentProfileSerializer(profile).data)


class ProgrammeListView(APIView):
    """GET /api/v1/academics/programmes/ — List approved faculties, departments, and programmes."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        programmes = Programme.objects.select_related("department__faculty").all()
        return Response(ProgrammeSerializer(programmes, many=True).data)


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
        course = Course.objects.create(
            course_code=code,
            course_title=title,
            credit_unit=int(request.data.get("credit_unit") or 3),
            department=(request.data.get("department") or "General").strip(),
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
        if request.user.role == UserRole.STUDENT:
            queryset = queryset.filter(student__user=request.user)
        return Response(StudentResultSerializer(queryset, many=True).data)

    def post(self, request):
        if request.user.role not in (UserRole.EXAM_OFFICER, UserRole.SUPER_ADMIN):
            return Response({"detail": "Only Examination Officers or Super Admins can record results."}, status=status.HTTP_403_FORBIDDEN)
        student = get_object_or_404(StudentProfile, pk=request.data.get("student_id"))
        course = get_object_or_404(Course, pk=request.data.get("course_id"))
        session_name = (request.data.get("session_name") or "").strip()
        semester_name = (request.data.get("semester") or "First").strip()
        session = get_object_or_404(AcademicSession, name=session_name)
        semester = get_object_or_404(Semester, session=session, name=semester_name)

        if StudentResult.objects.filter(student=student, course=course, semester=semester).exists():
            return Response(
                {"detail": f"Duplicate registration: {student.matric_number} already has a result for {course.course_code} in {session.name} ({semester.name})."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        score = float(request.data.get("score", 0))
        if score >= 70:
            grade, gp = "A", 5.0
        elif score >= 60:
            grade, gp = "B", 4.0
        elif score >= 50:
            grade, gp = "C", 3.0
        elif score >= 45:
            grade, gp = "D", 2.0
        elif score >= 40:
            grade, gp = "E", 1.0
        else:
            grade, gp = "F", 0.0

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
            score=score,
            grade=grade,
            grade_point=gp,
            approved=False,
        )
        return Response(StudentResultSerializer(result).data, status=status.HTTP_201_CREATED)


class StudentResultByStudentView(APIView):
    """GET /api/v1/results/{student_id}/ — List course results for a specific student."""

    permission_classes = [IsAuthenticated]

    def get(self, request, student_id):
        profile = get_object_or_404(StudentProfile, pk=student_id)
        if request.user.role == UserRole.STUDENT and profile.user_id != request.user.id:
            return Response(
                {"detail": "You do not have permission to view another student's results."},
                status=status.HTTP_403_FORBIDDEN,
            )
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
        return Response(StudentResultSerializer(result).data)
