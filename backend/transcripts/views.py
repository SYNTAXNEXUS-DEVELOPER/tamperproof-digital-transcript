"""API views for transcript lifecycle, PDF streaming, public verification, and system overview."""

from datetime import timedelta
import uuid

from django.conf import settings
from django.core.files.base import ContentFile
from django.db.models import Q
from django.http import FileResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from academics.models import StudentProfile
from accounts.models import Notification, STUDENT_ROLES, User, UserRole
from accounts.permissions import (
    IsHodOrAdmin,
    IsOverviewViewer,
    IsRegistryOrAdmin,
    IsStudent,
)
from accounts.services import create_notification, mark_notifications_read_for_ref, notify_roles
from audit.models import AuditEvent, AuditEventType, AuditOutcome
from audit.services import extract_client_ip, log_audit_event
from transcripts.engine_adapter import (
    build_transcript_payload,
    generate_and_sign_transcript,
    generate_draft_pdf,
    get_signing_key_status,
    verify_uploaded_pdf,
)
from transcripts.models import (
    ApprovalRecord,
    CryptographicKey,
    RevocationRecord,
    TranscriptRequest,
    TranscriptStatus,
    VerificationLog,
)
from transcripts.serializers import (
    CreateTranscriptRequestSerializer,
    DocumentVerifyUploadSerializer,
    ReasonActionSerializer,
    TranscriptRequestSerializer,
)

APPROVABLE_STATUSES = {
    TranscriptStatus.SUBMITTED,
    TranscriptStatus.PENDING_REVIEW,
    TranscriptStatus.UNDER_REVIEW,
    TranscriptStatus.ACADEMIC_VERIFICATION,
}


def _get_transcript_or_404(transcript_id):
    return get_object_or_404(
        TranscriptRequest.objects.select_related("student__user", "replaces").prefetch_related(
            "approval_records__reviewer"
        ),
        pk=transcript_id,
    )


def _record_verification_log(request, *, transcript, queried_id: str, method: str, outcome: str):
    VerificationLog.objects.create(
        transcript=transcript,
        verification_id_queried=queried_id[:128],
        method=method,
        outcome=outcome,
        ip_address=extract_client_ip(request),
        user_agent=(request.META.get("HTTP_USER_AGENT") or "")[:255],
    )


