# Tamper-Proof Digital Transcript System (VeriTranscript)

An integrated full-stack university digital transcript issuance, cryptographic signing, and public verification platform.

## Architecture

- **`frontend/`**: React 19 + TypeScript + Vite enterprise portal (Public Verification, Student Portal, Registry Operations, Exam Officer, HOD/Dean Approver, Super Admin, Auditor).
- **`backend/`**: Django 5 + Django REST Framework + PostgreSQL (JWT + TOTP MFA, RBAC, academic records, GPA/CGPA computation, dual-control revocation, hash-chained audit logs).
- **`transcript_engine/`**: ReportLab PDF generation, QR code embedding, and pyHanko PAdES-compatible RSA-3072 X.509 digital signing and signature validation.
- **`docker/` & `docker-compose.yml`**: Production container orchestration with PostgreSQL 16, Gunicorn, and Nginx reverse proxy.

> **Security Note:** The system is **tamper-evident**: any post-issuance modification to a signed PDF invalidates its embedded PAdES digital signature and SHA-256 fingerprint. Private signing keys must never be committed to version control.

---

## Local Development Setup

### 1. Backend & Transcript Engine (`backend/` + `transcript_engine/`)

```powershell
cd backend
uv venv .venv --python 3.12
uv pip install --python .\.venv\Scripts\python.exe -r requirements.txt
.\.venv\Scripts\python.exe manage.py migrate
.\.venv\Scripts\python.exe manage.py seed_demo_data
.\.venv\Scripts\python.exe manage.py runserver 0.0.0.0:8000
```

### 2. Frontend (`frontend/`)

```powershell
cd frontend
npm install
npm run dev -- --port 5173
```

---

## Automated Testing

Run all backend, RBAC, PAdES signature, tampering, and audit-chain tests:

```powershell
cd backend
.\.venv\Scripts\python.exe manage.py test --verbosity=2
```

Build frontend production bundle:

```powershell
cd frontend
npm run build
```

---

## Production Deployment (Docker Compose)

1. Copy `.env.example` to `.env` and set strong `DJANGO_SECRET_KEY` and `POSTGRES_PASSWORD` values.
2. Set `FRONTEND_BASE_URL` to the public frontend origin. Account welcome emails use it for the login link. For live email delivery, set `EMAIL_BACKEND=django.core.mail.backends.smtp.EmailBackend` plus `EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_HOST_USER`, `EMAIL_HOST_PASSWORD`, `EMAIL_USE_TLS`, `EMAIL_USE_SSL`, `EMAIL_TIMEOUT`, and `DEFAULT_FROM_EMAIL` for your mail provider. Do not commit real SMTP credentials.
3. Mount or provision your institutional RSA-3072 signing key and X.509 certificate at `TRANSCRIPT_SIGNING_KEY_PATH` / `TRANSCRIPT_SIGNING_CERT_PATH`.
4. Build and start the stack:

```bash
docker compose up --build -d
```

The Nginx reverse proxy serves the React SPA on port `80` and proxies `/api/` to Gunicorn (`backend:8000`) backed by PostgreSQL (`db:5432`).

### Monitoring (Prometheus & Grafana)

- **Django Metrics Endpoint**: `GET /metrics` (via `django-prometheus`)
- **Prometheus**: `http://localhost:9090` (scrapes `backend:8000/metrics` every 15s via `docker/prometheus.yml`)
- **Grafana**: `http://localhost:3000` (auto-provisioned with the Prometheus datasource)

### HTTPS/TLS, Backups, Load Testing & SBOM

- **HTTPS/TLS**: Use `docker/nginx-ssl.conf` with your TLS certificate mounted at `/etc/nginx/ssl/fullchain.pem` and `privkey.pem`, and set `DJANGO_SECURE_SSL_REDIRECT=True`.
- **Database Backups**: Run `./docker/scripts/backup-postgres.sh` for timestamped compressed `pg_dump` backups with SHA-256 checksums.
- **Load Testing**: Run `locust -f tests/locustfile.py --host=http://localhost:8000` (Guide Section 13).
- **Pinned Dependencies & SBOM**: Exact Python pins in `backend/requirements.lock`, frontend pins in `frontend/package-lock.json`, and component inventory in `docs/SBOM.md`.
