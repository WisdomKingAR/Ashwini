"""Draws the ASHWINI app icon (a location pin with a heartbeat line) into mobile/assets."""
from pathlib import Path
from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parents[2] / 'mobile' / 'assets'
TOP, BOTTOM = (16, 128, 144), (7, 78, 92)
WHITE, TEAL, PULSE = (255, 255, 255, 255), (9, 98, 112, 255), (214, 48, 49, 255)
S = 4096  # draw large, then shrink, so edges stay smooth


def background():
    g = Image.new('RGB', (1, 256))
    for y in range(256):
        g.putpixel((0, y), tuple(round(a + (b - a) * y / 255) for a, b in zip(TOP, BOTTOM)))
    return g.resize((S, S)).convert('RGBA')


def pin(scale, fill=WHITE, line=PULSE, cut=False):
    """Pin centred in a transparent square; scale is its height as a share of the canvas."""
    img = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    h = S * scale
    r = h * 0.37
    cx, top = S / 2, (S - h) / 2
    cy = top + r
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=fill)
    d.polygon([(cx - r * 0.86, cy + r * 0.5), (cx + r * 0.86, cy + r * 0.5), (cx, top + h)], fill=fill)
    pts = [(-0.82, 0), (-0.42, 0), (-0.22, -0.44), (0.08, 0.46), (0.30, -0.16), (0.42, 0), (0.82, 0)]
    xy = [(cx + x * r, cy + y * r) for x, y in pts]
    w = int(r * 0.15)
    stroke = (0, 0, 0, 0) if cut else line
    d.line(xy, fill=stroke, width=w, joint='curve')
    for x, y in (xy[0], xy[-1]):
        d.ellipse([x - w / 2, y - w / 2, x + w / 2, y + w / 2], fill=stroke)
    return img


def save(img, name, size):
    img.resize((size, size), Image.LANCZOS).save(OUT / name)


full = Image.alpha_composite(background(), pin(0.70))
save(full.convert('RGB'), 'icon.png', 1024)
# favicon: tighter and rounded so it reads at tab size
small = Image.alpha_composite(background(), pin(0.82))
mask = Image.new('L', (S, S), 0)
ImageDraw.Draw(mask).rounded_rectangle([0, 0, S - 1, S - 1], radius=S // 5, fill=255)
small.putalpha(mask)
save(small, 'favicon.png', 196)
save(pin(0.52), 'android-icon-foreground.png', 1024)
save(background(), 'android-icon-background.png', 1024)
save(pin(0.52, cut=True), 'android-icon-monochrome.png', 1024)
save(pin(0.70, fill=TEAL, line=WHITE), 'splash-icon.png', 1024)
