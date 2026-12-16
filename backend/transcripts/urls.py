from django.urls import path

from transcripts.views import (
    SystemOverviewView,
    TranscriptApproveView,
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
    path("<uuid:transcript_id>/approve/", TranscriptApproveView.as_view(), name="transcript-approve"),
    path("<uuid:transcript_id>/reject/", TranscriptRejectView.as_view(), name="transcript-reject"),
    path("<uuid:transcript_id>/generate/", TranscriptGenerateView.as_view(), name="transcript-generate"),
    path("<uuid:transcript_id>/sign/", TranscriptSignAndIssueView.as_view(), name="transcript-sign"),
    path("<uuid:transcript_id>/revoke/", TranscriptRevokeView.as_view(), name="transcript-revoke"),
    path("<uuid:transcript_id>/replace/", TranscriptReplaceView.as_view(), name="transcript-replace"),
    path("<uuid:transcript_id>/download/", TranscriptDownloadView.as_view(), name="transcript-download"),
]

verify_urlpatterns = [
    path("document/", VerifyDocumentUploadView.as_view(), name="verify-document"),
    path("<str:verification_id>/", VerifyByIdView.as_view(), name="verify-by-id"),
]

admin_urlpatterns = [
    path("overview/", SystemOverviewView.as_view(), name="admin-overview"),
]
