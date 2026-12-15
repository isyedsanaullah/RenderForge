"""Generate a skin-only grayscale mask from public/images/sanaullah-cutout.png.

Threshold rules:
- YCrCb color space: 133 <= Cr <= 178 and 75 <= Cb <= 125
- Alpha > 200 (ignore transparent background)
- BT.601 luma > 55 (exclude dark beard, hair, glasses frames, and black shirt)
- Morphological open -> close + 5x5 Gaussian feathering

Usage:
    python scripts/make-skin-mask.py

Outputs:
    public/images/sanaullah-skin-mask.png
    scripts/skin-mask-preview.png
"""

from pathlib import Path
import cv2
import numpy as np

SITE_ROOT = Path(__file__).resolve().parent.parent
CUTOUT_PATH = SITE_ROOT / "public" / "images" / "sanaullah-cutout.png"
MASK_OUT_PATH = SITE_ROOT / "public" / "images" / "sanaullah-skin-mask.png"
PREVIEW_OUT_PATH = SITE_ROOT / "scripts" / "skin-mask-preview.png"


def main() -> None:
    rgba = cv2.imread(str(CUTOUT_PATH), cv2.IMREAD_UNCHANGED)
    if rgba is None or rgba.shape[2] < 4:
        raise FileNotFoundError(f"Expected 4-channel RGBA PNG at {CUTOUT_PATH}")

    bgr = rgba[:, :, :3]
    alpha = rgba[:, :, 3]

    # OpenCV cvtColor BGR2YCrCb channel order is [Y, Cr, Cb]
    ycrcb = cv2.cvtColor(bgr, cv2.COLOR_BGR2YCrCb)
    cr = ycrcb[:, :, 1]
    cb = ycrcb[:, :, 2]

    # BT.601 luminance from BGR channels
    b, g, r = cv2.split(bgr.astype(np.float32))
    luma = 0.299 * r + 0.587 * g + 0.114 * b

    skin_bool = (
        (cr >= 133)
        & (cr <= 178)
        & (cb >= 75)
        & (cb <= 125)
        & (alpha > 200)
        & (luma > 55.0)
    )
    mask = (skin_bool.astype(np.uint8)) * 255

    open_kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5))
    close_kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9))
    mask = cv2.morphologyEx(mask, cv2.MORPH_OPEN, open_kernel)
    mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, close_kernel)
    mask = cv2.GaussianBlur(mask, (5, 5), 0)

    MASK_OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    cv2.imwrite(str(MASK_OUT_PATH), mask)

    # Side-by-side preview: cutout over dark bg | mask | simulated #dc2626 skin tint
    dark_bg = np.full_like(bgr, 12)
    a_f = (alpha.astype(np.float32) / 255.0)[:, :, None]
    comp_orig = (bgr * a_f + dark_bg * (1.0 - a_f)).astype(np.uint8)

    mask_rgb = cv2.cvtColor(mask, cv2.COLOR_GRAY2BGR)
    mask_f = (mask.astype(np.float32) / 255.0)[:, :, None]
    lum_norm = (luma / 255.0)[:, :, None]
    crimson_bgr = np.array([38.0, 38.0, 220.0], dtype=np.float32) * (0.25 + 0.75 * lum_norm)
    tinted = np.clip(bgr * (1.0 - mask_f) + crimson_bgr * mask_f, 0, 255).astype(np.uint8)
    comp_tinted = (tinted * a_f + dark_bg * (1.0 - a_f)).astype(np.uint8)

    preview = np.hstack([comp_orig, mask_rgb, comp_tinted])
    cv2.imwrite(str(PREVIEW_OUT_PATH), preview)
    print(f"Saved skin mask: {MASK_OUT_PATH} ({mask.shape[1]}x{mask.shape[0]})")
    print(f"Saved preview:   {PREVIEW_OUT_PATH}")


if __name__ == "__main__":
    main()
