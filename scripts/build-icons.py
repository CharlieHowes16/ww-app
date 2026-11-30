#!/usr/bin/env python3
"""Draw the Wearwhile mark and write SVG, PNG, and ICO icons.

Run from the repo root: python3 scripts/build-icons.py
Replace the generated PNG/ICO files later if a custom icon is dropped in,
keeping the same filenames under public/icons and public/brand.
"""

import struct
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
BRAND = ROOT / "public" / "brand"
ICONS = ROOT / "public" / "icons"
FONT = Path("/usr/share/fonts/truetype/macos/Inter-Bold.ttf")

BG = (28, 36, 48)
WHITE = (248, 250, 252)
MINT = (143, 208, 198)
SIZE = 512
STROKE = 34

# Two geometric W's, split by a dark gap. Coordinates are in a 512 box.
LEFT = [(68, 118), (112, 312), (156, 176), (200, 312), (244, 118)]
RIGHT = [(268, 118), (312, 312), (356, 176), (400, 312), (444, 118)]


def stroke_polygon(p1, p2, width):
    x1, y1 = p1
    x2, y2 = p2
    dx, dy = x2 - x1, y2 - y1
    length = (dx * dx + dy * dy) ** 0.5
    px, py = -dy / length * width / 2, dx / length * width / 2
    return [(x1 + px, y1 + py), (x2 + px, y2 + py), (x2 - px, y2 - py), (x1 - px, y1 - py)]


def draw_w(draw, points, width, fill):
    for start, end in zip(points, points[1:]):
        draw.polygon(stroke_polygon(start, end, width), fill=fill)
    radius = width / 2
    for point in points:
        draw.ellipse(
            (point[0] - radius, point[1] - radius, point[0] + radius, point[1] + radius),
            fill=fill,
        )


def word_layout(font, tracking):
    text = "WEARWHILE"
    widths = [font.getlength(ch) for ch in text]
    total = sum(widths) + tracking * (len(text) - 1)
    return text, widths, total


def draw_word(draw, size, ox, oy, scale):
    font_size = max(8, int(round(28 * scale)))
    font = ImageFont.truetype(str(FONT), font_size)
    tracking = 5.2 * scale
    text, widths, total = word_layout(font, tracking)
    x = ox + (SIZE * scale - total) / 2
    # Optical centre of the 512 artboard, then scaled.
    y = oy + 368 * scale
    for ch, width in zip(text, widths):
        draw.text((x, y), ch, font=font, fill=WHITE)
        x += width + tracking


def render(size, wordmark, inset=0.0):
    image = Image.new("RGB", (size, size), BG)
    draw = ImageDraw.Draw(image)
    scale = size * (1 - inset * 2) / SIZE
    ox = (size - SIZE * scale) / 2
    oy = (size - SIZE * scale) / 2

    def project(points):
        return [(ox + x * scale, oy + y * scale) for x, y in points]

    width = max(2, STROKE * scale)
    draw_w(draw, project(LEFT), width, WHITE)
    draw_w(draw, project(RIGHT), width, MINT)
    if wordmark:
        draw_word(draw, size, ox, oy, scale)
    return image


def svg_points(points, width):
    parts = []
    for start, end in zip(points, points[1:]):
        poly = stroke_polygon(start, end, width)
        pts = " ".join(f"{x:.1f},{y:.1f}" for x, y in poly)
        parts.append(f'<polygon points="{pts}" fill="current"/>')
    radius = width / 2
    for x, y in points:
        parts.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{radius:.1f}" fill="current"/>')
    return "\n    ".join(parts)


def write_svg():
    left = svg_points(LEFT, STROKE).replace("current", "#f8fafc")
    right = svg_points(RIGHT, STROKE).replace("current", "#8fd0c6")
    word = "WEARWHILE"
    # Tracked-out caption. Positions match the PNG closely enough to edit by hand.
    letters = []
    x = 78
    for ch in word:
        letters.append(
            f'<text x="{x}" y="412" fill="#f8fafc" font-family="Inter, Arial, Helvetica, sans-serif" font-size="28" font-weight="700">{ch}</text>'
        )
        x += 40
    body = f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" role="img" aria-label="Wearwhile">
  <rect width="512" height="512" fill="#1c2430"/>
  <g>
    {left}
    {right}
  </g>
  {''.join(letters)}
</svg>
"""
    transparent = body.replace('<rect width="512" height="512" fill="#1c2430"/>', "")
    (BRAND / "wearwhile-icon.svg").write_text(body, encoding="utf-8")
    (BRAND / "wearwhile-mark.svg").write_text(transparent, encoding="utf-8")


def png_bytes(image):
    from io import BytesIO

    buf = BytesIO()
    image.save(buf, format="PNG", optimize=True)
    return buf.getvalue()


def write_ico(path, images):
    count = len(images)
    header = struct.pack("<HHH", 0, 1, count)
    entries = b""
    payload = b""
    offset = 6 + 16 * count
    for image in images:
        blob = png_bytes(image)
        width = 0 if image.width >= 256 else image.width
        height = 0 if image.height >= 256 else image.height
        entries += struct.pack("<BBBBHHII", width, height, 0, 0, 1, 32, len(blob), offset)
        payload += blob
        offset += len(blob)
    path.write_bytes(header + entries + payload)


def main():
    BRAND.mkdir(parents=True, exist_ok=True)
    ICONS.mkdir(parents=True, exist_ok=True)
    write_svg()

    lockup_512 = render(512, True, 0)
    lockup_192 = render(192, True, 0)
    apple = render(180, True, 0)
    maskable = render(512, True, 0.12)
    mark = render(512, False, 0.08)
    fav32 = render(32, False, 0.06)
    fav16 = render(16, False, 0.04)

    lockup_512.save(ICONS / "icon-512.png", optimize=True)
    lockup_192.save(ICONS / "icon-192.png", optimize=True)
    apple.save(ICONS / "apple-touch-icon.png", optimize=True)
    maskable.save(ICONS / "icon-maskable-512.png", optimize=True)
    mark.save(ICONS / "icon-mark.png", optimize=True)
    fav32.save(ICONS / "favicon-32.png", optimize=True)
    fav16.save(ICONS / "favicon-16.png", optimize=True)
    write_ico(ROOT / "public" / "favicon.ico", [fav16, fav32])
    print("wrote icons")


if __name__ == "__main__":
    main()
