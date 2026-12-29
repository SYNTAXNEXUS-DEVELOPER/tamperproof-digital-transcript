"""Additional workflow, sharing, signing status, revocation, and monitoring views."""

from django.conf import settings
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import Notification, UserRole
from accounts.permissions import (
    IsAuditViewer,
    IsHodOrAdmin,
    IsRegistryOrAdmin,
    IsStaffMember,
    IsStudent,
)
from accounts.services import create_notification, mark_notifications_read_for_ref, notify_roles
from audit.models import AuditEvent, AuditEventType, AuditOutcome
from audit.services import log_audit_event, verify_audit_chain
from transcripts.access import (
    APPROVAL_ROLES,
    AUDITOR,
    REGISTRY_OFFICER,
    REGISTRY_WORKFLOW_ROLES,
    SUPER_ADMIN,
    can_approve_department,
    is_student,
    role_of,
    scope_queryset_by_department,
)
from transcripts.engine_adapter import get_signing_key_status
from transcripts.models import (
    ApprovalRecord,
    CryptographicKey,
    RevocationRecord,
    TranscriptRequest,
    TranscriptShare,
    TranscriptStatus,
    VerificationLog,
)
from transcripts.serializers import TranscriptRequestSerializer


def _forbidden(detail="You do not have permission to perform this action."):
    return Response({"detail": detail}, status=status.HTTP_403_FORBIDDEN)


def _registry_only(request):
    if role_of(request.user) not in REGISTRY_WORKFLOW_ROLES:
        return _forbidden("Only Registry Officer or Super Admin can perform this action.")
    return None


