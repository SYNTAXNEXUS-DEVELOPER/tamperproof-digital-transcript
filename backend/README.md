# VeriTranscript Backend (`Team 2`)

Django REST Framework + PostgreSQL backend for the **Tamper-Proof Digital Transcript System**, implementing all institutional APIs, RBAC, TOTP MFA, GPA/CGPA computation, transcript workflow governance, tamper-evident hash-chained audit logs, and a pluggable integration boundary for Team 3's `transcript_engine/`.

## Architecture & Apps

```text
backend/
├── config/          # Django settings (PostgreSQL primary), URLs (/api/v1/), OpenAPI schema
├── accounts/        # Custom User (UUID), 6 RBAC roles, JWT + TOTP MFA, password reset, user admin
├── academics/       # AcademicSession, Semester, Course, StudentProfile, StudentResult, 5.0 GPA/CGPA
├── audit/           # Immutable SHA-256 hash-chained AuditEvent log + chain verification
├── transcripts/     # TranscriptRequest lifecycle, Team 3 engine_adapter, PDF download, public verify, overview
├── tests/           # Automated API, RBAC, MFA, lifecycle, tamper-detection, and hash-chain tests
├── .env.example
├── requirements.txt
└── manage.py
```

## Setup & Running (PostgreSQL)

1. **Create and activate a Python 3.12 virtual environment:**
   ```bash
   cd backend
   python -m venv .venv
   # Windows PowerShell:
   .venv\Scripts\Activate.ps1
   # macOS / Linux:
   source .venv/bin/activate
   pip install -r requirements.txt
   ```

2. **Configure environment variables:**
   ```bash
   cp .env.example .env
   ```
   Ensure PostgreSQL is running and configured in `.env` (`DB_ENGINE=postgresql`, `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_HOST`, `POSTGRES_PORT`).
   *(For isolated local development/testing without PostgreSQL, set `DB_ENGINE=sqlite` in `.env`.)*

3. **Apply migrations and seed institutional demo accounts:**
   ```bash
   python manage.py migrate
   python manage.py seed_demo_data
   ```

4. **Run the API server:**
   ```bash
   python manage.py runserver 0.0.0.0:8000
   ```
   - API base URL: `http://localhost:8000/api/v1/`
   - OpenAPI schema: `http://localhost:8000/api/schema/`
   - Swagger UI docs: `http://localhost:8000/api/docs/`

## API Contract (Aligned with Team 1 `frontend/src/api/services.ts`)

| Domain | Endpoint | Method | Access |
|---|---|---|---|
| Auth | `/api/v1/auth/login/` | POST | Public |
| Auth | `/api/v1/auth/mfa/verify/` | POST | Public (with `mfa_session_token`) |
| Auth | `/api/v1/auth/refresh/` | POST | Public (with refresh token) |
| Auth | `/api/v1/auth/me/` | GET | Authenticated |
| Auth | `/api/v1/auth/password-reset/` | POST | Public |
| Auth | `/api/v1/auth/password-reset/confirm/` | POST | Public |
| Users | `/api/v1/users/` | GET | `SUPER_ADMIN` |
| Users | `/api/v1/users/{id}/` | PATCH | `SUPER_ADMIN` |
| Students | `/api/v1/students/?search=` | GET | Staff roles |
| Students | `/api/v1/students/me/profile/` | GET | `STUDENT` |
| Students | `/api/v1/students/{id}/` | GET | Staff or own `STUDENT` |
| Academics | `/api/v1/academics/sessions/` | GET | Authenticated |
| Academics | `/api/v1/academics/courses/` | GET | Authenticated |
| Results | `/api/v1/results/` | GET | Staff (all) / `STUDENT` (own) |
| Results | `/api/v1/results/{student_id}/` | GET | Staff / own `STUDENT` |
| Results | `/api/v1/results/{result_id}/verify/` | POST | `EXAM_OFFICER`, `SUPER_ADMIN` |
| Transcripts | `/api/v1/transcripts/` | GET | Role-scoped |
| Transcripts | `/api/v1/transcripts/request/` | POST | `STUDENT` |
| Transcripts | `/api/v1/transcripts/{id}/approve/` | POST | `HOD`, `SUPER_ADMIN` |
| Transcripts | `/api/v1/transcripts/{id}/reject/` | POST | `HOD`, `REGISTRY_OFFICER`, `SUPER_ADMIN` |
| Transcripts | `/api/v1/transcripts/{id}/generate/` | POST | `REGISTRY_OFFICER`, `SUPER_ADMIN` |
| Transcripts | `/api/v1/transcripts/{id}/sign/` | POST | `REGISTRY_OFFICER`, `SUPER_ADMIN` |
| Transcripts | `/api/v1/transcripts/{id}/revoke/` | POST | `REGISTRY_OFFICER`, `SUPER_ADMIN` |
| Transcripts | `/api/v1/transcripts/{id}/replace/` | POST | `REGISTRY_OFFICER`, `SUPER_ADMIN` |
| Transcripts | `/api/v1/transcripts/{id}/download/` | GET | Owner (`ISSUED`) or Staff |
| Verification | `/api/v1/verify/{verification_id}/` | GET | Public |
| Verification | `/api/v1/verify/document/` | POST | Public (multipart `file` + optional `verification_id`) |
| Admin | `/api/v1/admin/overview/` | GET | `SUPER_ADMIN`, `AUDITOR`, `REGISTRY_OFFICER` |
| Audit | `/api/v1/audit/?event_type=` | GET | `AUDITOR`, `SUPER_ADMIN` |
| Audit | `/api/v1/audit/verify-chain/` | GET | `AUDITOR`, `SUPER_ADMIN` |

## Team 3 (`transcript_engine/`) Integration Contract

`backend/transcripts/engine_adapter.py` automatically discovers and imports `transcript_engine` from the shared repository root when present. Team 3 can expose the following functions in `transcript_engine/__init__.py`:

- `generate_transcript_pdf(payload: dict) -> bytes`
- `sign_transcript_pdf(pdf_bytes: bytes, metadata: dict) -> dict` returning `{"signed_pdf", "sha256_hash", "certificate_serial", "certificate_subject", "certificate_issuer"}`
- `verify_transcript_pdf(pdf_bytes: bytes, expected_hash: str | None = None) -> dict` returning `{"signature_valid", "document_hash_match", "sha256_hash", "certificate_subject", "certificate_issuer"}`
- `get_signing_key_status() -> str` (`"ACTIVE" | "ROTATION_DUE" | "UNAVAILABLE"`)

Until Team 3's module is merged, the adapter falls back to a valid minimal PDF 1.4 generator and SHA-256 tamper-detection verifier so Team 1 and Team 2 can run full end-to-end integration tests immediately.

## Running Automated Tests

```bash
# Using SQLite for fast isolated CI/local test execution:
DB_ENGINE=sqlite python manage.py test
```
