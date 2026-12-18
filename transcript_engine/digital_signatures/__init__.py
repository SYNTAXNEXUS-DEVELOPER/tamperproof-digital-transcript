"""Digital signature & key management utilities for PAdES PDF transcripts."""

from .key_manager import (
    ensure_signing_materials,
    get_active_certificate_metadata,
    get_signing_key_status,
)
from .signer import run_key_self_test, sign_transcript_pdf, verify_transcript_pdf

__all__ = [
    "ensure_signing_materials",
    "get_active_certificate_metadata",
    "get_signing_key_status",
    "run_key_self_test",
    "sign_transcript_pdf",
    "verify_transcript_pdf",
]
