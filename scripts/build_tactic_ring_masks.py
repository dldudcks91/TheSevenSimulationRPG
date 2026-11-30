"""Tactic card ring masks — the dark circular line around each badge, as an alpha mask (SCREEN_DESIGN §15 · ADR-1473).

  icons_source/tactics/<card_id>.png (512)  ->  icons_source/tactics/ring_masks/<card_id>.png (512, white + alpha)
                                            ->  icons/tactics/ring_masks/<card_id>.webp (256, same encoding as build_icons.py)

The screen paints the mask in the card's grade colour over the art (`app.js:tacticImg` · `.tc-ring`).
Run after adding or replacing a card picture:  python scripts/build_tactic_ring_masks.py [card_id ...]
  --preview <png>  also writes a sheet of every badge with its ring tinted purple, to eyeball the fit.

How the ring is found: for each angle, walk inward from the badge's outer edge while the pixel stays dark (luminance < 50).
Figures touching the ring would lengthen that run, so each angle's thickness is held to the local (~18°) median ±1px.
A pixel in that band is masked by its alpha × darkness (luminance 15 -> full, 60 -> none), so the soft edges follow the art.
Requires Pillow + numpy.
"""

from __future__ import annotations

import io
import math
import sys
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "src/assets/art/icons_source/tactics"
SRC_OUT = SRC / "ring_masks"
OUT = ROOT / "src/assets/art/icons/tactics/ring_masks"
SIZE = 256
ANGLES = 2048
DARK = 50            # the ring is darker than this
WINDOW = 50          # ± angles for the local median thickness (≈ 18°)


def encode(im: Image.Image) -> bytes:
    best = None
    for kw in (dict(lossless=True, method=6), dict(quality=90, alpha_quality=100, method=6)):
        buf = io.BytesIO()
        im.save(buf, "WEBP", **kw)
        data = buf.getvalue()
        if best is None or len(data) < len(best):
            best = data
    return best


def ring_alpha(im: Image.Image) -> np.ndarray:
    a = np.asarray(im.convert("RGBA"), dtype=np.float32)
    alpha = a[..., 3]
    lum = a[..., 0] * .299 + a[..., 1] * .587 + a[..., 2] * .114
    h, w = alpha.shape
    ys, xs = np.nonzero(alpha > 128)
    cx, cy = xs.mean(), ys.mean()
    r_out = np.zeros(ANGLES)
    r_in = np.zeros(ANGLES)
    for i in range(ANGLES):
        t = 2 * math.pi * i / ANGLES
        c, s = math.cos(t), math.sin(t)
        r, edge = min(w, h) / 2 + 4, None
        while r > 0:
            x, y = int(round(cx + r * c)), int(round(cy + r * s))
            if 0 <= x < w and 0 <= y < h:
                if edge is None and alpha[y, x] > 128:
                    edge = r
                if edge is not None and lum[y, x] >= DARK:
                    break
            r -= .5
        r_out[i], r_in[i] = edge or 0, r
    th = r_out - r_in
    pad = np.concatenate([th[-WINDOW:], th, th[:WINDOW]])
    ref = np.array([np.median(pad[i:i + 2 * WINDOW + 1]) for i in range(ANGLES)])
    r_in = r_out - np.clip(th, ref - 1, ref + 1)
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    dx, dy = xx - cx, yy - cy
    rad = np.hypot(dx, dy)
    idx = np.round((np.arctan2(dy, dx) % (2 * math.pi)) / (2 * math.pi) * ANGLES).astype(int) % ANGLES
    band = (rad >= r_in[idx] - 1) & (rad <= r_out[idx] + 3)
    dark = np.clip((60 - lum) / 45, 0, 1)
    return (np.where(band, alpha / 255 * dark, 0) * 255).round().astype(np.uint8)


def main(argv: list[str]) -> None:
    preview = None
    if "--preview" in argv:
        k = argv.index("--preview")
        preview = Path(argv[k + 1])
        argv = argv[:k] + argv[k + 2:]
    ids = argv or sorted(p.stem for p in SRC.glob("*.png"))
    SRC_OUT.mkdir(parents=True, exist_ok=True)
    OUT.mkdir(parents=True, exist_ok=True)
    tiles = []
    for cid in ids:
        art = Image.open(SRC / f"{cid}.png").convert("RGBA")
        m = ring_alpha(art)
        mask = Image.merge("LA", (Image.new("L", art.size, 255), Image.fromarray(m)))
        mask.save(SRC_OUT / f"{cid}.png")
        (OUT / f"{cid}.webp").write_bytes(encode(mask.convert("RGBA").resize((SIZE, SIZE), Image.LANCZOS)))
        print(f"ring  {cid}")
        if preview:
            tint = Image.new("RGBA", art.size, (163, 53, 238, 255))
            tint.putalpha(Image.fromarray(m))
            bg = Image.new("RGBA", art.size, (30, 30, 34, 255))
            tiles.append(Image.alpha_composite(bg, Image.alpha_composite(art, tint)).resize((160, 160), Image.LANCZOS))
    if preview and tiles:
        cols = 6
        sheet = Image.new("RGBA", (cols * 164, math.ceil(len(tiles) / cols) * 164), (30, 30, 34, 255))
        for i, t in enumerate(tiles):
            sheet.paste(t, ((i % cols) * 164 + 2, (i // cols) * 164 + 2))
        sheet.save(preview)


if __name__ == "__main__":
    main(sys.argv[1:])
