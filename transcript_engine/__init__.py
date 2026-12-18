"""
Team 3 Transcript Security Engine (`transcript_engine/`).

Provides:
- `generate_transcript_pdf(payload)` via ReportLab + embedded QR code
- `sign_transcript_pdf(pdf_bytes, metadata)` via pyHanko PAdES + RSA-3072 X.509
- `verify_transcript_pdf(pdf_bytes, expected_hash=None)` via pyHanko signature & ByteRange validation
- `get_signing_key_status()` / `get_active_certificate_metadata()` / `run_key_self_test()`
"""

from transcript_engine.digital_signatures import (
    get_active_certificate_metadata,
    get_signing_key_status,
    run_key_self_test,
    sign_transcript_pdf,
    verify_transcript_pdf,
)
from transcript_engine.pdf_generation import generate_transcript_pdf
from transcript_engine.qr_verification import generate_qr_png_bytes

__all__ = [
    "generate_qr_png_bytes",
    "generate_transcript_pdf",
    "get_active_certificate_metadata",
    "get_signing_key_status",
    "run_key_self_test",
    "sign_transcript_pdf",
    "verify_transcript_pdf",
]
