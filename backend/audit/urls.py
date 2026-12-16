from django.urls import path

from audit.views import AuditChainVerifyView, AuditEventListView

urlpatterns = [
    path("", AuditEventListView.as_view(), name="audit-list"),
    path("verify-chain/", AuditChainVerifyView.as_view(), name="audit-verify-chain"),
]
