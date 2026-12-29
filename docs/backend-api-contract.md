# VeriTranscript Backend API Contract (Team 2)

**Base URL:** `http://localhost:8000/api/v1` (or `VITE_API_BASE_URL` in Team 1's `.env`)  
**OpenAPI Schema:** `GET /api/schema/` | **Swagger UI:** `GET /api/docs/`

## Conventions

- **Authentication:** `Authorization: Bearer <access_token>` (JWT via `SimpleJWT`).
- **List Responses:** All collection endpoints return direct JSON arrays (`[...]`) to match Team 1's `frontend/src/api/services.ts` contract.
- **Error Responses:** `{ "detail": "<human-readable message>" }` (or field-level validation object on `400 Bad Request`).
- **Timestamps:** ISO-8601 UTC (`YYYY-MM-DDTHH:MM:SSZ`).
- **Rate Limiting:** `anon: 60/min`, `user: 300/min`, `auth: 20/min` (login & MFA), `verify: 30/min` (public verification).

## Roles (`UserRole`)

`SUPER_ADMIN` | `REGISTRY_OFFICER` | `EXAM_OFFICER` | `HOD` | `STUDENT` | `AUDITOR` (+ anonymous `PUBLIC` for `/verify/*`).

---

## 1. Authentication & User Governance

| Endpoint | Method | Auth / Role | Request Body | Response (`200`) |
|---|---|---|---|---|
| `/auth/login/` | `POST` | Public | `{ "identifier", "password", "login_category"? }` where identifier may be personal email, school email, matric number, or staff ID | `{ "mfa_required": bool, "mfa_session_token"?, "tokens"?: { "access", "refresh" }, "user" }` |
| `/auth/mfa/verify/` | `POST` | Public | `{ "mfa_session_token", "code" }` (6 digits) | `{ "mfa_required": false, "tokens": { "access", "refresh" }, "user" }` |
| `/auth/refresh/` | `POST` | Public | `{ "refresh" }` | `{ "access" }` |
| `/auth/me/` | `GET` | Authenticated | — | `User` object |
| `/auth/password-reset/` | `POST` | Public | `{ "email" }` where email may be the personal or school address | `{ "detail" }` |
| `/auth/password-reset/confirm/` | `POST` | Public | `{ "uid", "token", "new_password" }` | `{ "detail" }` |
| `/users/` | `GET` | `SUPER_ADMIN` | - | `User[]` including `personal_email` and `school_email` |
| `/users/` | `POST` | `SUPER_ADMIN` | `{ "full_name", "personal_email", "school_email"?, "role", ... }` | Created `User` plus `initial_password`, `email_sent`, `email_recipients`, and `email_warning` |
| `/users/{id}/` | `PATCH` | `SUPER_ADMIN` | `{ "personal_email"?, "school_email"?, "role"?, "is_active"?, "mfa_enabled"? }` | Updated `User` |

---

## 2. Students, Academics & Results

| Endpoint | Method | Auth / Role | Notes |
|---|---|---|---|
| `/students/?search=` | `GET` | Staff roles | Searches `matric_number`, `full_name`, `email`, `department`, `programme` |
| `/students/me/profile/` | `GET` | `STUDENT` | Returns authenticated student's `StudentProfile` (with computed `gpa`, `cgpa`, `total_credits`, `standing`) |
| `/students/{id}/` | `GET` | Staff or own `STUDENT` | `403` if a student requests another student's profile |
| `/academics/sessions/` | `GET` | Authenticated | `AcademicSession[]` with nested `semesters` |
| `/academics/courses/?department=` | `GET` | Authenticated | `Course[]` |
| `/results/` | `GET` | Staff (all) / `STUDENT` (own) | `StudentResult[]` |
| `/results/{student_id}/` | `GET` | Staff or own `STUDENT` | `StudentResult[]` for target student |
| `/results/{result_id}/verify/` | `POST` | `EXAM_OFFICER`, `SUPER_ADMIN` | Marks `approved=true`, sets `verified_by` and `verified_at`, logs `RESULT_VERIFIED` |

---

## 3. Transcript Workflow & Issuance

Lifecycle states: `SUBMITTED` -> `UNDER_REVIEW` -> `ACADEMIC_VERIFICATION` -> `APPROVED` -> `GENERATED` -> `ISSUED` (plus `REJECTED`, `REVOKED`).

| Endpoint | Method | Auth / Role | Request Body | Notes |
|---|---|---|---|---|
| `/transcripts/?status=` | `GET` | Authenticated | — | Scoped: `STUDENT` sees own; `HOD` sees department; Registry/Admin/Auditor see all |
| `/transcripts/request/` | `POST` | `STUDENT` | `{ "recipient_name", "recipient_organization", "recipient_email", "purpose", "delivery_mode" }` | `201 Created`, status `SUBMITTED`, version `1` |
| `/transcripts/{id}/approve/` | `POST` | `HOD`, `SUPER_ADMIN` | — | Creates `ApprovalRecord`, transitions to `APPROVED` |
| `/transcripts/{id}/reject/` | `POST` | `HOD`, `REGISTRY_OFFICER`, `SUPER_ADMIN` | `{ "reason" }` | Creates `ApprovalRecord`, transitions to `REJECTED` |
| `/transcripts/{id}/generate/` | `POST` | `REGISTRY_OFFICER`, `SUPER_ADMIN` | — | Prepares draft PDF + `academic_snapshot`, transitions `APPROVED` -> `GENERATED` |
| `/transcripts/{id}/sign/` | `POST` | `REGISTRY_OFFICER`, `SUPER_ADMIN` | — | Requires approved results; delegates to Team 3 `transcript_engine`, transitions to `ISSUED` |
| `/transcripts/{id}/revoke/` | `POST` | `REGISTRY_OFFICER`, `SUPER_ADMIN` | `{ "reason" }` | Transitions `ISSUED` -> `REVOKED`, creates `RevocationRecord` |
| `/transcripts/{id}/replace/` | `POST` | `REGISTRY_OFFICER`, `SUPER_ADMIN` | — | Creates `version + 1` (`UNDER_REVIEW`) linked to revoked transcript |
| `/transcripts/{id}/download/` | `GET` | Owner (`ISSUED` only) or Staff | — | Streams `application/pdf` attachment |

---

## 4. Public Verification, Admin Overview & Audit Trail

| Endpoint | Method | Auth / Role | Notes |
|---|---|---|---|
| `/verify/{verification_id}/` | `GET` | Public (`AllowAny`) | Returns `{ "status": "VALID" | "REVOKED" | "PENDING" | "NOT_FOUND", ... }` without exposing full grades |
| `/verify/document/` | `POST` | Public (`AllowAny`) | Multipart `file` (PDF, max 10 MB, `%PDF-` magic-byte checked) + optional `verification_id` |
| `/admin/overview/` | `GET` | `SUPER_ADMIN`, `AUDITOR`, `REGISTRY_OFFICER` | Live counts (`total_students`, `pending_requests`, `approved_transcripts`, `issued_transcripts`, `revoked_transcripts`, `verifications_24h`, `security_alerts_open`, `signing_key_status`) |
| `/audit/?event_type=` | `GET` | `AUDITOR`, `SUPER_ADMIN` | Immutable SHA-256 hash-chained `AuditEvent[]` |
| `/audit/verify-chain/` | `GET` | `AUDITOR`, `SUPER_ADMIN` | Verifies full `AuditEvent` hash chain integrity |

Account welcome emails use `FRONTEND_BASE_URL` for the login link when it is
set, and otherwise derive the frontend origin from
`PUBLIC_VERIFICATION_BASE_URL`. Live delivery requires a real SMTP
`EMAIL_BACKEND` with `EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_HOST_USER`,
`EMAIL_HOST_PASSWORD`, `EMAIL_USE_TLS`, `EMAIL_USE_SSL`, `EMAIL_TIMEOUT`, and
`DEFAULT_FROM_EMAIL` set in the server environment.
