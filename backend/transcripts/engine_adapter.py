"""
Integration adapter between the Django backend and `transcript_engine/`.

Signing fails closed: if the engine or its signing key is unavailable,
`generate_and_sign_transcript` raises `SigningUnavailableError` and no
unsigned PDF is ever issued. The minimal fallback PDF is only used for
drafts, and those drafts are clearly marked DRAFT with no official
signature or tamper-evident wording and no verification ID.
"""

from dataclasses import dataclass
import hashlib
import importlib
from typing import Any, Optional

from django.conf import settings
from django.utils import timezone


class SigningUnavailableError(RuntimeError):
    """Raised when a transcript cannot be signed. Issuance must stop."""


@dataclass
class SignedArtefact:
    pdf_bytes: bytes
    verification_id: str
    sha256_hash: str
    certificate_serial: str
    certificate_subject: str
    certificate_issuer: str
    engine_mode: str  # always "transcript_engine" for a signed artefact


def _load_team3_engine():
    try:
        return importlib.import_module("transcript_engine")
    except Exception:
        return None


def _escape_pdf_text(text: str) -> str:
    return (
        str(text)
        .replace("\\", "\\\\")
        .replace("(", "\\(")
        .replace(")", "\\)")
        .encode("latin-1", "replace")
        .decode("latin-1")
    )


def _build_minimal_pdf(lines: list[str]) -> bytes:
    """Build a standards-compliant minimal PDF 1.4 document with zero external dependencies."""
    content_ops = ["BT", "/F1 11 Tf", "50 760 Td", "15 TL"]
    for idx, line in enumerate(lines):
        escaped = _escape_pdf_text(line)
        if idx == 0:
            content_ops.append(f"({escaped}) Tj")
        else:
            content_ops.append(f"T* ({escaped}) Tj")
    content_ops.append("ET")
    stream_bytes = ("\n".join(content_ops) + "\n").encode("latin-1")

    objects = [
        b"1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
        b"2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
        (
            b"3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] "
            b"/Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>\nendobj\n"
        ),
        b"4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n",
        (
            f"5 0 obj\n<< /Length {len(stream_bytes)} >>\nstream\n".encode("latin-1")
            + stream_bytes
            + b"endstream\nendobj\n"
        ),
    ]

    output = bytearray(b"%PDF-1.4\n%\xe2\xe3\xcf\xd3\n")
    offsets = [0]
    for obj in objects:
        offsets.append(len(output))
        output.extend(obj)

    xref_pos = len(output)
    output.extend(f"xref\n0 {len(objects) + 1}\n".encode("latin-1"))
    output.extend(b"0000000000 65535 f \n")
    for offset in offsets[1:]:
        output.extend(f"{offset:010d} 00000 n \n".encode("latin-1"))

    trailer = (
        f"trailer\n<< /Size {len(objects) + 1} /Root 1 0 R >>\n"
        f"startxref\n{xref_pos}\n%%EOF\n"
    )
    output.extend(trailer.encode("latin-1"))
    return bytes(output)


def build_transcript_payload(
    transcript_request, verification_id: str, is_draft: bool = False
) -> dict[str, Any]:
    """Assemble the canonical JSON payload shared with Team 3's `transcript_engine/`."""
    student = transcript_request.student
    metrics = student.compute_academic_metrics()
    approved_results = (
        student.results.filter(approved=True)
        .select_related("course", "semester__session")
        .order_by("semester__session__name", "semester__name", "course__course_code")
    )

    courses_payload = [
        {
            "session": r.semester.session.name,
            "semester": r.semester.name,
            "course_code": r.course.course_code,
            "course_title": r.course.course_title,
            "credit_unit": r.course.credit_unit,
            "score": r.score,
            "grade": r.grade,
            "grade_point": r.grade_point,
        }
        for r in approved_results
    ]

    return {
        "institution": settings.INSTITUTION_NAME,
        "reference_code": transcript_request.reference_code,
        "version": transcript_request.version,
        "verification_id": str(verification_id),
        "verification_url": f"{settings.PUBLIC_VERIFICATION_BASE_URL}/{verification_id}",
        "student": {
            "id": str(student.id),
            "full_name": student.user.full_name,
            "matric_number": student.matric_number,
            "faculty": student.faculty,
            "department": student.department,
            "programme": student.programme,
            "admission_year": student.admission_year,
            "graduation_year": student.graduation_year,
            "gpa": metrics["gpa"],
            "cgpa": metrics["cgpa"],
            "gpa_scale": student.gpa_scale,
            "total_credits": metrics["total_credits"],
            "standing": metrics["standing"],
        },
        "recipient": {
            "name": transcript_request.recipient_name,
            "organization": transcript_request.recipient_organization,
            "email": transcript_request.recipient_email,
            "purpose": transcript_request.purpose,
        },
        "courses": courses_payload,
        "generated_at": timezone.now().strftime("%Y-%m-%dT%H:%M:%SZ"),
        "is_draft": is_draft,
        "document_status": "DRAFT" if is_draft else "OFFICIAL",
    }


