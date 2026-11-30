"""Primary-action button art (comparison board, 2026-11-30).
B: red worn-paint thin frame — the same `worn` recipe as output/2026-11-29_worn_frames/gen_frames.py (A 닳은 칠), red.
C: iron rim (9-slice, border only) + blood-lacquer fill tile (periodic, background-repeat).
Output: art/*.png at 2x CSS px + meta.json."""
import json, os
import numpy as np
from PIL import Image

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'art')
os.makedirs(OUT, exist_ok=True)
SS = 4
FINAL = 2
RED = (0xc8, 0x34, 0x2c)


def torus_noise(Py, Px, sig_x, sig_y, seed):
    rng = np.random.default_rng(seed)
    w = rng.standard_normal((Py, Px))
    fy = np.fft.fftfreq(Py)[:, None]; fx = np.fft.fftfreq(Px)[None, :]
    H = np.exp(-2 * (np.pi ** 2) * ((fx * sig_x) ** 2 + (fy * sig_y) ** 2))
    n = np.real(np.fft.ifft2(np.fft.fft2(w) * H))
    n -= n.min(); n /= n.max()
    return n


def ss(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)


def downsample(rgba, w_css, h_css):
    a = rgba.astype(float)
    pm = a.copy(); pm[..., :3] *= a[..., 3:4] / 255
    sz = (w_css * FINAL, h_css * FINAL)
    ch = [np.asarray(Image.fromarray(pm[..., i].astype(np.float32), 'F').resize(sz, Image.LANCZOS)) for i in range(4)]
    out = np.dstack(ch)
    al = np.clip(out[..., 3], 0, 255)
    rgb = np.where(al[..., None] > 0, out[..., :3] * 255 / np.maximum(al[..., None], 1e-3), 0)
    return Image.fromarray(np.dstack([np.clip(rgb, 0, 255), al]).astype(np.uint8), 'RGBA')


def square_grid(s, E):
    n_css = 2 * s + E
    N, P = n_css * SS, E * SS
    y, x = np.mgrid[0:N, 0:N].astype(float) + 0.5
    return n_css, N, P, x / SS, y / SS, s * SS


def sq_field(P, N, off, sx, sy, seed):
    n = torus_noise(P, P, sx * SS, sy * SS, seed)
    idx = (np.arange(N) - off) % P
    return n[np.ix_(idx, idx)]


def pack(color, shade, alpha):
    rgb = np.clip(np.array(color, float)[None, None, :] * shade[..., None], 0, 255)
    return np.dstack([rgb, np.clip(alpha, 0, 1) * 255]).astype(np.uint8)


# ── B — worn paint, thin (identical recipe to gen_frames.worn)
def worn(color, T, E, seed):
    m = 1; s = m + T + 3
    n_css, N, P, X, Y, off = square_grid(s, E)
    f = lambda sx, sy, k: sq_field(P, N, off, sx, sy, seed + k)
    d = np.minimum.reduce([X, Y, n_css - X, n_css - Y])
    outer = m + (f(9, 9, 1) - 0.5) * 0.9
    inner = m + T + (f(9, 9, 2) - 0.5) * 1.0
    band = ss(outer - 0.35, outer + 0.35, d) * (1 - ss(inner - 0.35, inner + 0.35, d))
    zone = ss(0.58, 0.72, f(12, 12, 3))
    chip = ss(0.52, 0.62, f(0.7, 0.7, 4)) * zone
    nick = ss(0.88, 0.93, f(1.6, 1.6, 5))
    grain = f(0.6, 0.6, 6)
    a = band * (1 - 0.82 * chip) * (1 - 0.8 * nick) * (0.88 + 0.12 * grain)
    shade = 0.86 + 0.24 * f(3, 3, 7) - 0.16 * zone
    return pack(color, shade, a), dict(slice=s * FINAL, width=s, outset=m, w=n_css, h=n_css)


