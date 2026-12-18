"""PAdES-compatible PDF digital signing and verification powered by pyHanko."""

import hashlib
from io import BytesIO
from typing import Any, Optional

from asn1crypto import x509 as asn1_x509
from pyhanko.pdf_utils.incremental_writer import IncrementalPdfFileWriter
from pyhanko.pdf_utils.reader import PdfFileReader
from pyhanko.sign import signers
from pyhanko.sign.validation import validate_pdf_signature
from pyhanko_certvalidator import ValidationContext

from .key_manager import ensure_signing_materials, get_active_certificate_metadata, load_certificate


def _load_asn1_cert(cert_bytes: bytes) -> asn1_x509.Certificate:
    from asn1crypto import pem

    if pem.detect(cert_bytes):
        _, _, der_bytes = pem.unarmor(cert_bytes)
    else:
        der_bytes = cert_bytes
    return asn1_x509.Certificate.load(der_bytes)


def sign_transcript_pdf(pdf_bytes: bytes, metadata: Optional[dict[str, Any]] = None) -> dict[str, Any]:
    """
    Apply a PAdES-compatible cryptographic digital signature to `pdf_bytes`.

    Returns:
      {
        "signed_pdf": bytes,
        "sha256_hash": str,
        "certificate_serial": str,
        "certificate_subject": str,
        "certificate_issuer": str,
      }
    """
    metadata = metadata or {}
    key_path, cert_path, passphrase = ensure_signing_materials()

    signer = signers.SimpleSigner.load(
        str(key_path),
        str(cert_path),
        ca_chain_files=[str(cert_path)],
        key_passphrase=passphrase,
    )

    ref_code = metadata.get("reference_code", "TRANSCRIPT")
    verification_id = metadata.get("verification_id", "")

    writer = IncrementalPdfFileWriter(BytesIO(pdf_bytes))
    out = BytesIO()
    pdf_signer = signers.PdfSigner(
        signers.PdfSignatureMetadata(
            field_name="VeriTranscriptSeal",
            md_algorithm="sha256",
            reason=f"Official University Transcript Issuance ({ref_code})",
            location=metadata.get("institution", "Office of the Registrar"),
            name="University Academic Registry",
            contact_info=str(verification_id),
        ),
        signer=signer,
    )
    pdf_signer.sign_pdf(writer, output=out)
    signed_bytes = out.getvalue()

    cert_meta = get_active_certificate_metadata()
    return {
        "signed_pdf": signed_bytes,
        "sha256_hash": hashlib.sha256(signed_bytes).hexdigest(),
        "certificate_serial": cert_meta["serial"],
        "certificate_subject": cert_meta["subject"],
        "certificate_issuer": cert_meta["issuer"],
    }


def verify_transcript_pdf(
    pdf_bytes: bytes,
    expected_hash: Optional[str] = None,
) -> dict[str, Any]:
    """
    Validate embedded PAdES digital signature(s) and ByteRange integrity on `pdf_bytes`.

    Returns:
      {
        "signature_valid": bool,
        "document_hash_match": bool,
        "sha256_hash": str,
        "certificate_subject": str | None,
        "certificate_issuer": str | None,
      }
    """
    computed_hash = hashlib.sha256(pdf_bytes).hexdigest()
    hash_match = bool(expected_hash and computed_hash == expected_hash)

    try:
        _, cert_path, _ = ensure_signing_materials()
        trust_root = _load_asn1_cert(cert_path.read_bytes())
        vc = ValidationContext(trust_roots=[trust_root], allow_fetching=False)

        reader = PdfFileReader(BytesIO(pdf_bytes), strict=False)
        embedded_sigs = list(reader.embedded_signatures)
        if not embedded_sigs:
            return {
                "signature_valid": False,
                "document_hash_match": hash_match,
                "sha256_hash": computed_hash,
                "certificate_subject": None,
                "certificate_issuer": None,
            }

        sig = embedded_sigs[-1]
        status = validate_pdf_signature(sig, vc)
        # Signature must be intact (covers document bytes without unauthorized post-sign changes)
        # and cryptographically valid.
        sig_ok = bool(status.bottom_line and status.intact and status.valid)

        cert = load_certificate()
        return {
            "signature_valid": sig_ok,
            "document_hash_match": hash_match if expected_hash else sig_ok,
            "sha256_hash": computed_hash,
            "certificate_subject": cert.subject.rfc4514_string() if sig_ok else None,
            "certificate_issuer": cert.issuer.rfc4514_string() if sig_ok else None,
        }
    except Exception:
        return {
            "signature_valid": False,
            "document_hash_match": hash_match,
            "sha256_hash": computed_hash,
            "certificate_subject": None,
            "certificate_issuer": None,
        }


def run_key_self_test() -> bool:
    """Sign and validate a tiny in-memory probe PDF to verify key & PAdES health."""
    from transcript_engine.pdf_generation import generate_transcript_pdf

    probe = generate_transcript_pdf(
        {
            "institution": "University Key Self-Test",
            "reference_code": "KEY-TEST",
            "version": 1,
            "verification_id": "00000000-0000-0000-0000-000000000000",
            "verification_url": "https://verify.local/00000000-0000-0000-0000-000000000000",
            "student": {"full_name": "Self Test", "matric_number": "TEST/000", "cgpa": 5.0, "gpa_scale": 5.0},
            "courses": [],
        }
    )
    signed = sign_transcript_pdf(probe, {"reference_code": "KEY-TEST"})
    res = verify_transcript_pdf(signed["signed_pdf"], expected_hash=signed["sha256_hash"])
    return bool(res["signature_valid"] and res["document_hash_match"])