def generate_draft_pdf(transcript_request, verification_id: str) -> bytes:
    """Generate an unsigned draft PDF, clearly marked DRAFT.

    The draft carries no verification ID, no QR code, and no official
    signature or tamper-evident wording. The minimal fallback PDF is
    acceptable here because a draft is not an issued document.
    """
    payload = build_transcript_payload(transcript_request, verification_id, is_draft=True)
    engine = _load_team3_engine()
    if engine is not None and callable(getattr(engine, "generate_transcript_pdf", None)):
        return engine.generate_transcript_pdf(payload)

    student = payload["student"]
    lines = [
        "DRAFT - NOT FOR OFFICIAL USE",
        f"{payload['institution']} - DRAFT ACADEMIC TRANSCRIPT",
        "DRAFT: This document is not signed and has not been issued.",
        f"Reference: {payload['reference_code']} (v{payload['version']})",
        f"Student: {student['full_name']} | Matric No: {student['matric_number']}",
        f"Faculty: {student['faculty']} | Department: {student['department']}",
        f"Programme: {student['programme']}",
        f"CGPA: {student['cgpa']:.2f} / {student['gpa_scale']:.2f} ({student['standing']})",
        "------------------------------------------------------------------",
        "Approved Course Results:",
    ]
    for c in payload["courses"][:28]:
        lines.append(
            f"  {c['session']} {c['semester']} | {c['course_code']} | "
            f"{c['course_title'][:32]} | {c['credit_unit']}u | {c['score']} ({c['grade']})"
        )
    if not payload["courses"]:
        lines.append("  No approved course results recorded.")
    lines.append("DRAFT - NOT FOR OFFICIAL USE")
    return _build_minimal_pdf(lines)


def generate_and_sign_transcript(transcript_request) -> SignedArtefact:
    """Generate the official PDF and sign it with the transcript engine.

    Fails closed with SigningUnavailableError if the engine, its signing
    functions, or the signing key are unavailable, or if the result does
    not look like a signed PDF. There is no unsigned fallback for
    issuance.
    """
    from transcripts.models import TranscriptRequest

    verification_id = transcript_request.verification_id or TranscriptRequest.generate_verification_id()
    payload = build_transcript_payload(transcript_request, verification_id, is_draft=False)
    engine = _load_team3_engine()

    if (
        engine is None
        or not callable(getattr(engine, "generate_transcript_pdf", None))
        or not callable(getattr(engine, "sign_transcript_pdf", None))
    ):
        raise SigningUnavailableError(
            "Transcript signing engine is unavailable. No transcript was issued."
        )

    try:
        draft_bytes = engine.generate_transcript_pdf(payload)
        signed = engine.sign_transcript_pdf(draft_bytes, payload)
    except SigningUnavailableError:
        raise
    except Exception as exc:
        raise SigningUnavailableError(
            "Transcript signing failed, possibly because the signing key is "
            "unavailable. No transcript was issued."
        ) from exc

    pdf_bytes = signed.get("signed_pdf") if isinstance(signed, dict) else None
    certificate_serial = signed.get("certificate_serial", "") if isinstance(signed, dict) else ""
    if (
        not pdf_bytes
        or not pdf_bytes.startswith(b"%PDF-")
        or b"/ByteRange" not in pdf_bytes
        or not certificate_serial
    ):
        raise SigningUnavailableError(
            "Signing engine did not return a signed PDF. No transcript was issued."
        )

    return SignedArtefact(
        pdf_bytes=pdf_bytes,
        verification_id=verification_id,
        sha256_hash=signed.get("sha256_hash") or hashlib.sha256(pdf_bytes).hexdigest(),
        certificate_serial=certificate_serial,
        certificate_subject=signed.get("certificate_subject", settings.INSTITUTION_CA_SUBJECT),
        certificate_issuer=signed.get("certificate_issuer", settings.INSTITUTION_CA_ISSUER),
        engine_mode="transcript_engine",
    )


def verify_uploaded_pdf(
    pdf_bytes: bytes,
    expected_sha256: Optional[str] = None,
) -> dict[str, Any]:
    """
    Verify an uploaded PDF document using the transcript engine.

    Without the engine there is no signature check, so signature_valid is
    False and the document must not be treated as verified. The SHA-256
    hash match is still reported for information.
    """
    is_pdf = pdf_bytes.startswith(b"%PDF-")
    computed_hash = hashlib.sha256(pdf_bytes).hexdigest()

    if not is_pdf:
        return {
            "is_pdf": False,
            "sha256_hash": computed_hash,
            "signature_valid": False,
            "document_hash_match": False,
            "certificate_subject": None,
            "certificate_issuer": None,
        }

    engine = _load_team3_engine()
    if engine is not None and callable(getattr(engine, "verify_transcript_pdf", None)):
        result = engine.verify_transcript_pdf(pdf_bytes, expected_hash=expected_sha256)
        return {
            "is_pdf": True,
            "sha256_hash": result.get("sha256_hash", computed_hash),
            "signature_valid": bool(result.get("signature_valid", False)),
            "document_hash_match": bool(
                result.get(
                    "document_hash_match",
                    bool(expected_sha256 and computed_hash == expected_sha256),
                )
            ),
            "certificate_subject": result.get("certificate_subject"),
            "certificate_issuer": result.get("certificate_issuer"),
        }

    hash_match = bool(expected_sha256 and computed_hash == expected_sha256)
    return {
        "is_pdf": True,
        "sha256_hash": computed_hash,
        "signature_valid": False,
        "document_hash_match": hash_match,
        "certificate_subject": None,
        "certificate_issuer": None,
    }


def get_signing_key_status() -> str:
    """Return signing key health status ('ACTIVE' | 'ROTATION_DUE' | 'UNAVAILABLE').

    Fails closed: a missing engine or key reports UNAVAILABLE, never ACTIVE.
    """
    engine = _load_team3_engine()
    if engine is not None and callable(getattr(engine, "get_signing_key_status", None)):
        try:
            status_val = engine.get_signing_key_status()
        except Exception:
            return "UNAVAILABLE"
        if status_val in {"ACTIVE", "ROTATION_DUE", "UNAVAILABLE"}:
            return status_val
    return "UNAVAILABLE"
