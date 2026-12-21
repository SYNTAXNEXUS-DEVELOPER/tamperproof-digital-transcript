"""Read-only API views for tamper-evident audit logs."""

from django.utils import timezone
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsAuditViewer
from audit.models import AuditEvent
from audit.serializers import AuditEventSerializer
from audit.services import verify_audit_chain


def _build_chain_payload():
    is_valid, total_events, broken_sequence = verify_audit_chain()
    return {
        "valid": is_valid,
        "intact": is_valid,
        "total_events": total_events,
        "anomalies": 0 if is_valid else 1,
        "broken_at_sequence": broken_sequence,
        "first_broken_sequence": broken_sequence,
        "checked_at": timezone.now().isoformat(),
    }


class AuditEventListView(APIView):
    """GET /api/v1/audit/?event_type=...&user=...&target=...&outcome=...&date_from=...&date_to=... — Read-only audit trail."""

    permission_classes = [IsAuditViewer]

    def get(self, request):
        from django.db.models import Q

        queryset = AuditEvent.objects.all()
        event_type = (request.query_params.get("event_type") or "").strip()
        if event_type and event_type.upper() != "ALL":
            queryset = queryset.filter(event_type=event_type.upper())

        user_q = (request.query_params.get("user") or "").strip()
        if user_q:
            queryset = queryset.filter(
                Q(actor_name__icontains=user_q) | Q(actor__email__icontains=user_q)
            )

        target_q = (request.query_params.get("target") or "").strip()
        if target_q:
            queryset = queryset.filter(target_ref__icontains=target_q)

        outcome = (request.query_params.get("outcome") or "").strip()
        if outcome and outcome.upper() != "ALL":
            queryset = queryset.filter(outcome=outcome.upper())

        date_from = (request.query_params.get("date_from") or "").strip()
        if date_from:
            queryset = queryset.filter(timestamp__date__gte=date_from)

        date_to = (request.query_params.get("date_to") or "").strip()
        if date_to:
            queryset = queryset.filter(timestamp__date__lte=date_to)

        serializer = AuditEventSerializer(queryset, many=True)
        return Response(serializer.data)


class AuditChainVerifyView(APIView):
    """GET / POST /api/v1/audit/verify-chain/ — Cryptographically verify audit log hash chain."""

    permission_classes = [IsAuditViewer]

    def get(self, request):
        return Response(_build_chain_payload())

    def post(self, request):
        return Response(_build_chain_payload())


class AuditIntegrityView(APIView):
    """GET /api/v1/audit/integrity/ — Latest hash-chain integrity status."""

    permission_classes = [IsAuditViewer]

    def get(self, request):
        return Response(_build_chain_payload())
