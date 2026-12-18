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
    """GET /api/v1/audit/?event_type=... — Read-only audit trail for Auditors & Super Admins."""

    permission_classes = [IsAuditViewer]

    def get(self, request):
        queryset = AuditEvent.objects.all()
        event_type = request.query_params.get("event_type")
        if event_type and event_type.upper() != "ALL":
            queryset = queryset.filter(event_type=event_type.upper())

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
