# Software Bill of Materials (SBOM)

Generated per **Development Guide Sections 2 & 14** to track supported, pinned dependencies for production releases.

## 1. Backend & Transcript Engine (`backend/requirements.lock`)

Exact pinned versions are maintained in [backend/requirements.lock](../backend/requirements.lock):

| Component | Pinned Version | Role |
|---|---|---|
| `Django` | `5.2.13` | Web framework, ORM, auth, migrations |
| `djangorestframework` | `3.17.1` | REST API serialization & permissions |
| `djangorestframework-simplejwt` | `5.5.1` | JWT access/refresh authentication |
| `django-cors-headers` | `4.9.0` | Cross-origin policy for React frontend |
| `django-environ` | `0.13.0` | Environment variable configuration |
| `drf-spectacular` | `0.29.0` | OpenAPI 3 schema & Swagger documentation |
| `django-prometheus` | `2.5.0` | Prometheus `/metrics` instrumentation |
| `psycopg` / `psycopg-binary` | `3.3.3` | PostgreSQL database adapter |
| `pyotp` | `2.9.0` | TOTP Multi-Factor Authentication |
| `gunicorn` | `23.0.0` | Production WSGI HTTP server |
| `reportlab` | `4.5.1` | Official academic transcript PDF generation |
| `pyhanko` | `0.34.1` | PAdES-compatible PDF digital signing & validation |
| `pyhanko-certvalidator` | `0.30.2` | X.509 certificate chain validation |
| `cryptography` | `45.0.7` | RSA-3072 key generation & X.509 primitives |
| `qrcode` | `8.3.1` | QR code image generation |
| `pillow` | `11.3.0` | Image rendering support |

## 2. Frontend (`frontend/package-lock.json`)

Exact pinned versions are locked in [frontend/package-lock.json](../frontend/package-lock.json):

| Component | Version | Role |
|---|---|---|
| `react` / `react-dom` | `19.x` | Component-based SPA UI |
| `react-router-dom` | `7.x` | Role-based & public routing |
| `typescript` | `5.x` | Static type safety |
| `vite` | `8.4.4` | Production bundling |
| `qrcode` | `1.5.x` | Client-side scannable QR code rendering |
| `lucide-react` | `0.x` | UI iconography |
| `motion` | `12.x` | UI transitions |

## 3. Infrastructure & Monitoring (`docker-compose.yml`)

| Service | Image / Version | Role |
|---|---|---|
| Database | `postgres:16-alpine` | Primary relational database |
| Reverse Proxy | `nginx:1.27-alpine` | Static SPA hosting, TLS termination, `/api/` proxy |
| Metrics | `prom/prometheus:v2.55.1` | Metrics scraping (`backend:8000/metrics`) |
| Dashboards | `grafana/grafana:11.3.0` | Operational monitoring dashboards |
