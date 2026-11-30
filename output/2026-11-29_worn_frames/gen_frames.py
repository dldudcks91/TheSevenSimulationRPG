"""Worn 9-slice frames for the selection mark (sky blue) and the mission guide ring (orange).
Drawn procedurally. Noise is periodic with the edge-tile length E; edges use `border-image-repeat: repeat`
(tiles keep their size — `round` squeezed a long tile into a 20px icon edge and turned it to fizz).
Output: art/<variant>_<color>[_thin].png at 2x CSS px + meta.json (slice/width/outset in CSS px)."""
import json, os
import numpy as np
from PIL import Image

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'art')
os.makedirs(OUT, exist_ok=True)
SS = 4          # supersample (px per CSS px while drawing)
FINAL = 2       # final asset px per CSS px
BLUE, ORANGE = (0x40, 0xa0, 0xf8), (0xf8, 0xb8, 0x30)


def torus_noise(P, sig_x, sig_y, seed):
    rng = np.random.default_rng(seed)
    w = rng.standard_normal((P, P))
    fy = np.fft.fftfreq(P)[:, None]; fx = np.fft.fftfreq(P)[None, :]
    H = np.exp(-2 * (np.pi ** 2) * ((fx * sig_x) ** 2 + (fy * sig_y) ** 2))
    n = np.real(np.fft.ifft2(np.fft.fft2(w) * H))
    n -= n.min(); n /= n.max()
    return n


def field(P, N, off, sx, sy, seed):
    n = torus_noise(P, sx * SS, sy * SS, seed)
    idx = (np.arange(N) - off) % P
    return n[np.ix_(idx, idx)]


def ss(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)


def downsample(rgba, n_css):
    a = rgba.astype(float)
    pm = a.copy(); pm[..., :3] *= a[..., 3:4] / 255
    sz = (n_css * FINAL, n_css * FINAL)
    ch = [np.asarray(Image.fromarray(pm[..., i].astype(np.float32), 'F').resize(sz, Image.LANCZOS)) for i in range(4)]
    out = np.dstack(ch)
    al = np.clip(out[..., 3], 0, 255)
    rgb = np.where(al[..., None] > 0, out[..., :3] * 255 / np.maximum(al[..., None], 1e-3), 0)
    return Image.fromarray(np.dstack([np.clip(rgb, 0, 255), al]).astype(np.uint8), 'RGBA')


def grid(s, E):
    n_css = 2 * s + E
    N, P = n_css * SS, E * SS
    y, x = np.mgrid[0:N, 0:N].astype(float) + 0.5
    return n_css, N, P, x / SS, y / SS, s * SS


def pack(color, shade, alpha, black=None):
    rgb = np.clip(np.array(color, float)[None, None, :] * shade[..., None], 0, 255)
    if black is not None:
        rgb = rgb * (1 - black[..., None])
    return np.dstack([rgb, np.clip(alpha, 0, 1) * 255]).astype(np.uint8)


# ── A 닳은 칠 — the same rectangle; edges barely wobble, paint has worn thin in scattered stretches, a few nicks
def worn(color, T, E, seed):
    m = 1; s = m + T + 3
    n_css, N, P, X, Y, off = grid(s, E)
    f = lambda sx, sy, k: field(P, N, off, sx, sy, seed + k)
    d = np.minimum.reduce([X, Y, n_css - X, n_css - Y])
    outer = m + (f(9, 9, 1) - 0.5) * 0.9
    inner = m + T + (f(9, 9, 2) - 0.5) * 1.0
    band = ss(outer - 0.35, outer + 0.35, d) * (1 - ss(inner - 0.35, inner + 0.35, d))
    zone = ss(0.58, 0.72, f(12, 12, 3))                  # stretches where the paint wore thin
    chip = ss(0.52, 0.62, f(0.7, 0.7, 4)) * zone          # flaking inside those stretches
    nick = ss(0.88, 0.93, f(1.6, 1.6, 5))                 # rare nicks anywhere
    grain = f(0.6, 0.6, 6)
    a = band * (1 - 0.82 * chip) * (1 - 0.8 * nick) * (0.88 + 0.12 * grain)
    shade = 0.86 + 0.24 * f(3, 3, 7) - 0.16 * zone
    return pack(color, shade, a), dict(slice=s, width=s, outset=m, ncss=n_css, repeat='repeat')


