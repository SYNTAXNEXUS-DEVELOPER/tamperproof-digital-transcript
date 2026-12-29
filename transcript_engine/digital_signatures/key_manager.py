"""Institutional X.509 certificate and RSA-3072 private key management."""

from datetime import datetime, timedelta, timezone
import os
from pathlib import Path
from typing import Optional, Tuple

from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from cryptography.x509.oid import NameOID


REPO_ROOT = Path(__file__).resolve().parent.parent.parent
DEFAULT_KEY_DIR = REPO_ROOT / ".signing_keys"


def _debug_enabled() -> bool:
    """True only when the environment explicitly indicates debug mode.

    The Django settings read DJANGO_DEBUG, so that is the primary flag.
    A plain DEBUG flag is also honoured for non-Django tooling. Anything
    else, including a missing variable, means no dev key generation.
    """
    for name in ("DJANGO_DEBUG", "DEBUG"):
        value = os.environ.get(name)
        if value is not None:
            return value.strip().lower() in {"1", "true", "yes", "on"}
    return False


def _resolve_key_paths() -> Tuple[Path, Path]:
    key_env = os.environ.get("TRANSCRIPT_SIGNING_KEY_PATH") or os.environ.get("SIGNING_KEY_PATH")
    cert_env = os.environ.get("TRANSCRIPT_SIGNING_CERT_PATH") or os.environ.get("SIGNING_CERT_PATH")
    if key_env and cert_env:
        return Path(key_env), Path(cert_env)
    return (
        DEFAULT_KEY_DIR / "registry_signing_key.pem",
        DEFAULT_KEY_DIR / "registry_signing_cert.pem",
    )


def _generate_dev_keypair(key_path: Path, cert_path: Path) -> None:
    """Generate a local RSA-3072 keypair & X.509 certificate for development/testing."""
    key_path.parent.mkdir(parents=True, exist_ok=True)
    cert_path.parent.mkdir(parents=True, exist_ok=True)

    private_key = rsa.generate_private_key(public_exponent=65537, key_size=3072)
    subject = issuer = x509.Name(
        [
            x509.NameAttribute(NameOID.COUNTRY_NAME, "NG"),
            x509.NameAttribute(
                NameOID.ORGANIZATION_NAME,
                os.environ.get("INSTITUTION_NAME", "University of Science and Technology"),
            ),
            x509.NameAttribute(
                NameOID.COMMON_NAME,
                "University Academic Registry Transcript Authority",
            ),
        ]
    )
    now = datetime.now(timezone.utc)
    cert = (
        x509.CertificateBuilder()
        .subject_name(subject)
        .issuer_name(issuer)
        .public_key(private_key.public_key())
        .serial_number(x509.random_serial_number())
        .not_valid_before(now - timedelta(minutes=5))
        .not_valid_after(now + timedelta(days=1095))
        .add_extension(x509.BasicConstraints(ca=True, path_length=0), critical=True)
        .add_extension(
            x509.KeyUsage(
                digital_signature=True,
                content_commitment=True,
                key_encipherment=False,
                data_encipherment=False,
                key_agreement=False,
                key_cert_sign=True,
                crl_sign=True,
                encipher_only=False,
                decipher_only=False,
            ),
            critical=True,
        )
        .sign(private_key, hashes.SHA256())
    )

    key_pem = private_key.private_bytes(
        encoding=serialization.Encoding.PEM,
        format=serialization.PrivateFormat.PKCS8,
        encryption_algorithm=serialization.NoEncryption(),
    )
    cert_pem = cert.public_bytes(serialization.Encoding.PEM)

    key_path.write_bytes(key_pem)
    cert_path.write_bytes(cert_pem)
    try:
        os.chmod(key_path, 0o600)
    except OSError:
        pass


def ensure_signing_materials() -> Tuple[Path, Path, Optional[bytes]]:
    """
    Return `(key_path, cert_path, passphrase_bytes)`.

    A development keypair is auto-generated at the default local path
    only when the environment indicates debug mode (DJANGO_DEBUG or
    DEBUG). Outside debug, a missing key raises FileNotFoundError so
    signing fails closed instead of minting a new signing identity on
    every redeploy. Production must provision a stable key and set
    TRANSCRIPT_SIGNING_KEY_PATH and TRANSCRIPT_SIGNING_CERT_PATH.
    """
    key_path, cert_path = _resolve_key_paths()
    passphrase_raw = os.environ.get("SIGNING_KEY_PASSPHRASE", "")
    passphrase = passphrase_raw.encode("utf-8") if passphrase_raw else None

    if not key_path.exists() or not cert_path.exists():
        default_key = DEFAULT_KEY_DIR / "registry_signing_key.pem"
        if key_path == default_key and _debug_enabled():
            _generate_dev_keypair(key_path, cert_path)
        elif key_path == default_key:
            raise FileNotFoundError(
                "Signing key/cert not found at the default local path and "
                "debug mode is off, so no development key will be generated. "
                "Provision a stable signing key or enable DJANGO_DEBUG for "
                "local development only."
            )
        else:
            raise FileNotFoundError(
                f"Configured signing key/cert not found at {key_path} / {cert_path}"
            )

    return key_path, cert_path, passphrase


def load_certificate() -> x509.Certificate:
    _, cert_path, _ = ensure_signing_materials()
    return x509.load_pem_x509_certificate(cert_path.read_bytes())


def get_signing_key_status() -> str:
    """Return 'ACTIVE', 'ROTATION_DUE', or 'UNAVAILABLE'."""
    try:
        cert = load_certificate()
        now = datetime.now(timezone.utc)
        if cert.not_valid_after_utc <= now:
            return "UNAVAILABLE"
        if (cert.not_valid_after_utc - now) <= timedelta(days=30):
            return "ROTATION_DUE"
        return "ACTIVE"
    except Exception:
        return "UNAVAILABLE"


def get_active_certificate_metadata() -> dict:
    cert = load_certificate()
    fingerprint = cert.fingerprint(hashes.SHA256()).hex().upper()
    formatted_fp = ":".join(fingerprint[i : i + 2] for i in range(0, len(fingerprint), 2))
    return {
        "serial": format(cert.serial_number, "X"),
        "subject": cert.subject.rfc4514_string(),
        "issuer": cert.issuer.rfc4514_string(),
        "valid_from": cert.not_valid_before_utc.isoformat(),
        "valid_until": cert.not_valid_after_utc.isoformat(),
        "sha256_fingerprint": formatted_fp,
    }