class TranscriptListView(APIView):
    """GET /api/v1/transcripts/ — List transcript requests scoped by role."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        queryset = (
            TranscriptRequest.objects.select_related("student__user", "replaces")
            .prefetch_related("approval_records__reviewer")
            .all()
        )
        if request.user.role in STUDENT_ROLES:
            queryset = queryset.filter(student__user=request.user)
        elif request.user.role == UserRole.HOD and request.user.department:
            queryset = queryset.filter(student__department__iexact=request.user.department)

        status_filter = (request.query_params.get("status") or "").strip().upper()
        if status_filter:
            queryset = queryset.filter(status=status_filter)

        return Response(TranscriptRequestSerializer(queryset, many=True).data)


class TranscriptCreateRequestView(APIView):
    """POST /api/v1/transcripts/request/ — Student submits an official transcript request."""

    permission_classes = [IsStudent]

    def post(self, request):
        profile = get_object_or_404(
            StudentProfile.objects.select_related("user"),
            user=request.user,
        )
        serializer = CreateTranscriptRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        metrics = profile.compute_academic_metrics()
        transcript_req = TranscriptRequest.objects.create(
            reference_code=TranscriptRequest.generate_reference_code(),
            student=profile,
            recipient_name=serializer.validated_data["recipient_name"],
            recipient_organization=serializer.validated_data["recipient_organization"],
            recipient_email=serializer.validated_data["recipient_email"],
            purpose=serializer.validated_data["purpose"],
            delivery_mode=serializer.validated_data["delivery_mode"],
            status=TranscriptStatus.SUBMITTED,
            version=1,
            cgpa_snapshot=metrics["cgpa"],
            gpa_scale_snapshot=profile.gpa_scale,
            award_class_snapshot=metrics["standing"],
        )

        log_audit_event(
            event_type=AuditEventType.REQUEST_SUBMITTED,
            actor=request.user,
            target_ref=transcript_req.reference_code,
            outcome=AuditOutcome.SUCCESS,
            request=request,
            details=(
                f"Submitted transcript request for {transcript_req.recipient_organization} "
                f"({transcript_req.purpose}, {transcript_req.delivery_mode})."
            ),
        )
        create_notification(
            recipient=request.user,
            title=f"Transcript Request {transcript_req.reference_code} Submitted",
            message=f"Your request for {transcript_req.recipient_organization} has been received by the Registry.",
            category=Notification.Category.TRANSCRIPT,
            tone=Notification.Tone.SUCCESS,
            target_url="/student?tab=applications",
            target_ref=transcript_req.reference_code,
        )
        notify_roles(
            {UserRole.REGISTRY_OFFICER, UserRole.REGISTRAR, UserRole.SUPER_ADMIN},
            title=f"New Transcript Request {transcript_req.reference_code}",
            message=f"{profile.user.full_name} ({profile.matric_number}) requested a transcript for {transcript_req.recipient_organization}.",
            category=Notification.Category.TRANSCRIPT,
            tone=Notification.Tone.INFO,
            target_query_by_role={
                UserRole.SUPER_ADMIN: f"?tab=transcripts&ref={transcript_req.reference_code}",
                "DEFAULT": f"?tab=dashboard&ref={transcript_req.reference_code}",
            },
            target_ref=transcript_req.reference_code,
        )

        return Response(
            TranscriptRequestSerializer(transcript_req).data,
            status=status.HTTP_201_CREATED,
        )


class TranscriptApproveView(APIView):
    """POST /api/v1/transcripts/{id}/approve/ — HOD or Super Admin approves transcript request."""

    permission_classes = [IsHodOrAdmin]

    def post(self, request, transcript_id):
        transcript = _get_transcript_or_404(transcript_id)
        if (
            request.user.role == UserRole.HOD
            and request.user.department
            and transcript.student.department.lower() != request.user.department.lower()
        ):
            return Response(
                {"detail": "HODs may only approve transcript requests within their department."},
                status=status.HTTP_403_FORBIDDEN,
            )

        if transcript.status not in APPROVABLE_STATUSES:
            return Response(
                {"detail": f"Cannot approve transcript in '{transcript.status}' state."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        metrics = transcript.student.compute_academic_metrics()
        transcript.status = TranscriptStatus.APPROVED
        transcript.approved_by = request.user
        transcript.approved_at = timezone.now()
        transcript.cgpa_snapshot = metrics["cgpa"]
        transcript.gpa_scale_snapshot = transcript.student.gpa_scale
        transcript.award_class_snapshot = metrics["standing"]
        transcript.rejection_reason = ""
        transcript.save()

        note = (request.data.get("note") or "Departmental approval granted for official transcript issuance.").strip()
        ApprovalRecord.objects.create(
            transcript=transcript,
            reviewer=request.user,
            reviewer_role=request.user.role,
            decision=ApprovalRecord.Decision.APPROVED,
            notes=note,
        )
        transcript._prefetched_objects_cache = {}

        log_audit_event(
            event_type=AuditEventType.TRANSCRIPT_APPROVED,
            actor=request.user,
            target_ref=transcript.reference_code,
            outcome=AuditOutcome.SUCCESS,
            request=request,
            details=note,
        )
        mark_notifications_read_for_ref(request.user, Notification.Category.TRANSCRIPT, transcript.reference_code)
        create_notification(
            recipient=transcript.student.user,
            title=f"Transcript {transcript.reference_code} Approved",
            message="Your transcript request has been approved and queued for digital signing.",
            category=Notification.Category.TRANSCRIPT,
            tone=Notification.Tone.SUCCESS,
            target_url="/student?tab=applications",
            target_ref=transcript.reference_code,
        )
        notify_roles(
            {UserRole.REGISTRY_OFFICER, UserRole.REGISTRAR},
            title=f"Transcript {transcript.reference_code} Ready for Signing",
            message=f"Approved by {request.user.full_name} for {transcript.student.user.full_name}.",
            category=Notification.Category.TRANSCRIPT,
            tone=Notification.Tone.SUCCESS,
            target_query_by_role={"DEFAULT": f"?tab=signing&ref={transcript.reference_code}"},
            target_ref=transcript.reference_code,
        )

        return Response(TranscriptRequestSerializer(transcript).data)


class TranscriptRejectView(APIView):
    """POST /api/v1/transcripts/{id}/reject/ — HOD, Registry, or Super Admin rejects with reason."""

    permission_classes = [IsAuthenticated]

    def post(self, request, transcript_id):
        if request.user.role not in {
            UserRole.HOD,
            UserRole.APPROVER,
            UserRole.REGISTRY_OFFICER,
            UserRole.REGISTRAR,
            UserRole.SUPER_ADMIN,
        }:
            return Response(
                {"detail": "You do not have permission to reject transcript requests."},
                status=status.HTTP_403_FORBIDDEN,
            )

        transcript = _get_transcript_or_404(transcript_id)
        if (
            request.user.role == UserRole.HOD
            and request.user.department
            and transcript.student.department.lower() != request.user.department.lower()
        ):
            return Response(
                {"detail": "HODs may only reject transcript requests within their department."},
                status=status.HTTP_403_FORBIDDEN,
            )

        if transcript.status not in APPROVABLE_STATUSES:
            return Response(
                {"detail": f"Cannot reject transcript in '{transcript.status}' state."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        serializer = ReasonActionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        reason = serializer.validated_data["reason"].strip()

        transcript.status = TranscriptStatus.REJECTED
        transcript.rejected_by = request.user
        transcript.rejection_reason = reason
        transcript.save()

        ApprovalRecord.objects.create(
            transcript=transcript,
            reviewer=request.user,
            reviewer_role=request.user.role,
            decision=ApprovalRecord.Decision.REJECTED,
            notes=reason,
        )
        transcript._prefetched_objects_cache = {}

        log_audit_event(
            event_type=AuditEventType.TRANSCRIPT_REJECTED,
            actor=request.user,
            target_ref=transcript.reference_code,
            outcome=AuditOutcome.WARNING,
            request=request,
            details=f"Transcript request rejected: {reason}",
        )
        mark_notifications_read_for_ref(request.user, Notification.Category.TRANSCRIPT, transcript.reference_code)
        create_notification(
            recipient=transcript.student.user,
            title=f"Transcript {transcript.reference_code} Returned / Rejected",
            message=f"Reason: {reason}",
            category=Notification.Category.TRANSCRIPT,
            tone=Notification.Tone.ERROR,
            target_url="/student?tab=applications",
            target_ref=transcript.reference_code,
        )

        return Response(TranscriptRequestSerializer(transcript).data)


class TranscriptGenerateView(APIView):
    """POST /api/v1/transcripts/{id}/generate/ — Registry prepares draft PDF artefact."""

    permission_classes = [IsRegistryOrAdmin]

    def post(self, request, transcript_id):
        transcript = _get_transcript_or_404(transcript_id)
        if transcript.status != TranscriptStatus.APPROVED:
            return Response(
                {"detail": "Only APPROVED transcript requests can be prepared into a draft PDF."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        verification_id = transcript.verification_id or TranscriptRequest.generate_verification_id()
        payload = build_transcript_payload(transcript, verification_id)
        pdf_bytes = generate_draft_pdf(transcript, verification_id)
        filename = f"{transcript.reference_code}-v{transcript.version}-draft.pdf"

        transcript.verification_id = verification_id
        transcript.academic_snapshot = payload
        transcript.status = TranscriptStatus.GENERATED
        transcript.pdf_file.save(filename, ContentFile(pdf_bytes), save=False)
        transcript.save()

        log_audit_event(
            event_type=AuditEventType.PDF_GENERATED,
            actor=request.user,
            target_ref=transcript.reference_code,
            outcome=AuditOutcome.SUCCESS,
            request=request,
            details=f"Draft transcript PDF prepared for {transcript.reference_code} v{transcript.version}.",
        )

        return Response(TranscriptRequestSerializer(transcript).data)


class TranscriptSignAndIssueView(APIView):
    """POST /api/v1/transcripts/{id}/sign/ — Registry signs (PAdES/QR via Team 3) & issues transcript."""

    permission_classes = [IsRegistryOrAdmin]

    def post(self, request, transcript_id):
        transcript = _get_transcript_or_404(transcript_id)
        if transcript.status not in {TranscriptStatus.APPROVED, TranscriptStatus.GENERATED}:
            return Response(
                {
                    "detail": (
                        f"Cannot sign and issue transcript in '{transcript.status}' state. "
                        "Transcript must be APPROVED or GENERATED."
                    )
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        if not transcript.student.results.filter(approved=True).exists():
            pending_count = transcript.student.results.filter(approved=False).count()
            detail = (
                f"Cannot sign transcript: student has {pending_count} unverified course result(s). "
                "Exam Officer must verify them in Exam Operations first."
                if pending_count > 0
                else "Cannot sign transcript: student has no verified/approved academic results."
            )
            return Response({"detail": detail}, status=status.HTTP_400_BAD_REQUEST)

        metrics = transcript.student.compute_academic_metrics()
        artefact = generate_and_sign_transcript(transcript)
        payload = build_transcript_payload(transcript, artefact.verification_id)
        filename = f"{transcript.reference_code}-v{transcript.version}-signed.pdf"
        now = timezone.now()

        transcript.verification_id = artefact.verification_id
        transcript.sha256_hash = artefact.sha256_hash
        transcript.certificate_serial = artefact.certificate_serial
        transcript.certificate_subject = artefact.certificate_subject
        transcript.certificate_issuer = artefact.certificate_issuer
        transcript.cgpa_snapshot = metrics["cgpa"]
        transcript.gpa_scale_snapshot = transcript.student.gpa_scale
        transcript.award_class_snapshot = metrics["standing"]
        transcript.academic_snapshot = payload
        transcript.status = TranscriptStatus.ISSUED
        transcript.issued_by = request.user
        transcript.issued_at = now
        transcript.pdf_file.save(filename, ContentFile(artefact.pdf_bytes), save=False)
        transcript.save()

        log_audit_event(
            event_type=AuditEventType.PDF_SIGNED,
            actor=request.user,
            target_ref=transcript.reference_code,
            outcome=AuditOutcome.SUCCESS,
            request=request,
            details=(
                f"Digital signature applied via {artefact.engine_mode}; "
                f"cert={artefact.certificate_serial}, sha256={artefact.sha256_hash[:16]}..."
            ),
        )
        log_audit_event(
            event_type=AuditEventType.TRANSCRIPT_ISSUED,
            actor=request.user,
            target_ref=transcript.reference_code,
            outcome=AuditOutcome.SUCCESS,
            request=request,
            details=(
                f"Transcript v{transcript.version} officially issued with "
                f"verification_id={transcript.verification_id}."
            ),
        )
        mark_notifications_read_for_ref(request.user, Notification.Category.TRANSCRIPT, transcript.reference_code)
        create_notification(
            recipient=transcript.student.user,
            title=f"Official Transcript {transcript.reference_code} Issued",
            message=f"Your digitally signed transcript (Verification ID: {transcript.verification_id}) is ready for download.",
            category=Notification.Category.TRANSCRIPT,
            tone=Notification.Tone.SUCCESS,
            target_url="/student?tab=applications",
            target_ref=transcript.reference_code,
        )

        return Response(TranscriptRequestSerializer(transcript).data)


class TranscriptRevokeView(APIView):
    """POST /api/v1/transcripts/{id}/revoke/ — Registry revokes an issued transcript."""

    permission_classes = [IsRegistryOrAdmin]

    def post(self, request, transcript_id):
        transcript = _get_transcript_or_404(transcript_id)
        if transcript.status != TranscriptStatus.ISSUED:
            return Response(
                {"detail": "Only ISSUED transcripts can be revoked."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        serializer = ReasonActionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        reason = serializer.validated_data["reason"].strip()

        transcript.status = TranscriptStatus.REVOKED
        transcript.revocation_reason = reason
        transcript.revoked_by = request.user
        transcript.revoked_at = timezone.now()
        transcript.save()

        RevocationRecord.objects.update_or_create(
            transcript=transcript,
            defaults={
                "initiated_by": request.user,
                "reason": reason,
                "revoked_at": transcript.revoked_at,
            },
        )

        log_audit_event(
            event_type=AuditEventType.TRANSCRIPT_REVOKED,
            actor=request.user,
            target_ref=transcript.reference_code,
            outcome=AuditOutcome.WARNING,
            request=request,
            details=f"Revoked official transcript v{transcript.version}: {reason}",
        )
        create_notification(
            recipient=transcript.student.user,
            title=f"Transcript {transcript.reference_code} Revoked",
            message=f"Your transcript was revoked. Reason: {reason}",
            category=Notification.Category.TRANSCRIPT,
            tone=Notification.Tone.WARNING,
            target_url="/student?tab=applications",
            target_ref=transcript.reference_code,
        )

        return Response(TranscriptRequestSerializer(transcript).data)


class TranscriptCancelView(APIView):
    """POST /api/v1/transcripts/{id}/cancel/ — Student cancels a submitted request before review."""

    permission_classes = [IsStudent]

    def post(self, request, transcript_id):
        transcript = _get_transcript_or_404(transcript_id)
        if transcript.student.user_id != request.user.id:
            return Response({"detail": "Forbidden."}, status=status.HTTP_403_FORBIDDEN)
        if transcript.status not in {TranscriptStatus.SUBMITTED, TranscriptStatus.PENDING_REVIEW}:
            return Response(
                {"detail": "Only requests in SUBMITTED or PENDING_REVIEW state can be cancelled."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        transcript.status = TranscriptStatus.CANCELLED
        transcript.save(update_fields=["status", "updated_at"])
        log_audit_event(
            event_type=AuditEventType.TRANSCRIPT_CANCELLED,
            actor=request.user,
            target_ref=transcript.reference_code,
            outcome=AuditOutcome.WARNING,
            request=request,
            details="Student cancelled transcript request before review.",
        )
        return Response(TranscriptRequestSerializer(transcript).data)


class TranscriptReplaceView(APIView):
    """POST /api/v1/transcripts/{id}/replace/ — Registry creates a replacement version."""

    permission_classes = [IsRegistryOrAdmin]

    def post(self, request, transcript_id):
        original = _get_transcript_or_404(transcript_id)
        if original.status not in {TranscriptStatus.REVOKED, TranscriptStatus.ISSUED}:
            return Response(
                {"detail": "Only ISSUED or REVOKED transcripts can be replaced with a new version."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        reason = (request.data.get("reason") or original.revocation_reason or "Updated academic record / replacement version issued.").strip()
        if original.status == TranscriptStatus.ISSUED:
            original.status = TranscriptStatus.REVOKED
            original.revocation_reason = f"Superseded by v{original.version + 1}: {reason}"
            original.revoked_by = request.user
            original.revoked_at = timezone.now()
            original.save(update_fields=["status", "revocation_reason", "revoked_by", "revoked_at", "updated_at"])
            RevocationRecord.objects.update_or_create(
                transcript=original,
                defaults={
                    "initiated_by": request.user,
                    "approved_by": request.user,
                    "reason": original.revocation_reason,
                    "revoked_at": original.revoked_at,
                },
            )

        new_version = original.version + 1
        base_code = original.reference_code.split("-R")[0]
        candidate_ref = f"{base_code}-R" if new_version == 2 else f"{base_code}-R{new_version - 1}"
        suffix = new_version
        while TranscriptRequest.objects.filter(reference_code=candidate_ref).exists():
            suffix += 1
            candidate_ref = f"{base_code}-R{suffix}"

        metrics = original.student.compute_academic_metrics()
        replacement = TranscriptRequest.objects.create(
            reference_code=candidate_ref,
            student=original.student,
            recipient_name=original.recipient_name,
            recipient_organization=original.recipient_organization,
            recipient_email=original.recipient_email,
            purpose=original.purpose,
            delivery_mode=original.delivery_mode,
            status=TranscriptStatus.UNDER_REVIEW,
            version=new_version,
            replaces=original,
            replacement_reason=reason,
            cgpa_snapshot=metrics["cgpa"],
            gpa_scale_snapshot=original.student.gpa_scale,
            award_class_snapshot=metrics["standing"],
        )

        log_audit_event(
            event_type=AuditEventType.TRANSCRIPT_REPLACED,
            actor=request.user,
            target_ref=replacement.reference_code,
            outcome=AuditOutcome.SUCCESS,
            request=request,
            details=(
                f"Created replacement transcript {replacement.reference_code} (v{replacement.version}) "
                f"superseding {original.reference_code} (v{original.version}). Reason: {reason}"
            ),
        )
        create_notification(
            recipient=original.student.user,
            title=f"Replacement Transcript {replacement.reference_code} Initiated",
            message=f"A new version (v{replacement.version}) has been created for your transcript.",
            category=Notification.Category.TRANSCRIPT,
            tone=Notification.Tone.INFO,
            target_url="/student?tab=applications",
            target_ref=replacement.reference_code,
        )

        return Response(
            TranscriptRequestSerializer(replacement).data,
            status=status.HTTP_201_CREATED,
        )


class TranscriptDownloadView(APIView):
    """GET /api/v1/transcripts/{id}/download/ — Stream official PDF document."""

    permission_classes = [IsAuthenticated]

    def get(self, request, transcript_id):
        transcript = _get_transcript_or_404(transcript_id)

        if request.user.role in STUDENT_ROLES:
            if transcript.student.user_id != request.user.id:
                return Response(
                    {"detail": "You can only download your own transcripts."},
                    status=status.HTTP_403_FORBIDDEN,
                )
            if transcript.status != TranscriptStatus.ISSUED:
                return Response(
                    {"detail": "Only officially issued transcripts are available for student download."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
        elif request.user.role not in {
            UserRole.REGISTRY_OFFICER,
            UserRole.REGISTRAR,
            UserRole.SUPER_ADMIN,
            UserRole.AUDITOR,
            UserRole.HOD,
            UserRole.APPROVER,
            UserRole.EXAM_OFFICER,
        }:
            return Response(
                {"detail": "You do not have permission to download this transcript."},
                status=status.HTTP_403_FORBIDDEN,
            )

        if not transcript.pdf_file:
            return Response(
                {"detail": "No PDF artefact has been generated for this transcript yet."},
                status=status.HTTP_404_NOT_FOUND,
            )

        log_audit_event(
            event_type=AuditEventType.TRANSCRIPT_DOWNLOADED,
            actor=request.user,
            target_ref=transcript.reference_code,
            outcome=AuditOutcome.SUCCESS,
            request=request,
            details=f"Downloaded official PDF for {transcript.reference_code} (v{transcript.version}).",
        )
        filename = f"{transcript.reference_code}-v{transcript.version}.pdf"
        return FileResponse(
            transcript.pdf_file.open("rb"),
            as_attachment=True,
            filename=filename,
            content_type="application/pdf",
        )


class VerifyByIdView(APIView):
    """GET /api/v1/verify/{verification_id}/ — Public verification lookup by QR/Verification ID."""

    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "verify"

    def get(self, request, verification_id):
        raw_id = (verification_id or "").strip().lstrip("#")
        transcript = None
        if raw_id:
            transcript = (
                TranscriptRequest.objects.select_related("student__user")
                .filter(Q(verification_id__iexact=raw_id) | Q(reference_code__iexact=raw_id))
                .first()
            )

        if transcript is None:
            _record_verification_log(
                request,
                transcript=None,
                queried_id=raw_id or "EMPTY",
                method=VerificationLog.VerificationMethod.QR_LOOKUP,
                outcome="NOT_FOUND",
            )
            log_audit_event(
                event_type=AuditEventType.VERIFICATION_LOOKUP,
                actor=request.user,
                target_ref=raw_id or "EMPTY",
                outcome=AuditOutcome.WARNING,
                request=request,
                details="Public verification lookup did not match any issued transcript.",
            )
            return Response(
                {
                    "status": "NOT_FOUND",
                    "message": "No transcript record matches the provided Verification ID.",
                },
                status=status.HTTP_200_OK,
            )

        if transcript.status == TranscriptStatus.REVOKED:
            _record_verification_log(
                request,
                transcript=transcript,
                queried_id=str(transcript.verification_id),
                method=VerificationLog.VerificationMethod.QR_LOOKUP,
                outcome="REVOKED",
            )
            log_audit_event(
                event_type=AuditEventType.VERIFICATION_LOOKUP,
                actor=request.user,
                target_ref=str(transcript.verification_id),
                outcome=AuditOutcome.WARNING,
                request=request,
                details=f"Public verification lookup matched REVOKED transcript {transcript.reference_code}.",
            )
            return Response(
                {
                    "status": "REVOKED",
                    "transcript_ref": transcript.reference_code,
                    "verification_id": str(transcript.verification_id),
                    "institution": settings.INSTITUTION_NAME,
                    "student_name": transcript.student.user.full_name,
                    "matric_number": transcript.student.matric_number,
                    "faculty": transcript.student.faculty,
                    "department": transcript.student.department,
                    "programme": transcript.student.programme,
                    "award_class": (
                        transcript.award_class_snapshot
                        or transcript.student.compute_academic_metrics()["standing"]
                    )
                    if transcript.student.privacy_consent_public_award
                    else None,
                    "issued_at": transcript.issued_at.strftime("%Y-%m-%dT%H:%M:%SZ")
                    if transcript.issued_at
                    else None,
                    "revoked_at": transcript.revoked_at.strftime("%Y-%m-%dT%H:%M:%SZ")
                    if transcript.revoked_at
                    else None,
                    "revocation_reason": transcript.revocation_reason,
                    "message": "This transcript was previously issued and has been officially revoked.",
                },
                status=status.HTTP_200_OK,
            )

        if transcript.status != TranscriptStatus.ISSUED:
            _record_verification_log(
                request,
                transcript=transcript,
                queried_id=str(transcript.verification_id),
                method=VerificationLog.VerificationMethod.QR_LOOKUP,
                outcome="PENDING",
            )
            log_audit_event(
                event_type=AuditEventType.VERIFICATION_LOOKUP,
                actor=request.user,
                target_ref=str(transcript.verification_id),
                outcome=AuditOutcome.WARNING,
                request=request,
                details=f"Public verification lookup matched non-issued transcript ({transcript.status}).",
            )
            return Response(
                {
                    "status": "PENDING",
                    "transcript_ref": transcript.reference_code,
                    "verification_id": str(transcript.verification_id),
                    "message": "A record exists but has not completed official issuance.",
                },
                status=status.HTTP_200_OK,
            )

        _record_verification_log(
            request,
            transcript=transcript,
            queried_id=str(transcript.verification_id),
            method=VerificationLog.VerificationMethod.QR_LOOKUP,
            outcome="VALID",
        )
        log_audit_event(
            event_type=AuditEventType.VERIFICATION_LOOKUP,
            actor=request.user,
            target_ref=str(transcript.verification_id),
            outcome=AuditOutcome.SUCCESS,
            request=request,
            details=f"Public verification lookup confirmed VALID transcript {transcript.reference_code}.",
        )
        return Response(
            {
                "status": "VALID",
                "transcript_ref": transcript.reference_code,
                "verification_id": str(transcript.verification_id),
                "institution": settings.INSTITUTION_NAME,
                "student_name": transcript.student.user.full_name,
                "matric_number": transcript.student.matric_number,
                "faculty": transcript.student.faculty,
                "department": transcript.student.department,
                "programme": transcript.student.programme,
                "award_class": (
                    transcript.award_class_snapshot
                    or transcript.student.compute_academic_metrics()["standing"]
                )
                if transcript.student.privacy_consent_public_award
                else None,
                "issued_at": transcript.issued_at.strftime("%Y-%m-%dT%H:%M:%SZ")
                if transcript.issued_at
                else None,
                "certificate_subject": transcript.certificate_subject or settings.INSTITUTION_CA_SUBJECT,
                "certificate_issuer": transcript.certificate_issuer or settings.INSTITUTION_CA_ISSUER,
                "message": (
                    "This transcript record is authentic and currently valid. "
                    "Upload the PDF file to verify document-level cryptographic integrity."
                ),
            },
            status=status.HTTP_200_OK,
        )


class VerifyDocumentUploadView(APIView):
    """POST /api/v1/verify/document/ — Public cryptographic & hash verification of uploaded PDF."""

    permission_classes = [AllowAny]
    parser_classes = [MultiPartParser, FormParser]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "verify"

    def post(self, request):
        serializer = DocumentVerifyUploadSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        uploaded = serializer.validated_data["file"]
        raw_verification_id = (serializer.validated_data.get("verification_id") or "").strip().lstrip("#")

        if uploaded.size > settings.MAX_UPLOAD_PDF_BYTES:
            return Response(
                {
                    "status": "INVALID",
                    "verification_id": raw_verification_id or None,
                    "signature_valid": False,
                    "document_hash_match": False,
                    "message": "Uploaded file exceeds the maximum allowed PDF size (10 MB).",
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        pdf_bytes = uploaded.read()

        # Validate PDF magic bytes & structure (never trust file extension alone)
        if not uploaded.name.lower().endswith(".pdf") or not pdf_bytes.startswith(b"%PDF-"):
            _record_verification_log(
                request,
                transcript=None,
                queried_id=raw_verification_id or uploaded.name,
                method=VerificationLog.VerificationMethod.PDF_UPLOAD,
                outcome="INVALID",
            )
            log_audit_event(
                event_type=AuditEventType.VERIFICATION_PDF_UPLOAD,
                actor=request.user,
                target_ref=raw_verification_id or uploaded.name,
                outcome=AuditOutcome.FAILURE,
                request=request,
                details="Uploaded file failed PDF header validation.",
            )
            return Response(
                {
                    "status": "INVALID",
                    "verification_id": raw_verification_id or None,
                    "signature_valid": False,
                    "document_hash_match": False,
                    "message": "Submitted file is not a valid PDF document.",
                },
                status=status.HTTP_200_OK,
            )

        # Resolve transcript record by verification_id / reference_code (if provided) or by SHA-256 fingerprint
        transcript = None
        if raw_verification_id:
            transcript = (
                TranscriptRequest.objects.select_related("student__user")
                .filter(
                    Q(verification_id__iexact=raw_verification_id)
                    | Q(reference_code__iexact=raw_verification_id)
                )
                .first()
            )

        prelim = verify_uploaded_pdf(pdf_bytes, expected_sha256=transcript.sha256_hash if transcript else None)

        if transcript is None:
            transcript = (
                TranscriptRequest.objects.select_related("student__user")
                .filter(sha256_hash=prelim["sha256_hash"])
                .first()
            )
            if transcript is not None:
                prelim = verify_uploaded_pdf(pdf_bytes, expected_sha256=transcript.sha256_hash)

        if transcript is None or not prelim["document_hash_match"] or not prelim["signature_valid"]:
            _record_verification_log(
                request,
                transcript=transcript,
                queried_id=raw_verification_id or prelim["sha256_hash"][:16],
                method=VerificationLog.VerificationMethod.PDF_UPLOAD,
                outcome="INVALID",
            )
            log_audit_event(
                event_type=AuditEventType.VERIFICATION_PDF_UPLOAD,
                actor=request.user,
                target_ref=raw_verification_id or prelim["sha256_hash"][:16],
                outcome=AuditOutcome.FAILURE,
                request=request,
                details="Uploaded PDF failed cryptographic signature or SHA-256 integrity verification.",
            )
            return Response(
                {
                    "status": "INVALID",
                    "verification_id": str(transcript.verification_id) if (transcript and transcript.verification_id) else (raw_verification_id or None),
                    "signature_valid": bool(prelim["signature_valid"]),
                    "document_hash_match": bool(prelim["document_hash_match"]),
                    "message": (
                        "Cryptographic signature validation failed or document content "
                        "does not match the official issued artefact."
                    ),
                },
                status=status.HTTP_200_OK,
            )

        if transcript.status == TranscriptStatus.REVOKED:
            _record_verification_log(
                request,
                transcript=transcript,
                queried_id=str(transcript.verification_id),
                method=VerificationLog.VerificationMethod.PDF_UPLOAD,
                outcome="REVOKED",
            )
            log_audit_event(
                event_type=AuditEventType.VERIFICATION_PDF_UPLOAD,
                actor=request.user,
                target_ref=str(transcript.verification_id),
                outcome=AuditOutcome.WARNING,
                request=request,
                details=f"Uploaded PDF matched REVOKED transcript {transcript.reference_code}.",
            )
            return Response(
                {
                    "status": "REVOKED",
                    "transcript_ref": transcript.reference_code,
                    "verification_id": str(transcript.verification_id),
                    "institution": settings.INSTITUTION_NAME,
                    "student_name": transcript.student.user.full_name,
                    "matric_number": transcript.student.matric_number,
                    "faculty": transcript.student.faculty,
                    "department": transcript.student.department,
                    "programme": transcript.student.programme,
                    "award_class": (
                        transcript.award_class_snapshot
                        or transcript.student.compute_academic_metrics()["standing"]
                    )
                    if transcript.student.privacy_consent_public_award
                    else None,
                    "issued_at": transcript.issued_at.strftime("%Y-%m-%dT%H:%M:%SZ")
                    if transcript.issued_at
                    else None,
                    "revoked_at": transcript.revoked_at.strftime("%Y-%m-%dT%H:%M:%SZ")
                    if transcript.revoked_at
                    else None,
                    "revocation_reason": transcript.revocation_reason,
                    "signature_valid": True,
                    "document_hash_match": True,
                    "certificate_subject": transcript.certificate_subject or prelim["certificate_subject"],
                    "certificate_issuer": transcript.certificate_issuer or prelim["certificate_issuer"],
                    "message": "This transcript matches an issued document that has since been officially revoked.",
                },
                status=status.HTTP_200_OK,
            )

        if transcript.status != TranscriptStatus.ISSUED:
            _record_verification_log(
                request,
                transcript=transcript,
                queried_id=str(transcript.verification_id),
                method=VerificationLog.VerificationMethod.PDF_UPLOAD,
                outcome="PENDING",
            )
            return Response(
                {
                    "status": "PENDING",
                    "verification_id": str(transcript.verification_id),
                    "message": "A matching record exists but has not completed official issuance.",
                },
                status=status.HTTP_200_OK,
            )

        _record_verification_log(
            request,
            transcript=transcript,
            queried_id=str(transcript.verification_id),
            method=VerificationLog.VerificationMethod.PDF_UPLOAD,
            outcome="VALID",
        )
        log_audit_event(
            event_type=AuditEventType.VERIFICATION_PDF_UPLOAD,
            actor=request.user,
            target_ref=str(transcript.verification_id),
            outcome=AuditOutcome.SUCCESS,
            request=request,
            details=f"Uploaded PDF matched SHA-256 fingerprint and institutional signature for {transcript.reference_code}.",
        )
        return Response(
            {
                "status": "VALID",
                "transcript_ref": transcript.reference_code,
                "verification_id": str(transcript.verification_id),
                "institution": settings.INSTITUTION_NAME,
                "student_name": transcript.student.user.full_name,
                "matric_number": transcript.student.matric_number,
                "faculty": transcript.student.faculty,
                "department": transcript.student.department,
                "programme": transcript.student.programme,
                "award_class": (
                    transcript.award_class_snapshot
                    or transcript.student.compute_academic_metrics()["standing"]
                )
                if transcript.student.privacy_consent_public_award
                else None,
                "issued_at": transcript.issued_at.strftime("%Y-%m-%dT%H:%M:%SZ")
                if transcript.issued_at
                else None,
                "signature_valid": True,
                "document_hash_match": True,
                "certificate_subject": transcript.certificate_subject or prelim["certificate_subject"],
                "certificate_issuer": transcript.certificate_issuer or prelim["certificate_issuer"],
                "message": (
                    "This transcript is authentic and currently valid. "
                    "Embedded digital signature and SHA-256 fingerprint verified."
                ),
            },
            status=status.HTTP_200_OK,
        )


class SystemOverviewView(APIView):
    """GET /api/v1/admin/overview/ — Real-time PostgreSQL institutional governance metrics."""

    permission_classes = [IsOverviewViewer]

    def get(self, request):
        since_24h = timezone.now() - timedelta(hours=24)

        pending_statuses = [
            TranscriptStatus.SUBMITTED,
            TranscriptStatus.UNDER_REVIEW,
            TranscriptStatus.ACADEMIC_VERIFICATION,
        ]
        verifications_24h = VerificationLog.objects.filter(timestamp__gte=since_24h).count()
        security_alerts_open = AuditEvent.objects.filter(
            outcome=AuditOutcome.FAILURE,
            timestamp__gte=since_24h,
        ).count()

        active_key = CryptographicKey.objects.filter(
            status__in=[
                CryptographicKey.KeyStatus.ACTIVE,
                CryptographicKey.KeyStatus.ROTATION_DUE,
            ]
        ).first()
        key_status = active_key.status if active_key else get_signing_key_status()

        return Response(
            {
                "total_users": User.objects.count(),
                "total_students": StudentProfile.objects.count(),
                "pending_requests": TranscriptRequest.objects.filter(status__in=pending_statuses).count(),
                "approved_transcripts": TranscriptRequest.objects.filter(
                    status=TranscriptStatus.APPROVED
                ).count(),
                "issued_transcripts": TranscriptRequest.objects.filter(
                    status=TranscriptStatus.ISSUED
                ).count(),
                "revoked_transcripts": TranscriptRequest.objects.filter(
                    status=TranscriptStatus.REVOKED
                ).count(),
                "verifications_24h": verifications_24h,
                "security_alerts_open": security_alerts_open,
                "signing_key_status": key_status,
                "service_health": "HEALTHY" if key_status == "ACTIVE" else "DEGRADED",
                "key_storage_status": "ONLINE" if key_status == "ACTIVE" else "OFFLINE",
            }
        )
