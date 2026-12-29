# VeriTranscript Frontend (`Team 1`)

React + TypeScript frontend for the **Tamper-Proof Digital Transcript System**, built with a unified university architectural design system and **Fastelar** typography across public verification and all 6 authenticated role portals (desktop and mobile).

## Implemented Pages & Portals (100% Development Guide Coverage)

1. **Public Home Landing (`/`, `/home`):** Hero banner, feature strip, quick verification code check, and trust overview.
2. **Public Verification Portal (`/verify`, `/verify/:verificationId`, `/transcript/:verificationId`):**
   - Supports the Development Guide QR URL pattern (`/transcript/:verificationId`) as well as `/verify/:verificationId`.
   - 3-tab card (`Upload PDF` drag-and-drop up to 10MB, `Verification Code`, `Scan QR Code` camera/link).
   - **All 5 Guide Verification Outcomes:**
     - `VALID` (distinguishes **QR/ID Registry Lookup** with privacy-minimised disclosure + inline PDF upload prompt vs **Full PAdES Signed PDF Validation**; normalizes backend `RECORD_FOUND`).
     - `INVALID` (tampered PDF or cloned QR code on modified PDF, with report download & fraud reporting).
     - `REVOKED` (withdrawn credential showing revocation timestamp, reason, and replacement guidance).
     - `NOT_FOUND` (neutral not-found response without false tampering claims).
     - `PENDING` / `NOT_ISSUED` (in-progress application warning not to accept as an issued transcript).
3. **Institutional Public-Key Registry (`/trust-registry`):**
   - Active and rotated University public signing certificates, SHA-256 certificate fingerprints, and `.pem` public key copy/download for independent offline PAdES validation.
4. **Institutional Sign In (`/login`, `/forgot-password`, `/reset-password`):**
   - 3-category portal sign-in (`Student`, `Staff & Approver`, `Administrator`), Matriculation Number / Staff ID / Email support, session persistence toggle, and 6-digit MFA verification step.
5. **Student Portal (`/student`):**
   - *Dashboard:* Issued transcripts, 4-step active request tracker, and protection summary.
   - *Request New Digital Transcript:* Verified applicant profile, recipient details, authorization declarations, and guidelines.
   - *My Applications & Sharing Hub:* Institutional recipient shares, share revocation, pending requests, **prior & superseded version history (`v1 Revoked` → `v2 Issued`)**, and chronological verification access log.
   - *Academic Records & GPA Summary:* Grouped semester tables, GPA/CGPA calculations, readiness checks, and grade distribution breakdown.
   - *Profile & Privacy:* Full student bio-data/academic profile and **Controlled Public Verification Disclosure Consent** toggle.
   - *Official Document Viewer:* Parchment-framed transcript certificate viewer with print, download, and quick institutional sharing.
6. **Registry Operations & Signing Control Panel (`/registry`):**
   - *Registry Operations:* Incoming queue, record audit, routing to Faculty Dean, flagging discrepancies, **Student Directory with full Academic Record drill-down**, **Public Verification Activity Logs**, and **Dual-Control Revocation Initiation & Version Replacement**.
   - *Signing & Issuance Control Panel:* Signing queue, batch PAdES signing workflow, certificate chain details, key verification test, and RFC 3161 TSA connectivity check.
7. **Approver Workspace — Faculty Dean / HOD (`/hod`):**
   - Watermarked draft transcript preview, 5-point Senate board sheet verification checklist, approver review notes, digital signing authorization, return-to-registry flagging, and **Dual-Control Revocation Co-Approvals**.
8. **Examination Officer Workspace (`/exam`):**
   - **Record Student Result** (with duplicate registration guard, auto grade/point computation, and carryover flag), course result verification queue, GPA/CGPA summaries, **Add Course** & **Create Academic Session** workflows, and approved Faculties/Departments/Programmes directory.
9. **Super Administrator Dashboard (`/admin`):**
   - System health & HSM node status, user & RBAC permission management, account provisioning, RBAC CSV export, key rotation scheduling, **Security Monitoring & Login Alerts**, **Dual-Control Revocation Co-Approvals**, and **System Performance & Cryptographic Evaluation Benchmarks** (QR/PDF latency, tamper detection rate, FAR/FRR).
10. **Auditor Portal & Compliance Logs (`/auditor`):**
    - Explicit views for **Audit Ledger** (chronological hash-chained events + full chain verification), **Issuance History**, **Verification Activities**, **User Activities**, and **Revocation Records**.

## Setup & Running

```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```

- `VITE_API_BASE_URL` — Team 2 Django REST Framework base URL (default `http://localhost:8000/api/v1`).
- `VITE_USE_MOCK_API` - Set to `true` **only** for isolated local UI preview without a running backend. Production builds ignore this flag and always use the real API; keep it `false` for staging/production.

## Build & Typecheck

```bash
npm run build
```