# ── B 쇠 모서리 — four bevelled iron L-brackets with a dark keyline; a thin worn thread runs between them
def corner(color, T, E, seed, L):
    m = 1; s = m + L + 1
    n_css, N, P, X, Y, off = grid(s, E)
    f = lambda sx, sy, k: field(P, N, off, sx, sy, seed + k)
    fx = np.minimum(X, n_css - X); fy = np.minimum(Y, n_css - Y)
    tipj = (f(1.2, 1.2, 1) - 0.5) * 2.0                  # ragged arm ends
    Lh = L + tipj
    arm_h = (fy >= m) & (fy <= m + T) & (fx >= m) & (fx <= m + Lh)
    arm_v = (fx >= m) & (fx <= m + T) & (fy >= m) & (fy <= m + Lh)
    br = (arm_h | arm_v)
    depth = np.where(arm_h & ~arm_v, (fy - m) / T, np.where(arm_v & ~arm_h, (fx - m) / T, np.minimum(fx - m, fy - m) / T))
    bevel = 1.2 - 0.6 * np.clip(depth, 0, 1)
    pits = ss(0.64, 0.70, f(0.55, 0.55, 2))
    scratch = ss(0.80, 0.86, f(4.0, 0.35, 3)) + ss(0.80, 0.86, f(0.35, 4.0, 4))
    shade = (0.78 + 0.30 * f(2, 2, 5)) * bevel - 0.30 * pits + 0.25 * np.clip(scratch, 0, 1)
    a_br = br * (1 - 0.6 * pits)
    kw = 0.8
    key_h = (fy >= m - kw) & (fy <= m + T + kw) & (fx >= m - kw) & (fx <= m + Lh + kw)
    key_v = (fx >= m - kw) & (fx <= m + T + kw) & (fy >= m - kw) & (fy <= m + Lh + kw)
    key = ((key_h | key_v) & ~br).astype(float) * 0.9
    d = np.minimum.reduce([X, Y, n_css - X, n_css - Y])
    thread = (np.abs(d - (m + T / 2)) <= 0.55) * (0.18 + 0.42 * ss(0.35, 0.6, f(10, 10, 6))) * ~(key_h | key_v)
    a = np.maximum.reduce([a_br, key, thread])
    black = np.where(key > 0, 1.0, 0.0)
    return pack(color, shade, a, black), dict(slice=s, width=s, outset=m, ncss=n_css, repeat='repeat')


# ── C 거친 붓 — four ink strokes: uneven width, dry-brush streaks, ends overshoot and cross at the corners
def brush(color, T, E, seed, over):
    m = over + 1; s = m + T + 4
    n_css, N, P, X, Y, off = grid(s, E)
    f = lambda sx, sy, k: field(P, N, off, sx, sy, seed + k)
    alpha = np.zeros_like(X); shade = np.ones_like(X)
    for k, side in enumerate(('top', 'bottom', 'left', 'right')):
        h = side in ('top', 'bottom')
        along = X if h else Y
        across = {'top': Y, 'bottom': n_css - Y, 'left': X, 'right': n_css - X}[side]
        wob, wid = f(22, 22, 10 * k + 1), f(10, 10, 10 * k + 2)
        streak = f(9, 0.35, 10 * k + 3) if h else f(0.35, 9, 10 * k + 3)
        centre = m + T / 2 + (wob - 0.5) * 1.0
        half = (T / 2) * (0.8 + 0.45 * wid)
        band = 1 - ss(half - 0.4, half + 0.4, np.abs(across - centre))
        a0, a1 = m - over + 0.5, n_css - (m - over + 0.5)
        taper = ss(a0, a0 + 3.5, along) * (1 - ss(a1 - 3.5, a1, along))
        edge = np.abs(across - centre) / np.maximum(half, 0.1)          # streaks bite more at the stroke edge
        dry = ss(0.30 + 0.25 * edge, 0.45 + 0.25 * edge, streak)
        a = band * taper * (0.30 + 0.70 * dry)
        better = a > alpha
        shade = np.where(better, 0.82 + 0.30 * streak, shade)
        alpha = np.maximum(alpha, a)
    return pack(color, shade, alpha), dict(slice=s, width=s, outset=m, ncss=n_css, repeat='repeat')


JOBS = {
    # name: (fn, color, T, E, extra)
    'worn_blue': (worn, BLUE, 3, 64, {}), 'worn_orange': (worn, ORANGE, 3, 160, {}), 'worn_orange_thin': (worn, ORANGE, 2, 160, {}),
    'corner_blue': (corner, BLUE, 3, 64, {'L': 9}), 'corner_orange': (corner, ORANGE, 3, 160, {'L': 14}), 'corner_orange_thin': (corner, ORANGE, 2, 160, {'L': 8}),
    'brush_blue': (brush, BLUE, 3, 64, {'over': 3}), 'brush_orange': (brush, ORANGE, 3, 160, {'over': 4}), 'brush_orange_thin': (brush, ORANGE, 2, 160, {'over': 2}),
}
META = {}
for i, (name, (fn, col, T, E, kw)) in enumerate(JOBS.items()):
    rgba, meta = fn(col, T, E, seed=31 + 17 * i, **kw)
    im = downsample(rgba, meta['ncss'])
    path = os.path.join(OUT, f'{name}.png'); im.save(path)
    META[name] = {**meta, 'file': path}
json.dump(META, open(os.path.join(OUT, 'meta.json'), 'w'), indent=1)
print(json.dumps({k: {kk: v for kk, v in m.items() if kk != 'file'} for k, m in META.items()}))
