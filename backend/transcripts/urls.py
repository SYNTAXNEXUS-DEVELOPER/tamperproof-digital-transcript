from django.urls import path

from transcripts.extra_views import (
    EvaluationMetricsView,
    PublicCertificateListView,
    RevocationApproveView,
    RevocationListView,
    SecurityAlertListView,
    ShareRevokeView,
    SigningActionView,
    SigningStatusView,
    TranscriptFlagView,
    TranscriptInitiateRevocationView,
    TranscriptShareCreateView,
    TranscriptStartReviewView,
    TranscriptVerifyRecordsView,
    VerificationLogListView,
)
from transcripts.views import (
    SystemOverviewView,
    TranscriptApproveView,
    TranscriptCancelView,
    TranscriptCreateRequestView,
    TranscriptDownloadView,
    TranscriptGenerateView,
    TranscriptListView,
    TranscriptRejectView,
    TranscriptReplaceView,
    TranscriptRevokeView,
    TranscriptSignAndIssueView,
    VerifyByIdView,
    VerifyDocumentUploadView,
)

transcripts_urlpatterns = [
    path("", TranscriptListView.as_view(), name="transcript-list"),
    path("request/", TranscriptCreateRequestView.as_view(), name="transcript-request"),
    path("<uuid:transcript_id>/review/", TranscriptStartReviewView.as_view(), name="transcript-review"),
    path("<uuid:transcript_id>/verify-records/", TranscriptVerifyRecordsView.as_view(), name="transcript-verify-records"),
    path("<uuid:transcript_id>/flag/", TranscriptFlagView.as_view(), name="transcript-flag"),
    path("<uuid:transcript_id>/approve/", TranscriptApproveView.as_view(), name="transcript-approve"),
    path("<uuid:transcript_id>/reject/", TranscriptRejectView.as_view(), name="transcript-reject"),
    path("<uuid:transcript_id>/generate/", TranscriptGenerateView.as_view(), name="transcript-generate"),
    path("<uuid:transcript_id>/sign/", TranscriptSignAndIssueView.as_view(), name="transcript-sign"),
    path("<uuid:transcript_id>/revoke/", TranscriptRevokeView.as_view(), name="transcript-revoke"),
    path("<uuid:transcript_id>/revoke/initiate/", TranscriptInitiateRevocationView.as_view(), name="transcript-revoke-initiate"),
    path("<uuid:transcript_id>/replace/", TranscriptReplaceView.as_view(), name="transcript-replace"),
    path("<uuid:transcript_id>/cancel/", TranscriptCancelView.as_view(), name="transcript-cancel"),
    path("<uuid:transcript_id>/download/", TranscriptDownloadView.as_view(), name="transcript-download"),
    path("<uuid:transcript_id>/shares/", TranscriptShareCreateView.as_view(), name="transcript-share-create"),
]

verify_urlpatterns = [
    path("logs/", VerificationLogListView.as_view(), name="verify-logs"),
    path("document/", VerifyDocumentUploadView.as_view(), name="verify-document"),
    path("<str:verification_id>/", VerifyByIdView.as_view(), name="verify-by-id"),
]

admin_urlpatterns = [
    path("overview/", SystemOverviewView.as_view(), name="admin-overview"),
    path("security-alerts/", SecurityAlertListView.as_view(), name="admin-security-alerts"),
    path("evaluation-metrics/", EvaluationMetricsView.as_view(), name="admin-evaluation-metrics"),
]

signing_urlpatterns = [
    path("status/", SigningStatusView.as_view(), name="signing-status"),
    path("key-test/", SigningActionView.as_view(action_kind="key-test"), name="signing-key-test"),
    path("tsa-check/", SigningActionView.as_view(action_kind="tsa-check"), name="signing-tsa-check"),
    path("key-rotation/", SigningActionView.as_view(action_kind="key-rotation"), name="signing-key-rotation"),
    path("certificates/", PublicCertificateListView.as_view(), name="signing-certificates"),
]

revocations_urlpatterns = [
    path("", RevocationListView.as_view(), name="revocation-list"),
    path("<uuid:revocation_id>/approve/", RevocationApproveView.as_view(), name="revocation-approve"),
]

shares_urlpatterns = [
    path("<uuid:share_id>/revoke/", ShareRevokeView.as_view(), name="share-revoke"),
]