# ── C rim — keyline · bevelled iron band · inner shadow; centre transparent (the fill is the background)
def iron_rim(E, seed):
    s = 4
    n_css, N, P, X, Y, off = square_grid(s, E)
    f = lambda sx, sy, k: sq_field(P, N, off, sx, sy, seed + k)
    dt, dl, db, dr = Y, X, n_css - Y, n_css - X
    d = np.minimum.reduce([dt, dl, db, dr])
    side = np.argmin(np.stack([dt, dl, db, dr]), axis=0)
    bevel = np.choose(side, [1.30, 1.10, 0.55, 0.72])
    key = 1 - ss(0.85, 1.15, d)                          # dark keyline
    rim = ss(0.85, 1.15, d) * (1 - ss(2.85, 3.15, d))   # iron band
    shadow = ss(2.85, 3.15, d) * (1 - ss(3.6, 4.0, d))   # inner shadow onto the lacquer
    grain = f(0.5, 0.5, 1); pits = ss(0.66, 0.74, f(0.6, 0.6, 2)); rust = ss(0.55, 0.75, f(6, 6, 3))
    nick = ss(0.90, 0.95, f(1.4, 1.4, 4))
    iron = np.array([0x6c, 0x66, 0x5e], float)
    rustc = np.array([0x6a, 0x3a, 0x26], float)
    base = iron[None, None, :] * (1 - 0.5 * rust[..., None]) + rustc[None, None, :] * (0.5 * rust[..., None])
    shade = (0.78 + 0.34 * grain) * bevel - 0.35 * pits
    rgb_rim = base * shade[..., None]
    rgb = np.where(key[..., None] > 0.5, np.array([7, 6, 6], float)[None, None, :], rgb_rim)
    rgb = np.where((shadow > 0)[..., None] & (rim < 0.5)[..., None], 0, rgb)
    a = np.maximum.reduce([key, rim * (1 - 0.7 * nick), shadow * 0.55])
    out = np.dstack([np.clip(rgb, 0, 255), np.clip(a, 0, 1) * 255]).astype(np.uint8)
    return out, dict(slice=s * FINAL, width=s, outset=0, w=n_css, h=n_css)


# ── C fill — blood lacquer over iron, worn through in patches, fine scratches; seamless tile
def lacquer(Wc, Hc, seed):
    Px, Py = Wc * SS, Hc * SS
    f = lambda sx, sy, k: torus_noise(Py, Px, sx * SS, sy * SS, seed + k)
    low = f(10, 6, 1); worn_z = ss(0.64, 0.78, f(9, 5, 2)); chip = ss(0.55, 0.65, f(0.8, 0.8, 3)) * ss(0.5, 0.7, f(9, 5, 2))
    scratch = ss(0.80, 0.86, f(7, 0.3, 4)); grain = f(0.5, 0.5, 5)
    red = np.array([0x66, 0x14, 0x10], float); iron = np.array([0x2a, 0x25, 0x22], float)
    shade = 0.70 + 0.30 * low + 0.10 * (grain - 0.5)
    lac = red[None, None, :] * shade[..., None]
    t = np.clip(worn_z * 0.55 + chip * 0.9, 0, 1)[..., None]
    rgb = lac * (1 - t) + iron[None, None, :] * (0.85 + 0.3 * grain[..., None]) * t
    rgb = rgb + scratch[..., None] * 26
    a = np.full((Py, Px), 255.0)
    rgba = np.dstack([np.clip(rgb, 0, 255), a]).astype(np.uint8)
    return rgba, dict(w=Wc, h=Hc)


JOBS = {
    'b_worn_red_thin': lambda: worn(RED, 2, 64, 211),
    'c_iron_rim': lambda: iron_rim(48, 307),
    'c_lacquer': lambda: lacquer(96, 48, 401),
}
META = {}
for name, fn in JOBS.items():
    rgba, meta = fn()
    im = downsample(rgba, meta['w'], meta['h'])
    path = os.path.join(OUT, f'{name}.png'); im.save(path)
    META[name] = meta
json.dump(META, open(os.path.join(OUT, 'meta.json'), 'w'), indent=1)
print(json.dumps(META))
