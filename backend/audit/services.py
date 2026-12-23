"""Services for recording and verifying tamper-evident hash-chained audit logs."""

import ipaddress
from typing import Optional, Tuple

from django.db import transaction
from django.utils import timezone

from audit.models import AuditEvent, AuditOutcome, GENESIS_HASH


def _parse_valid_ip(candidate: Optional[str]) -> Optional[str]:
    if not candidate:
        return None
    try:
        return str(ipaddress.ip_address(candidate.strip()))
    except ValueError:
        return None


def extract_client_ip(request) -> Optional[str]:
    """Extract and validate client IP address safely from a Django/DRF request."""
    if request is None:
        return None
    forwarded = request.META.get("HTTP_X_FORWARDED_FOR")
    if forwarded:
        valid = _parse_valid_ip(forwarded.split(",")[0])
        if valid:
            return valid
    return _parse_valid_ip(request.META.get("REMOTE_ADDR"))


@transaction.atomic
def log_audit_event(
    *,
    event_type: str,
    target_ref: str,
    details: str = "",
    actor=None,
    actor_name: Optional[str] = None,
    actor_role: Optional[str] = None,
    outcome: str = AuditOutcome.SUCCESS,
    request=None,
    ip_address: Optional[str] = None,
    metadata: Optional[dict] = None,
) -> AuditEvent:
    """Append a new hash-chained AuditEvent safely inside a transaction."""
    last_event = (
        AuditEvent.objects.select_for_update()
        .order_by("-sequence")
        .first()
    )
    next_sequence = (last_event.sequence + 1) if last_event else 1
    prev_hash = last_event.chain_hash if last_event else GENESIS_HASH

    resolved_actor = actor if (actor is not None and getattr(actor, "is_authenticated", False)) else None
    resolved_name = actor_name or (resolved_actor.full_name if resolved_actor else "External Verifier")
    resolved_role = actor_role or (resolved_actor.role if resolved_actor else "PUBLIC")
    resolved_ip = ip_address or extract_client_ip(request)
    resolved_ua = ((request.META.get("HTTP_USER_AGENT") or "")[:255]) if request is not None else ""

    event = AuditEvent(
        sequence=next_sequence,
        event_type=event_type,
        actor=resolved_actor,
        actor_name=resolved_name,
        actor_role=resolved_role,
        target_ref=str(target_ref),
        outcome=outcome,
        ip_address=resolved_ip,
        user_agent=resolved_ua,
        metadata=metadata or {},
        previous_hash=prev_hash,
        timestamp=timezone.now(),
        details=details,
    )
    event.chain_hash = event.compute_chain_hash()
    event.save()
    return event


def verify_audit_chain() -> Tuple[bool, int, Optional[int]]:
    """
    Verify integrity of the entire AuditEvent hash chain.

    Returns:
        (is_valid, total_events, broken_at_sequence)
    """
    events = AuditEvent.objects.order_by("sequence")
    expected_prev = GENESIS_HASH
    count = 0

    for event in events:
        count += 1
        if event.previous_hash != expected_prev:
            return False, count, event.sequence
        if event.chain_hash != event.compute_chain_hash():
            return False, count, event.sequence
        expected_prev = event.chain_hash

    return True, count, None
