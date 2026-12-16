# VeriTranscript Frontend (`Team 1`)

React + TypeScript frontend for the **Tamper-Proof Digital Transcript System**, built on the **VeriTranscript Design System** (`#00152F` navy, `#1D4ED8` royal blue, `#006A63` teal, Schibsted Grotesk / Lato / Spline Sans Mono, `tabular-nums`).

## Interfaces Implemented

1. **Authentication & Session Flows:** Login, MFA verification, Forgot Password, Reset Password, and RBAC route guards.
2. **Public Verification Portal (`/verify`, `/verify/:verificationId`):** QR landing page, manual Verification ID lookup, PDF upload validation, and `VALID`, `INVALID`, `REVOKED`, `NOT_FOUND`, `PENDING` result displays.
3. **Student Dashboard (`/student`):** Profile, GPA/CGPA summary, course results, transcript request form, request tracking, preview, and PDF download.
4. **Examination Officer Dashboard (`/exam`):** Academic sessions, course catalogue, result verification, and GPA/CGPA summaries.
5. **HOD / Authorised Approver Dashboard (`/hod`):** Pending transcript approvals, transcript preview, approve/reject with reason, and approval history.
6. **Registry Officer Dashboard (`/registry`):** Student search, request management, draft PDF preparation, digital signing & issuance, revocation, and replacement.
7. **Super Administrator Dashboard (`/admin`):** System overview, user & role management, security monitoring, and audit overview.
8. **Auditor Dashboard (`/auditor`):** Read-only tamper-evident audit trail (filterable by event type), issuance history, and revocation records.

## Folder Structure

```text
frontend/
├── src/
│   ├── api/            # HTTP client, JWT refresh, service adapters, isolated mockData
│   ├── components/     # Reusable UI primitives & TranscriptPreviewModal
│   ├── context/        # AuthContext (JWT + MFA)
│   ├── layouts/        # DashboardLayout (260px sidebar) & PublicPortalLayout
│   ├── pages/          # Role-specific dashboards, auth, and public verification
│   ├── routes/         # ProtectedRoute (RBAC)
│   ├── styles/         # VeriTranscript design tokens & global CSS
│   ├── types/          # Shared TypeScript contracts
│   └── utils/          # DD MMM YYYY date/timestamp & 2-decimal GPA formatters
├── .env.example
└── package.json
```

## Setup & Running

```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```

### Environment Variables

- `VITE_API_BASE_URL` — Base URL of the Team 2 Django REST Framework API (default: `http://localhost:8000/api/v1`).
- `VITE_USE_MOCK_API` — Set to `true` **only** for isolated UI development without a running backend. Must be `false` in staging/production.

## Build & Typecheck

```bash
npm run build
```

## Integration Requirements (Team 2 & Team 3)

- **Team 2 (Backend & Database):** Ensure CORS allows the frontend origin and implement `/api/v1/auth/*`, `/api/v1/users/*`, `/api/v1/students/*`, `/api/v1/academics/*`, `/api/v1/results/*`, `/api/v1/transcripts/*`, `/api/v1/admin/overview/`, and `/api/v1/audit/` matching `src/types/index.ts`.
- **Team 3 (Transcript Engine & Verification):** Implement `GET /api/v1/verify/{verification_id}/`, `POST /api/v1/verify/document/` (multipart `file` + optional `verification_id`), and `GET /api/v1/transcripts/{id}/download/` (PDF stream).

## Known Limitations

- Isolated mock mode (`VITE_USE_MOCK_API=true`) uses synthetic in-memory data and a placeholder PDF blob; real cryptographic signing and verification require Team 2 and Team 3 services.