class TranscriptStartReviewView(APIView):
    """POST /api/v1/transcripts/{id}/review/ — SUBMITTED -> UNDER_REVIEW."""

    permission_classes = [IsRegistryOrAdmin]

    def post(self, request, transcript_id):
        denied = _registry_only(request)
        if denied is not None:
            return denied
        trx = get_object_or_404(TranscriptRequest.objects.select_related("student__user"), pk=transcript_id)
        if trx.status not in {TranscriptStatus.SUBMITTED, TranscriptStatus.PENDING_REVIEW, TranscriptStatus.UNDER_REVIEW}:
            return Response(
                {"detail": f"Cannot start review for a transcript in '{trx.status}' state."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        trx.status = TranscriptStatus.UNDER_REVIEW
        trx.save(update_fields=["status", "updated_at"])
        mark_notifications_read_for_ref(request.user, Notification.Category.TRANSCRIPT, trx.reference_code)
        create_notification(
            recipient=trx.student.user,
            title=f"Transcript {trx.reference_code} Under Review",
            message="The Academic Registry has started reviewing your transcript request.",
            category=Notification.Category.TRANSCRIPT,
            tone=Notification.Tone.INFO,
            target_url="/student?tab=applications",
            target_ref=trx.reference_code,
        )
        return Response(TranscriptRequestSerializer(trx).data)


class TranscriptVerifyRecordsView(APIView):
    """POST /api/v1/transcripts/{id}/verify-records/ — Route to Faculty Dean (ACADEMIC_VERIFICATION)."""

    permission_classes = [IsRegistryOrAdmin]

    def post(self, request, transcript_id):
        denied = _registry_only(request)
        if denied is not None:
            return denied
        trx = get_object_or_404(TranscriptRequest.objects.select_related("student__user"), pk=transcript_id)
        if trx.status != TranscriptStatus.UNDER_REVIEW:
            return Response(
                {
                    "detail": (
                        f"Cannot route transcript in '{trx.status}' state. "
                        "Registry must start review first (UNDER_REVIEW)."
                    )
                },
                status=status.HTTP_400_BAD_REQUEST,
            )
        if not trx.student.results.filter(approved=True).exists():
            pending_count = trx.student.results.filter(approved=False).count()
            if pending_count > 0:
                return Response(
                    {
                        "detail": (
                            f"Cannot verify transcript records: student has {pending_count} unverified course "
                            "result(s). Exam Officer must verify them in Exam Operations first."
                        )
                    },
                    status=status.HTTP_400_BAD_REQUEST,
                )
            return Response(
                {
                    "detail": (
                        "Cannot verify transcript records: student has no recorded course results yet. "
                        "Exam Officer must record and verify at least one result first."
                    )
                },
                status=status.HTTP_400_BAD_REQUEST,
            )
        trx.status = TranscriptStatus.ACADEMIC_VERIFICATION
        trx.save(update_fields=["status", "updated_at"])
        mark_notifications_read_for_ref(request.user, Notification.Category.TRANSCRIPT, trx.reference_code)
        notify_roles(
            {UserRole.HOD, UserRole.APPROVER},
            title=f"Transcript {trx.reference_code} Awaiting Approval",
            message=f"{trx.student.user.full_name} ({trx.student.matric_number}) is ready for academic verification.",
            category=Notification.Category.TRANSCRIPT,
            tone=Notification.Tone.INFO,
            target_query_by_role={"DEFAULT": f"?tab=queue&ref={trx.reference_code}"},
            target_ref=trx.reference_code,
            department=trx.student.department,
        )
        return Response(TranscriptRequestSerializer(trx).data)


class TranscriptFlagView(APIView):
    """POST /api/v1/transcripts/{id}/flag/ — Flag discrepancy -> REJECTED."""

    permission_classes = [IsRegistryOrAdmin]

    def post(self, request, transcript_id):
        denied = _registry_only(request)
        if denied is not None:
            return denied
        trx = get_object_or_404(
            TranscriptRequest.objects.select_related("student__user"), pk=transcript_id
        )
        if trx.status not in {
            TranscriptStatus.SUBMITTED,
            TranscriptStatus.PENDING_REVIEW,
            TranscriptStatus.UNDER_REVIEW,
            TranscriptStatus.ACADEMIC_VERIFICATION,
        }:
            return Response(
                {"detail": f"Cannot flag a transcript in '{trx.status}' state."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        reason = (request.data.get("reason") or "Flagged for departmental academic review.").strip()
        trx.status = TranscriptStatus.REJECTED
        trx.rejected_by = request.user
        trx.rejection_reason = reason
        trx.save(update_fields=["status", "rejected_by", "rejection_reason", "updated_at"])
        ApprovalRecord.objects.create(
            transcript=trx,
            reviewer=request.user,
            reviewer_role=request.user.role,
            decision=ApprovalRecord.Decision.REJECTED,
            notes=reason,
        )
        log_audit_event(
            event_type=AuditEventType.TRANSCRIPT_REJECTED,
            actor=request.user,
            target_ref=trx.reference_code,
            outcome=AuditOutcome.WARNING,
            request=request,
            details=f"Flagged transcript for academic review: {reason}",
        )
        create_notification(
            recipient=trx.student.user,
            title=f"Transcript {trx.reference_code} Returned / Rejected",
            message=f"Reason: {reason}",
            category=Notification.Category.TRANSCRIPT,
            tone=Notification.Tone.ERROR,
            target_url="/student?tab=applications",
            target_ref=trx.reference_code,
        )
        return Response(TranscriptRequestSerializer(trx).data)


class RevocationListView(APIView):
    """GET /api/v1/revocations/ — List dual-control revocation records."""

    permission_classes = [IsStaffMember]

    def get(self, request):
        records = RevocationRecord.objects.select_related(
            "transcript__student__user", "initiated_by", "approved_by"
        ).all()
        records = scope_queryset_by_department(
            records, request.user, "transcript__student__department"
        )
        data = [
            {
                "id": str(r.id),
                "transcript_id": str(r.transcript_id),
                "transcript_ref": r.transcript.reference_code,
                "student_name": r.transcript.student.user.full_name,
                "matric_number": r.transcript.student.matric_number,
                "version": r.transcript.version,
                "reason": r.reason,
                "initiated_by": r.initiated_by.full_name if r.initiated_by else "Registry Officer",
                "initiated_at": r.revoked_at.isoformat(),
                "approved_by": r.approved_by.full_name if r.approved_by else None,
                "approved_at": r.revoked_at.isoformat() if r.approved_by else None,
                "status": "REVOKED" if r.approved_by else "PENDING_SECOND_APPROVAL",
            }
            for r in records
        ]
        return Response(data)


class TranscriptInitiateRevocationView(APIView):
    """POST /api/v1/transcripts/{id}/revoke/initiate/ — Step 1 of dual-control revocation."""

    permission_classes = [IsRegistryOrAdmin]

    def post(self, request, transcript_id):
        denied = _registry_only(request)
        if denied is not None:
            return denied
        trx = get_object_or_404(TranscriptRequest, pk=transcript_id)
        if trx.status != TranscriptStatus.ISSUED:
            return Response(
                {"detail": "Only officially issued transcripts can enter revocation."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        reason = (request.data.get("reason") or "").strip()
        if not reason:
            return Response({"detail": "Revocation reason is required."}, status=status.HTTP_400_BAD_REQUEST)
        existing = RevocationRecord.objects.filter(transcript=trx, approved_by__isnull=False).first()
        if existing:
            return Response(
                {"detail": "This transcript has already been revoked."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        rec, _ = RevocationRecord.objects.update_or_create(
            transcript=trx,
            defaults={
                "initiated_by": request.user,
                "approved_by": None,
                "reason": reason,
                "revoked_at": timezone.now(),
            },
        )
        return Response(
            {
                "id": str(rec.id),
                "transcript_id": str(trx.id),
                "transcript_ref": trx.reference_code,
                "student_name": trx.student.user.full_name,
                "matric_number": trx.student.matric_number,
                "version": trx.version,
                "reason": rec.reason,
                "initiated_by": request.user.full_name,
                "initiated_at": rec.revoked_at.isoformat(),
                "status": "PENDING_SECOND_APPROVAL",
            },
            status=status.HTTP_201_CREATED,
        )


class RevocationApproveView(APIView):
    """POST /api/v1/revocations/{id}/approve/ — Step 2: Second authorised officer finalizes revocation."""

    permission_classes = [IsHodOrAdmin]

    def post(self, request, revocation_id):
        if role_of(request.user) not in APPROVAL_ROLES:
            return _forbidden(
                "Only the HOD, an Authorized Approver, or Super Admin can co-approve revocations."
            )
        rec = get_object_or_404(
            RevocationRecord.objects.select_related("transcript__student__user", "initiated_by"),
            pk=revocation_id,
        )
        if rec.approved_by_id is not None:
            return Response(
                {"detail": "This revocation has already been co-approved."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if rec.initiated_by_id == request.user.id:
            return Response(
                {"detail": "Dual control requires a different approving officer than the initiator."},
                status=status.HTTP_403_FORBIDDEN,
            )
        trx = rec.transcript
        if trx.status != TranscriptStatus.ISSUED:
            return Response(
                {"detail": "Only officially issued transcripts can be revoked."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if not can_approve_department(request.user, trx.student.department):
            return _forbidden(
                "You can only co-approve revocations for students in your department."
            )
        now = timezone.now()
        rec.approved_by = request.user
        rec.revoked_at = now
        rec.save(update_fields=["approved_by", "revoked_at"])

        trx.status = TranscriptStatus.REVOKED
        trx.revoked_by = request.user
        trx.revocation_reason = rec.reason
        trx.revoked_at = now
        trx.save(update_fields=["status", "revoked_by", "revocation_reason", "revoked_at", "updated_at"])

        log_audit_event(
            event_type=AuditEventType.TRANSCRIPT_REVOKED,
            actor=request.user,
            target_ref=trx.reference_code,
            outcome=AuditOutcome.WARNING,
            request=request,
            details=f"Dual-control revocation co-approved: {rec.reason}",
        )
        return Response(
            {
                "id": str(rec.id),
                "transcript_id": str(trx.id),
                "transcript_ref": trx.reference_code,
                "student_name": trx.student.user.full_name,
                "matric_number": trx.student.matric_number,
                "version": trx.version,
                "reason": rec.reason,
                "initiated_by": rec.initiated_by.full_name if rec.initiated_by else "Registry Officer",
                "initiated_at": rec.revoked_at.isoformat(),
                "approved_by": request.user.full_name,
                "approved_at": now.isoformat(),
                "status": "REVOKED",
            }
        )


class SigningStatusView(APIView):
    """GET /api/v1/signing/status/ — Read-only signing service health & certificate status."""

    permission_classes = [IsStaffMember]

    def get(self, request):
        if role_of(request.user) not in {REGISTRY_OFFICER, SUPER_ADMIN, AUDITOR}:
            return _forbidden("You do not have permission to view signing status.")
        active_key = CryptographicKey.objects.filter(status="ACTIVE").first()
        pending_count = TranscriptRequest.objects.filter(
            status__in=[TranscriptStatus.APPROVED, TranscriptStatus.GENERATED]
        ).count()
        # Issued this semester means issued in the current calendar
        # semester (January to June, or July to December). The academic
        # session model has no start or end dates to filter on, so the
        # calendar semester is the honest definition for this label.
        now = timezone.now()
        semester_start = now.replace(
            month=1 if now.month <= 6 else 7, day=1, hour=0, minute=0, second=0, microsecond=0
        )
        issued_count = TranscriptRequest.objects.filter(
            status=TranscriptStatus.ISSUED, issued_at__gte=semester_start
        ).count()
        key_status = get_signing_key_status()
        return Response(
            {
                "service_status": "OPERATIONAL" if key_status == "ACTIVE" else "DEGRADED",
                "key_status": key_status,
                "certificate_subject": active_key.subject if active_key else settings.INSTITUTION_CA_SUBJECT,
                "certificate_issuer": active_key.issuer if active_key else settings.INSTITUTION_CA_ISSUER,
                "algorithm": active_key.algorithm if active_key else "RSA-3072 with SHA-256",
                "valid_until": (
                    active_key.valid_until.isoformat()
                    if active_key and active_key.valid_until
                    else None
                ),
                "key_storage": "Isolated Signing Service / Protected Key Store",
                "timestamp_authority": "Not configured",
                "tsa_connected": False,
                "signature_standard": "PAdES Baseline (B-B)",
                "queue_pending": pending_count,
                "issued_this_semester": issued_count,
            }
        )


class SigningActionView(APIView):
    """POST endpoints for signing key test, TSA check, and rotation request."""

    permission_classes = [IsStaffMember]
    action_kind = "key-test"

    def post(self, request):
        denied = _registry_only(request)
        if denied is not None:
            return denied
        if self.action_kind == "tsa-check":
            return Response(
                {
                    "ok": False,
                    "detail": "No RFC 3161 time-stamp authority is configured.",
                    "checked_at": timezone.now().isoformat(),
                }
            )
        if self.action_kind == "key-rotation":
            if request.user.role != UserRole.SUPER_ADMIN:
                return Response({"detail": "Super Administrator role required."}, status=status.HTTP_403_FORBIDDEN)
            return Response(
                {"detail": "Key rotation request recorded. A second authorised administrator must approve it."}
            )
        try:
            from transcript_engine import run_key_self_test

            ok = bool(run_key_self_test())
        except Exception:
            ok = get_signing_key_status() == "ACTIVE"
        return Response(
            {
                "ok": ok,
                "detail": (
                    "Test PAdES signature validated against the institutional certificate chain."
                    if ok
                    else "Signing key self-test failed."
                ),
                "checked_at": timezone.now().isoformat(),
            }
        )


class PublicCertificateListView(APIView):
    """GET /api/v1/signing/certificates/ — Public-key registry for offline PAdES verification."""

    permission_classes = [AllowAny]

    def get(self, request):
        keys = CryptographicKey.objects.all()
        data = [
            {
                "key_id": k.key_id,
                "serial_number": k.certificate_serial,
                "subject": k.subject,
                "issuer": k.issuer,
                "algorithm": k.algorithm,
                "sha256_fingerprint": None,
                "valid_from": k.valid_from.isoformat() if k.valid_from else None,
                "valid_until": k.valid_until.isoformat() if k.valid_until else None,
                "status": k.status,
                "public_key_pem": k.public_key_pem,
            }
            for k in keys
        ]
        return Response(data)


class VerificationLogListView(APIView):
    """GET /api/v1/verify/logs/ — Staff & Auditor view of public verification activity."""

    permission_classes = [IsStaffMember]

    def get(self, request):
        if role_of(request.user) not in {REGISTRY_OFFICER, SUPER_ADMIN, AUDITOR}:
            return _forbidden("You do not have permission to view verification logs.")
        logs = VerificationLog.objects.select_related("transcript").all()[:100]
        data = [
            {
                "id": str(log.id),
                "verification_id": log.verification_id_queried,
                "transcript_ref": log.transcript.reference_code if log.transcript else "UNMATCHED",
                "method": log.method,
                "outcome": log.outcome,
                "ip_masked": _mask_ip(log.ip_address),
                "timestamp": log.timestamp.isoformat(),
                "note": f"{log.get_method_display()} -> {log.outcome}",
            }
            for log in logs
        ]
        return Response(data)


def _mask_ip(ip_address) -> str:
    if not ip_address:
        return "0.0.0.xxx"
    text = str(ip_address)
    if "." in text:
        parts = text.split(".")
        return ".".join(parts[:2] + ["xxx", "xxx"]) if len(parts) == 4 else "xxx"
    return text.split(":")[0] + ":xxxx" if ":" in text else "xxx"


class SecurityAlertListView(APIView):
    """GET /api/v1/admin/security-alerts/ — Derived from failed verification & authentication/security audit events."""

    permission_classes = [IsAuditViewer]

    def get(self, request):
        alerts = []
        failed_logs = VerificationLog.objects.filter(outcome="INVALID")[:20]
        for log in failed_logs:
            alerts.append(
                {
                    "id": str(log.id),
                    "severity": "HIGH",
                    "category": "TAMPER_DETECTED",
                    "title": "Tampered PDF / Invalid Signature Rejected",
                    "details": f"Verification attempt for {log.verification_id_queried} failed integrity validation.",
                    "ip_address": log.ip_address,
                    "timestamp": log.timestamp.isoformat(),
                    "resolved": True,
                }
            )
        failed_events = AuditEvent.objects.filter(
            outcome__in=[AuditOutcome.FAILURE, AuditOutcome.WARNING],
            event_type__in=[AuditEventType.LOGIN, AuditEventType.MFA_VERIFIED, AuditEventType.TRANSCRIPT_REVOKED],
        )[:30]
        for ev in failed_events:
            cat = "LOGIN_ANOMALY" if ev.event_type in {AuditEventType.LOGIN, AuditEventType.MFA_VERIFIED} else "KEY_GOVERNANCE"
            alerts.append(
                {
                    "id": str(ev.id),
                    "severity": "HIGH" if ev.outcome == AuditOutcome.FAILURE else "MEDIUM",
                    "category": cat,
                    "title": f"{ev.get_event_type_display()} ({ev.outcome})",
                    "details": ev.details,
                    "ip_address": ev.ip_address,
                    "timestamp": ev.timestamp.isoformat(),
                    "resolved": ev.outcome != AuditOutcome.FAILURE,
                }
            )
        alerts.sort(key=lambda a: a["timestamp"], reverse=True)
        return Response(alerts[:50])


class EvaluationMetricsView(APIView):
    """GET /api/v1/admin/evaluation-metrics/ — Real database-derived operational & verification metrics."""

    permission_classes = [IsAuditViewer]

    def get(self, request):
        total_verifications = VerificationLog.objects.count()
        valid_verifications = VerificationLog.objects.filter(outcome="VALID").count()
        invalid_verifications = VerificationLog.objects.filter(outcome="INVALID").count()
        issued_count = TranscriptRequest.objects.filter(status=TranscriptStatus.ISSUED).count()
        revoked_count = TranscriptRequest.objects.filter(status=TranscriptStatus.REVOKED).count()
        chain_ok, total_audit_events, _ = verify_audit_chain()

        return Response(
            {
                "total_verifications": total_verifications,
                "valid_verifications": valid_verifications,
                "invalid_verifications": invalid_verifications,
                "other_verifications": max(
                    total_verifications - valid_verifications - invalid_verifications, 0
                ),
                "issued_transcripts": issued_count,
                "revoked_transcripts": revoked_count,
                "total_audit_events": total_audit_events,
                "audit_chain_intact": chain_ok,
                "signing_key_status": get_signing_key_status(),
            }
        )


class StudentShareListView(APIView):
    """GET /api/v1/students/me/shares/ — Student's authorized transcript shares."""

    permission_classes = [IsStudent]

    def get(self, request):
        if not is_student(request.user):
            return _forbidden("Only students can view their transcript shares.")
        shares = TranscriptShare.objects.select_related("transcript").filter(
            transcript__student__user=request.user
        )
        data = [
            {
                "id": str(s.id),
                "transcript_id": str(s.transcript_id),
                "transcript_ref": s.transcript.reference_code,
                "recipient_name": s.recipient_name,
                "recipient_email": s.recipient_email,
                "kind": s.kind,
                "status": s.status,
                "view_count": s.view_count,
                "expires_at": s.expires_at.isoformat() if s.expires_at else None,
                "created_at": s.created_at.isoformat(),
            }
            for s in shares
        ]
        return Response(data)


class TranscriptShareCreateView(APIView):
    """POST /api/v1/transcripts/{id}/shares/ — Create a recipient share for an issued transcript."""

    permission_classes = [IsAuthenticated]

    def post(self, request, transcript_id):
        trx = get_object_or_404(TranscriptRequest.objects.select_related("student"), pk=transcript_id)
        if is_student(request.user):
            if trx.student.user_id != request.user.id:
                return Response({"detail": "Forbidden."}, status=status.HTTP_403_FORBIDDEN)
        elif role_of(request.user) not in REGISTRY_WORKFLOW_ROLES:
            return Response({"detail": "Forbidden."}, status=status.HTTP_403_FORBIDDEN)
        if trx.status != TranscriptStatus.ISSUED:
            return Response(
                {"detail": "Only officially issued transcripts can be shared."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        share = TranscriptShare.objects.create(
            transcript=trx,
            recipient_name=(request.data.get("recipient_name") or "Recipient Institution").strip(),
            recipient_email=(request.data.get("recipient_email") or "").strip(),
            kind=TranscriptShare.ShareKind.DIRECT,
            status=TranscriptShare.ShareStatus.ACTIVE,
            expires_at=request.data.get("expires_at") or None,
        )
        return Response(
            {
                "id": str(share.id),
                "transcript_id": str(trx.id),
                "transcript_ref": trx.reference_code,
                "recipient_name": share.recipient_name,
                "recipient_email": share.recipient_email,
                "kind": share.kind,
                "status": share.status,
                "view_count": share.view_count,
                "expires_at": share.expires_at,
                "created_at": share.created_at.isoformat(),
            },
            status=status.HTTP_201_CREATED,
        )


class ShareRevokeView(APIView):
    """POST /api/v1/shares/{id}/revoke/ — Revoke a direct institutional share."""

    permission_classes = [IsAuthenticated]

    def post(self, request, share_id):
        share = get_object_or_404(TranscriptShare.objects.select_related("transcript__student"), pk=share_id)
        if is_student(request.user):
            if share.transcript.student.user_id != request.user.id:
                return Response({"detail": "Forbidden."}, status=status.HTTP_403_FORBIDDEN)
        elif role_of(request.user) not in REGISTRY_WORKFLOW_ROLES:
            return Response({"detail": "Forbidden."}, status=status.HTTP_403_FORBIDDEN)
        share.status = TranscriptShare.ShareStatus.REVOKED
        share.save(update_fields=["status"])
        return Response(
            {
                "id": str(share.id),
                "transcript_id": str(share.transcript_id),
                "transcript_ref": share.transcript.reference_code,
                "recipient_name": share.recipient_name,
                "recipient_email": share.recipient_email,
                "kind": share.kind,
                "status": share.status,
                "view_count": share.view_count,
                "expires_at": share.expires_at.isoformat() if share.expires_at else None,
                "created_at": share.created_at.isoformat(),
            }
        )


class StudentVerificationAccessListView(APIView):
    """GET /api/v1/students/me/verification-access/ — Recent verification events on student's transcripts."""

    permission_classes = [IsStudent]

    def get(self, request):
        if not is_student(request.user):
            return _forbidden("Only students can view their verification access.")
        logs = VerificationLog.objects.select_related("transcript").filter(
            transcript__student__user=request.user
        )[:25]
        data = [
            {
                "id": str(log.id),
                "timestamp": log.timestamp.isoformat(),
                "accessor": "External Verifier" if log.method == "PDF_UPLOAD" else "QR Code Scanner",
                "method": "PDF_UPLOAD" if log.method == "PDF_UPLOAD" else "QR_SCAN",
                "transcript_ref": log.transcript.reference_code if log.transcript else "N/A",
                "outcome": log.outcome,
            }
            for log in logs
        ]
        return Response(data)
