from django.urls import path

from academics.views import (
    AcademicSessionDetailView,
    AcademicSessionListView,
    CourseListView,
    DepartmentDetailView,
    DepartmentListCreateView,
    FacultyDetailView,
    FacultyListCreateView,
    ProgrammeDetailView,
    ProgrammeListView,
    StudentDetailView,
    StudentListView,
    StudentMyProfileView,
    StudentResultByStudentView,
    StudentResultListView,
    StudentResultUpdateView,
    VerifyAllPendingResultsView,
    VerifyResultView,
)
from transcripts.extra_views import (
    StudentShareListView,
    StudentVerificationAccessListView,
)

students_urlpatterns = [
    path("", StudentListView.as_view(), name="student-list"),
    path("me/profile/", StudentMyProfileView.as_view(), name="student-my-profile"),
    path("me/shares/", StudentShareListView.as_view(), name="student-my-shares"),
    path("me/verification-access/", StudentVerificationAccessListView.as_view(), name="student-my-verification-access"),
    path("<uuid:student_id>/", StudentDetailView.as_view(), name="student-detail"),
]

academics_urlpatterns = [
    path("faculties/", FacultyListCreateView.as_view(), name="faculty-list"),
    path("faculties/<uuid:faculty_id>/", FacultyDetailView.as_view(), name="faculty-detail"),
    path("departments/", DepartmentListCreateView.as_view(), name="department-list"),
    path("departments/<uuid:dept_id>/", DepartmentDetailView.as_view(), name="department-detail"),
    path("programmes/", ProgrammeListView.as_view(), name="programme-list"),
    path("programmes/<uuid:prog_id>/", ProgrammeDetailView.as_view(), name="programme-detail"),
    path("sessions/", AcademicSessionListView.as_view(), name="academic-session-list"),
    path("sessions/<uuid:session_id>/", AcademicSessionDetailView.as_view(), name="academic-session-detail"),
    path("courses/", CourseListView.as_view(), name="course-list"),
]

results_urlpatterns = [
    path("", StudentResultListView.as_view(), name="result-list"),
    path("verify-all/", VerifyAllPendingResultsView.as_view(), name="result-verify-all"),
    path("<uuid:result_id>/edit/", StudentResultUpdateView.as_view(), name="result-edit"),
    path("<uuid:result_id>/verify/", VerifyResultView.as_view(), name="result-verify"),
    path("<uuid:student_id>/", StudentResultByStudentView.as_view(), name="result-by-student"),
]
