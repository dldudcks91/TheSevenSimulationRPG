# -*- coding: utf-8 -*-
"""Compose store capsules: crop key art + place THE SEVEN logo with readable scrim."""
import os, sys, json
from PIL import Image, ImageFilter, ImageEnhance, ImageDraw, ImageChops
sys.stdout.reconfigure(encoding='utf-8')
HERE = os.path.dirname(os.path.abspath(__file__))
REPO = r'C:\Users\user\Desktop\python_text\git\TheSevenSimulationRPG'
LOGO = Image.open(os.path.join(REPO, r'src\assets\art\logo\source\codex_20261027\installed\08_dagger_trim.png')).convert('RGBA')
ART = {k: Image.open(os.path.join(HERE, 'out', k + '.png')).convert('RGB') for k in ['k1_party_vs_satan', 'k2_seven_lords', 'k3_vertical_hero', 'k4_loot_party']}
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, 'capsules')

def crop_cover(img, W, H, fx, fy, zoom=1.0):
    """crop to W:H aspect around focal point (fx, fy in 0..1) with zoom>=1 (1 = largest box)."""
    iw, ih = img.size
    ar = W / H
    if iw / ih > ar: ch = ih; cw = ih * ar
    else: cw = iw; ch = iw / ar
    cw /= zoom; ch /= zoom
    x0 = min(max(0, fx * iw - cw / 2), iw - cw); y0 = min(max(0, fy * ih - ch / 2), ih - ch)
    box = (x0, y0, x0 + cw, y0 + ch)
    return img.resize((W, H), Image.LANCZOS, box=box)

def letterbox_extend(img, W, H, fx=0.5):
    """fit image by height into WxH and extend the sides with a blurred, darkened copy (for very wide sizes)."""
    iw, ih = img.size
    s = H / ih; nw = int(iw * s)
    bg = crop_cover(img, W, H, 0.5, 0.5).filter(ImageFilter.GaussianBlur(H / 18))
    bg = ImageEnhance.Brightness(bg).enhance(0.45)
    fg = img.resize((nw, H), Image.LANCZOS)
    x = int((W - nw) * fx)
    mask = Image.new('L', (nw, H), 255)
    edge = int(nw * 0.08)
    d = ImageDraw.Draw(mask)
    for i in range(edge):
        a = int(255 * i / edge)
        d.line([(i, 0), (i, H)], fill=a); d.line([(nw - 1 - i, 0), (nw - 1 - i, H)], fill=a)
    bg.paste(fg, (x, 0), mask)
    return bg

def vignette(img, strength=0.45):
    W, H = img.size
    m = Image.new('L', (W, H), 0)
    d = ImageDraw.Draw(m)
    d.ellipse([-W * 0.25, -H * 0.3, W * 1.25, H * 1.3], fill=255)
    m = m.filter(ImageFilter.GaussianBlur(min(W, H) * 0.18))
    dark = ImageEnhance.Brightness(img).enhance(1 - strength)
    return Image.composite(img, dark, m)

