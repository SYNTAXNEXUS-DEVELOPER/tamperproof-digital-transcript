from django.urls import path

from academics.views import (
    AcademicSessionListView,
    CourseListView,
    ProgrammeListView,
    StudentDetailView,
    StudentListView,
    StudentMyProfileView,
    StudentResultByStudentView,
    StudentResultListView,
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
    path("sessions/", AcademicSessionListView.as_view(), name="academic-session-list"),
    path("courses/", CourseListView.as_view(), name="course-list"),
    path("programmes/", ProgrammeListView.as_view(), name="programme-list"),
]

results_urlpatterns = [
    path("", StudentResultListView.as_view(), name="result-list"),
    path("<uuid:student_id>/", StudentResultByStudentView.as_view(), name="result-by-student"),
    path("<uuid:result_id>/verify/", VerifyResultView.as_view(), name="result-verify"),
]
