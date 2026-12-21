"""Generate high-resolution, scannable QR code PNG images encoding the public verification URL."""

from io import BytesIO
from PIL import Image, ImageDraw
import qrcode
from qrcode.constants import ERROR_CORRECT_H


def _draw_center_emblem(qr_img: Image.Image) -> Image.Image:
    """Overlay a compact, high-contrast circular institutional seal well within H-level ECC tolerance."""
    img = qr_img.convert("RGBA")
    w, h = img.size
    badge_d = int(min(w, h) * 0.15)
    cx, cy = w // 2, h // 2
    r = badge_d // 2

    draw = ImageDraw.Draw(img)
    halo_r = r + max(4, int(badge_d * 0.14))
    draw.ellipse((cx - halo_r, cy - halo_r, cx + halo_r, cy + halo_r), fill="#FFFFFF")
    draw.ellipse((cx - r, cy - r, cx + r, cy + r), fill="#1E293B")
    ring_r = max(2, r - max(2, int(badge_d * 0.1)))
    draw.ellipse((cx - ring_r, cy - ring_r, cx + ring_r, cy + ring_r), outline="#D7B17C", width=max(1, badge_d // 20))
    check_pts = [
        (cx - int(r * 0.36), cy + int(r * 0.02)),
        (cx - int(r * 0.10), cy + int(r * 0.28)),
        (cx + int(r * 0.38), cy - int(r * 0.24)),
    ]
    draw.line(check_pts, fill="#FFFFFF", width=max(2, badge_d // 9), joint="curve")
    return img.convert("RGB")


def generate_qr_png_bytes(verification_url: str, box_size: int = 14, border: int = 4) -> bytes:
    """Return high-resolution PNG bytes for a crisp, scannable QR code with 4-module quiet zone."""
    qr = qrcode.QRCode(
        version=None,
        error_correction=ERROR_CORRECT_H,
        box_size=box_size,
        border=border,
    )
    qr.add_data(verification_url)
    qr.make(fit=True)
    img = qr.make_image(fill_color="#000000", back_color="#FFFFFF").convert("RGB")
    styled = _draw_center_emblem(img)
    buf = BytesIO()
    styled.save(buf, format="PNG", dpi=(300, 300))
    return buf.getvalue()