def place_logo(img, cx, cy, width, scrim=0.7, glow=True):
    """cx, cy in 0..1 of the canvas; width in px."""
    img = img.convert('RGBA')
    W, H = img.size
    lw = int(width); lh = int(LOGO.height * lw / LOGO.width)
    logo = LOGO.resize((lw, lh), Image.LANCZOS)
    x = int(cx * W - lw / 2); y = int(cy * H - lh / 2)
    if scrim:
        # soft dark ellipse behind the logo for legibility
        s = Image.new('L', (W, H), 0); d = ImageDraw.Draw(s)
        pad_x, pad_y = lw * 0.18, lh * 0.55
        d.ellipse([x - pad_x, y - pad_y, x + lw + pad_x, y + lh + pad_y], fill=int(255 * scrim))
        s = s.filter(ImageFilter.GaussianBlur(lh * 0.45))
        black = Image.new('RGBA', (W, H), (8, 4, 4, 255))
        img = Image.composite(black, img, s)
    # drop shadow + dark outline from logo alpha
    a = logo.split()[3]
    sh = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    halo = Image.new('L', (W, H), 0); halo.paste(a, (x, y))
    outline = halo.filter(ImageFilter.MaxFilter(max(3, (lw // 220) * 2 + 1)))
    blur = halo.filter(ImageFilter.GaussianBlur(max(2, lw / 90)))
    img = Image.composite(Image.new('RGBA', (W, H), (0, 0, 0, 255)), img, ImageChops.lighter(outline, blur).point(lambda v: min(255, int(v * 0.95))))
    if glow:
        g = halo.filter(ImageFilter.GaussianBlur(max(4, lw / 35))).point(lambda v: int(v * 0.55))
        img = Image.composite(Image.new('RGBA', (W, H), (190, 40, 20, 255)), img, g)
        # re-darken just under logo so the glow sits behind
        img = Image.composite(Image.new('RGBA', (W, H), (0, 0, 0, 255)), img, outline.point(lambda v: int(v * 0.9)))
    img.alpha_composite(logo, (x, y))
    return img.convert('RGB')

def sharpen(img, amt=0.6):
    return img.filter(ImageFilter.UnsharpMask(radius=1.2, percent=int(80 * amt), threshold=2))

# spec: (platform, filename, W, H, art, focal x, focal y, zoom, logo cx, cy, logo width frac, scrim, mode)
SPECS = [
  # ---- Steam store
  ('steam', 'header_capsule_920x430_A', 920, 430, 'k1_party_vs_satan', 0.5, 0.47, 1.0, 0.5, 0.17, 0.56, 0.75, 'cover'),
  ('steam', 'header_capsule_920x430_B', 920, 430, 'k4_loot_party', 0.5, 0.42, 1.0, 0.5, 0.16, 0.56, 0.8, 'cover'),
  ('steam', 'header_capsule_920x430_C', 920, 430, 'k2_seven_lords', 0.5, 0.36, 1.0, 0.5, 0.50, 0.58, 0.55, 'cover'),
  ('steam', 'small_capsule_462x174_A', 462, 174, 'k1_party_vs_satan', 0.5, 0.42, 1.0, 0.5, 0.50, 0.90, 0.72, 'cover'),
  ('steam', 'small_capsule_462x174_B', 462, 174, 'k4_loot_party', 0.5, 0.75, 1.0, 0.5, 0.50, 0.90, 0.72, 'cover'),
  ('steam', 'main_capsule_1232x706_A', 1232, 706, 'k1_party_vs_satan', 0.5, 0.5, 1.0, 0.5, 0.13, 0.50, 0.7, 'cover'),
  ('steam', 'main_capsule_1232x706_B', 1232, 706, 'k4_loot_party', 0.5, 0.5, 1.0, 0.5, 0.11, 0.48, 0.8, 'cover'),
  ('steam', 'main_capsule_1232x706_C', 1232, 706, 'k2_seven_lords', 0.5, 0.5, 1.0, 0.5, 0.47, 0.52, 0.5, 'cover'),
  ('steam', 'vertical_capsule_748x896_A', 748, 896, 'k3_vertical_hero', 0.5, 0.55, 1.0, 0.5, 0.09, 0.86, 0.8, 'cover'),
  ('steam', 'vertical_capsule_748x896_B', 748, 896, 'k1_party_vs_satan', 0.5, 0.55, 1.0, 0.5, 0.10, 0.86, 0.85, 'cover'),
  ('steam', 'page_background_1438x810', 1438, 810, 'k1_party_vs_satan', 0.5, 0.5, 1.0, None, None, None, None, 'ambient'),
  # ---- Steam library
  ('steam_library', 'library_capsule_600x900_A', 600, 900, 'k3_vertical_hero', 0.5, 0.5, 1.0, 0.5, 0.085, 0.86, 0.8, 'cover'),
  ('steam_library', 'library_capsule_600x900_B', 600, 900, 'k2_seven_lords', 0.5, 0.5, 1.0, 0.5, 0.40, 0.86, 0.6, 'cover'),
  ('steam_library', 'library_header_920x430', 920, 430, 'k1_party_vs_satan', 0.5, 0.47, 1.0, 0.5, 0.17, 0.56, 0.75, 'cover'),
  ('steam_library', 'library_hero_3840x1240_notext', 3840, 1240, 'k1_party_vs_satan', 0.5, 0.60, 1.0, None, None, None, None, 'cover'),
  # ---- itch.io
  ('itchio', 'cover_630x500_A', 630, 500, 'k1_party_vs_satan', 0.5, 0.5, 1.0, 0.5, 0.13, 0.80, 0.8, 'cover'),
  ('itchio', 'cover_630x500_B', 630, 500, 'k4_loot_party', 0.5, 0.5, 1.0, 0.5, 0.12, 0.80, 0.85, 'cover'),
  ('itchio', 'cover_630x500_C', 630, 500, 'k3_vertical_hero', 0.5, 0.36, 1.0, 0.5, 0.12, 0.80, 0.85, 'cover'),
  # ---- CrazyGames (title only, no borders)
  ('crazygames', 'landscape_1920x1080_A', 1920, 1080, 'k1_party_vs_satan', 0.5, 0.5, 1.0, 0.5, 0.13, 0.48, 0.7, 'cover'),
  ('crazygames', 'landscape_1920x1080_B', 1920, 1080, 'k4_loot_party', 0.5, 0.5, 1.0, 0.5, 0.11, 0.46, 0.8, 'cover'),
  ('crazygames', 'portrait_800x1200_A', 800, 1200, 'k3_vertical_hero', 0.5, 0.5, 1.0, 0.5, 0.085, 0.86, 0.8, 'cover'),
  ('crazygames', 'portrait_800x1200_B', 800, 1200, 'k2_seven_lords', 0.5, 0.5, 1.0, 0.5, 0.40, 0.86, 0.6, 'cover'),
  ('crazygames', 'square_800x800_A', 800, 800, 'k1_party_vs_satan', 0.5, 0.5, 1.0, 0.5, 0.12, 0.80, 0.8, 'cover'),
  ('crazygames', 'square_800x800_B', 800, 800, 'k3_vertical_hero', 0.5, 0.30, 1.0, 0.5, 0.12, 0.80, 0.85, 'cover'),
]

def render(spec):
    plat, name, W, H, art, fx, fy, zoom, lcx, lcy, lwf, scrim, mode = spec
    src = ART[art]
    img = crop_cover(src, W, H, fx, fy, zoom)
    if mode == 'ambient':
        img = ImageEnhance.Brightness(img.filter(ImageFilter.GaussianBlur(6))).enhance(0.5)
    else:
        img = vignette(img, 0.35)
        if W > src.width * 0.9: img = sharpen(img, 1.0)
    if lcx is not None:
        img = place_logo(img, lcx, lcy, W * lwf, scrim)
    d = os.path.join(OUT, plat); os.makedirs(d, exist_ok=True)
    p = os.path.join(d, name + ('.jpg' if W * H > 2_000_000 else '.png'))
    if p.endswith('.jpg'): img.save(p, quality=92)
    else: img.save(p, optimize=True)
    return p

if __name__ == '__main__':
    only = sys.argv[2:]
    for s in SPECS:
        if only and not any(o in s[1] for o in only): continue
        print(render(s))
    # library logo (transparent)
    d = os.path.join(OUT, 'steam_library'); os.makedirs(d, exist_ok=True)
    lg = LOGO.resize((1280, int(LOGO.height * 1280 / LOGO.width)), Image.LANCZOS); lg.save(os.path.join(d, 'library_logo_1280w_transparent.png'))
