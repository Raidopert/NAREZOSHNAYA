#!/usr/bin/env python3
"""Generate Electron app icons (icon.png, icon.ico) at multiple sizes."""
from PIL import Image, ImageDraw
from pathlib import Path

OUT_DIR = Path("/home/z/my-project/build")
OUT_DIR.mkdir(parents=True, exist_ok=True)

# Brand colors matching the in-app primary
BG = (15, 23, 42)        # slate-900
ACCENT = (245, 158, 11)  # amber-500 (scissors accent)
FG = (255, 255, 255)

def make_icon(size: int) -> Image.Image:
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    # Rounded square background
    margin = max(2, size // 16)
    radius = max(4, size // 8)
    d.rounded_rectangle(
        [margin, margin, size - margin, size - margin],
        radius=radius,
        fill=BG,
    )
    # Simple "scissors / film" mark: two horizontal stripes + dot
    cx, cy = size // 2, size // 2
    # Stripes (film-strip vibe)
    stripe_w = max(2, size // 18)
    stripe_h = max(6, size // 4)
    for off in (-1, 1):
        x = cx - stripe_w // 2
        y = cy - stripe_h // 2 + off * (stripe_h // 3 + 2)
        d.rounded_rectangle(
            [x, y, x + stripe_w, y + stripe_h // 3],
            radius=max(1, stripe_w // 3),
            fill=ACCENT,
        )
    # Center accent dot
    r = max(3, size // 14)
    d.ellipse(
        [cx - r, cy - r, cx + r, cy + r],
        fill=ACCENT,
    )
    # Outer ring (frame)
    ring_w = max(1, size // 64)
    d.rounded_rectangle(
        [margin, margin, size - margin, size - margin],
        radius=radius,
        outline=ACCENT,
        width=ring_w,
    )
    return img

# Generate base 512×512 and scale down for ico + multiple PNGs
base = make_icon(512)
base.save(OUT_DIR / "icon.png")

# Single-size 256x256 .ico for Windows — electron-builder on Linux without
# wine uses IconExtractor which picks the FIRST size in the ICO file, so we
# must not lead with 16x16 (it errors out asking for >= 256x256).
ico_256 = make_icon(256)
ico_256.save(OUT_DIR / "icon.ico", format="ICO", sizes=[(256, 256)])

# Linux PNG icons at common sizes
for s in [16, 32, 48, 64, 128, 256, 512]:
    if s != 512:
        make_icon(s).save(OUT_DIR / f"icon-{s}.png")
    else:
        base.save(OUT_DIR / f"icon-{s}.png")

print("Icons generated:")
for p in sorted(OUT_DIR.glob("icon*")):
    print(f"  {p} ({p.stat().st_size} bytes)")
