# Team 2 ↔ Team 3 Integration Contract (`backend/` ↔ `transcript_engine/`)

Team 2 (`backend/`) owns the central PostgreSQL database, academic records, approval workflow, and REST APIs.  
Team 3 (`transcript_engine/`) owns ReportLab PDF generation, pyHanko PAdES signing, QR code generation, and cryptographic PDF validation.

## Discovery Mechanism

`backend/config/settings.py` adds the repository root to `sys.path`, and `backend/transcripts/engine_adapter.py` imports `transcript_engine` from the repository root (`tamperproof-digital-transcript/transcript_engine/`).

---

## Required Python Interface (`transcript_engine/__init__.py`)

### 1. `generate_transcript_pdf(payload: dict) -> bytes`
Receives the canonical approved academic snapshot assembled by Team 2:

```json
{
  "institution": "University Registry",
  "reference_code": "TRX-2026-0001",
  "version": 1,
  "verification_id": "8f72a91c-4d3e-4b9a-9c12-71a0e8b34f11",
  "verification_url": "http://localhost:5173/verify/8f72a91c-4d3e-4b9a-9c12-71a0e8b34f11",
  "student": {
    "id": "uuid",
    "full_name": "Tunde Balogun",
    "matric_number": "CSC/2022/0418",
    "faculty": "Computing & Engineering",
    "department": "Computer Science",
    "programme": "B.Sc. Computer Science",
    "admission_year": 2022,
    "graduation_year": 2026,
    "gpa": 4.52,
    "cgpa": 4.42,
    "gpa_scale": 5.0,
    "total_credits": 148,
    "standing": "First Class Honours"
  },
  "recipient": {
    "name": "Graduate Admissions Office",
    "organization": "University of Manchester",
    "email": "admissions@manchester.ac.uk",
    "purpose": "Postgraduate Admission"
  },
  "courses": [
    {
      "session": "2025/2026",
      "semester": "First",
      "course_code": "SWE 401",
      "course_title": "Software Design & Architecture",
      "credit_unit": 3,
      "score": 78,
      "grade": "A",
      "grade_point": 5.0
    }
  ],
  "generated_at": "2026-12-16T12:00:00Z"
}
```

Returns raw unsigned PDF bytes with the embedded QR code pointing to `payload["verification_url"]`.

### 2. `sign_transcript_pdf(pdf_bytes: bytes, metadata: dict) -> dict`
Applies a PAdES digital signature using Team 3's protected institutional signing key and returns:

```python
{
    "signed_pdf": bytes,          # Final PAdES-signed PDF bytes
    "sha256_hash": str,           # 64-char hex SHA-256 digest of signed_pdf
    "certificate_serial": str,    # Institutional signing certificate serial
    "certificate_subject": str,   # e.g. "CN=University Transcript Authority"
    "certificate_issuer": str,    # e.g. "CN=University Institutional Root CA"
}
```

### 3. `verify_transcript_pdf(pdf_bytes: bytes, expected_hash: str | None = None) -> dict`
Validates the embedded PAdES signature, certificate trust chain, and optional SHA-256 fingerprint:

```python
{
    "signature_valid": bool,
    "document_hash_match": bool,
    "sha256_hash": str,
    "certificate_subject": str | None,
    "certificate_issuer": str | None,
}
```

### 4. `get_signing_key_status() -> str`
Returns `"ACTIVE"`, `"ROTATION_DUE"`, or `"UNAVAILABLE"` for `/api/v1/admin/overview/`.

---

## Security & Ownership Rules

- **Private keys:** Never store production private keys in PostgreSQL (`CryptographicKey` stores public-key and certificate metadata only) or commit keys to GitHub.
- **Database ownership:** Team 3 reads/writes transcript data through Team 2's backend interfaces rather than creating a separate academic database.
- **Temporary fallback:** Until Team 3's `transcript_engine/` is merged, `backend/transcripts/engine_adapter.py` uses a minimal PDF 1.4 + SHA-256 fallback so Team 1 and Team 2 can run end-to-end tests.
