"""Serializers for AuditEvent records."""

from rest_framework import serializers

from audit.models import AuditEvent


class AuditEventSerializer(serializers.ModelSerializer):
    id = serializers.CharField(read_only=True)

    class Meta:
        model = AuditEvent
        fields = [
            "id",
            "sequence",
            "event_type",
            "actor_name",
            "actor_role",
            "target_ref",
            "outcome",
            "ip_address",
            "user_agent",
            "metadata",
            "chain_hash",
            "timestamp",
            "details",
        ]
        read_only_fields = fields
