"""Generate QR code PNG images encoding the public verification URL."""

from io import BytesIO
import qrcode
from qrcode.constants import ERROR_CORRECT_M


def generate_qr_png_bytes(verification_url: str, box_size: int = 8, border: int = 2) -> bytes:
    """Return PNG bytes for a QR code pointing to `verification_url`."""
    qr = qrcode.QRCode(
        version=None,
        error_correction=ERROR_CORRECT_M,
        box_size=box_size,
        border=border,
    )
    qr.add_data(verification_url)
    qr.make(fit=True)
    img = qr.make_image(fill_color="#111827", back_color="#FFFFFF")
    buf = BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()
