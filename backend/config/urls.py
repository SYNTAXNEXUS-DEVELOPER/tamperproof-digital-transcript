"""Root URL configuration for VeriTranscript Backend API (/api/v1/)."""

from django.contrib import admin
from django.urls import include, path
from drf_spectacular.views import SpectacularAPIView, SpectacularSwaggerView

from accounts.urls import (
    auth_urlpatterns,
    notifications_urlpatterns,
    settings_urlpatterns,
    support_urlpatterns,
    users_urlpatterns,
)
from academics.urls import (
    academics_urlpatterns,
    results_urlpatterns,
    students_urlpatterns,
)
from transcripts.urls import (
    admin_urlpatterns,
    revocations_urlpatterns,
    shares_urlpatterns,
    signing_urlpatterns,
    transcripts_urlpatterns,
    verify_urlpatterns,
)

urlpatterns = [
    path("admin/", admin.site.urls),
    path("", include("django_prometheus.urls")),
    # OpenAPI schema & Swagger UI
    path("api/schema/", SpectacularAPIView.as_view(), name="api-schema"),
    path("api/docs/", SpectacularSwaggerView.as_view(url_name="api-schema"), name="api-docs"),
    # Shared API v1 endpoints
    path("api/v1/auth/", include(auth_urlpatterns)),
    path("api/v1/users/", include(users_urlpatterns)),
    path("api/v1/students/", include(students_urlpatterns)),
    path("api/v1/academics/", include(academics_urlpatterns)),
    path("api/v1/results/", include(results_urlpatterns)),
    path("api/v1/transcripts/", include(transcripts_urlpatterns)),
    path("api/v1/verify/", include(verify_urlpatterns)),
    path("api/v1/admin/", include(admin_urlpatterns)),
    path("api/v1/admin/", include(settings_urlpatterns)),
    path("api/v1/notifications/", include(notifications_urlpatterns)),
    path("api/v1/support/", include(support_urlpatterns)),
    path("api/v1/signing/", include(signing_urlpatterns)),
    path("api/v1/revocations/", include(revocations_urlpatterns)),
    path("api/v1/shares/", include(shares_urlpatterns)),
    path("api/v1/audit/", include("audit.urls")),
]
