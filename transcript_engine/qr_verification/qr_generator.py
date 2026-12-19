"""Generate styled, scannable QR code PNG images encoding the public verification URL."""

from io import BytesIO
from PIL import Image, ImageDraw
import qrcode
from qrcode.constants import ERROR_CORRECT_H
from qrcode.image.styledpil import StyledPilImage
from qrcode.image.styles.moduledrawers.pil import CircleModuleDrawer, RoundedModuleDrawer


def _draw_center_emblem(qr_img: Image.Image) -> Image.Image:
    """Overlay a compact, high-contrast circular institutional seal in the center."""
    img = qr_img.convert("RGBA")
    w, h = img.size
    badge_d = int(min(w, h) * 0.21)
    cx, cy = w // 2, h // 2
    r = badge_d // 2

    draw = ImageDraw.Draw(img)
    # White halo for clean module separation
    halo_r = r + max(3, int(badge_d * 0.1))
    draw.ellipse((cx - halo_r, cy - halo_r, cx + halo_r, cy + halo_r), fill="#FFFFFF")
    # Deep espresso/bronze seal circle
    draw.ellipse((cx - r, cy - r, cx + r, cy + r), fill="#3B210E")
    # Inner gold ring
    ring_r = max(2, r - max(3, int(badge_d * 0.09)))
    draw.ellipse((cx - ring_r, cy - ring_r, cx + ring_r, cy + ring_r), outline="#D7B17C", width=max(1, badge_d // 24))
    # Crisp white shield/check mark inside center seal
    check_pts = [
        (cx - int(r * 0.36), cy + int(r * 0.02)),
        (cx - int(r * 0.10), cy + int(r * 0.28)),
        (cx + int(r * 0.38), cy - int(r * 0.24)),
    ]
    draw.line(check_pts, fill="#FFFFFF", width=max(2, badge_d // 10), joint="curve")
    return img.convert("RGB")


def generate_qr_png_bytes(verification_url: str, box_size: int = 10, border: int = 2) -> bytes:
    """Return PNG bytes for a styled, scannable QR code pointing to `verification_url`."""
    qr = qrcode.QRCode(
        version=None,
        error_correction=ERROR_CORRECT_H,
        box_size=box_size,
        border=border,
    )
    qr.add_data(verification_url)
    qr.make(fit=True)
    img = qr.make_image(
        image_factory=StyledPilImage,
        module_drawer=CircleModuleDrawer(),
        eye_drawer=RoundedModuleDrawer(),
    )
    styled = _draw_center_emblem(img.get_image())
    buf = BytesIO()
    styled.save(buf, format="PNG")
    return buf.getvalue()
