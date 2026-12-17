# VeriTranscript Frontend (`Team 1`)

React + TypeScript frontend for the **Tamper-Proof Digital Transcript System**, built with a unified university architectural design system across public verification and all 6 authenticated role portals (desktop and mobile).

## Implemented Pages & Portals

1. **Public Home Landing (`/`, `/home`):** Hero banner, feature strip, quick verification code check, and trust overview.
2. **Public Verification Portal (`/verify`, `/verify/:verificationId`):**
   - 3-tab card (`Upload PDF` drag-and-drop up to 10MB, `Verification Code`, `Scan QR Code` camera/link).
   - Full-screen **Transcript Authenticity Confirmed** and **Transcript Verification Failed / Revoked** views with PAdES & SHA-256 diagnostics, PDF download, audit log modal, and fraud report modal.
3. **Institutional Sign In (`/login`, `/forgot-password`, `/reset-password`):**
   - 3-category portal sign-in (`Student / Graduate`, `Staff & Approver`, `Administrator`), Matriculation Number / Staff ID / Email support, session persistence toggle, and 6-digit MFA verification step.
4. **Student Portal (`/student`):**
   - *Dashboard:* Issued transcripts, 4-step active request tracker, and protection summary.
   - *Request New Digital Transcript:* Verified applicant profile, recipient details, authorization declarations, and guidelines.
   - *My Applications & Sharing Hub:* Institutional recipient shares, share revocation, pending requests, and chronological verification access log.
   - *Academic Records & GPA Summary:* Grouped semester tables, GPA/CGPA calculations, readiness checks, and grade distribution breakdown.
   - *Official Document Viewer:* Full parchment-framed transcript certificate viewer with print, download, and quick institutional sharing.
5. **Registry Operations & Signing Control Panel (`/registry`):**
   - *Registry Operations:* Incoming queue, record audit, routing to Faculty Dean, flagging discrepancies, student directory, and issued/revocation/replacement management.
   - *Signing & Issuance Control Panel:* Signing queue, batch PAdES signing workflow, certificate chain details, key verification test, and RFC 3161 TSA connectivity check.
6. **Approver Workspace — Faculty Dean / HOD (`/hod`):**
   - Watermarked draft transcript preview, 5-point Senate board sheet verification checklist, approver review notes, authorization for digital signing, and return-to-registry flagging.
7. **Examination Officer Workspace (`/exam`):**
   - Course result verification queue, GPA/CGPA summaries, course catalogue, and academic sessions.
8. **Super Administrator Dashboard (`/admin`):**
   - System health & HSM node status, user & RBAC permission management, account provisioning, RBAC CSV export, and key rotation scheduling.
9. **Auditor Portal & Compliance Logs (`/auditor`):**
   - Read-only chronological hash-chained audit ledger, full hash-chain verification (`H_i = SHA256(H_{i-1} || E_i)`), single-transcript trail inspection, and audit log export.

## Setup & Running

```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```

- `VITE_API_BASE_URL` — Team 2 Django REST Framework base URL (default `http://localhost:8000/api/v1`).
- `VITE_USE_MOCK_API` — Set to `true` **only** for isolated UI preview without a running backend; set to `false` for staging/production.

## Build & Typecheck

```bash
npm run build
```

## Integration Contracts (Team 2 & Team 3)

See `src/types/index.ts` and `src/api/services.ts` for all request/response contracts, including:
- Core endpoints (`/auth/*`, `/users/*`, `/students/*`, `/academics/*`, `/results/*`, `/transcripts/*`, `/verify/*`, `/audit/*`).
- Proposed workflow & operational endpoints marked `PROPOSED CONTRACT` in `src/api/services.ts` (`/transcripts/{id}/review/`, `/verify-records/`, `/flag/`, `/students/me/shares/`, `/students/me/verification-access/`, `/signing/status/`, `/audit/integrity/`, `/audit/verify-chain/`).
