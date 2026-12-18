from django.urls import path

from audit.views import AuditChainVerifyView, AuditEventListView, AuditIntegrityView

urlpatterns = [
    path("", AuditEventListView.as_view(), name="audit-list"),
    path("integrity/", AuditIntegrityView.as_view(), name="audit-integrity"),
    path("verify-chain/", AuditChainVerifyView.as_view(), name="audit-verify-chain"),
]
