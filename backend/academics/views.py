"""API views for students, academic sessions, courses, and result verification."""

from django.db.models import Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from academics.models import AcademicSession, Course, StudentProfile, StudentResult
from academics.serializers import (
    AcademicSessionSerializer,
    CourseSerializer,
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
    """GET /api/v1/students/me/profile/ — Authenticated student's own academic profile."""

    permission_classes = [IsStudent]

    def get(self, request):
        profile = get_object_or_404(
            StudentProfile.objects.select_related("user"),
            user=request.user,
        )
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


class AcademicSessionListView(APIView):
    """GET /api/v1/academics/sessions/ — List academic sessions and their semesters."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        sessions = AcademicSession.objects.prefetch_related("semesters").all()
        return Response(AcademicSessionSerializer(sessions, many=True).data)


class CourseListView(APIView):
    """GET /api/v1/academics/courses/ — List institutional course catalogue."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        courses = Course.objects.all()
        department = (request.query_params.get("department") or "").strip()
        if department:
            courses = courses.filter(department__iexact=department)
        return Response(CourseSerializer(courses, many=True).data)


class StudentResultListView(APIView):
    """GET /api/v1/results/ — List course results (all for staff, own for students)."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        queryset = StudentResult.objects.select_related(
            "student__user",
            "semester__session",
            "course",
            "verified_by",
        )
        if request.user.role == UserRole.STUDENT:
            queryset = queryset.filter(student__user=request.user)
        return Response(StudentResultSerializer(queryset, many=True).data)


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
