"""낡은 네모(A 닳은 칠) 설치본 전부를 **변 조각이 긴 판**으로 다시 그린다 (2026-11-30 사용자 「길게 뽑아야되는 모든곳에 길게 뽑아서 넣어줄래? 예를들어서 스테이지 hover」 · ADR-1484).
옛 그림은 변 조각이 64px(하늘 · 죄종 · 등급) · 160px(주황)이라 긴 칸(원정 장소 줄 약 1200px 등)의 변을 따라 같은 닳은 자국이 같은 간격으로 되풀이됐다.
새 그림은 가로 변 조각 1320px · 세로 변 조각 320px — 화면의 어느 칸보다 길어 한 변 안에서 되풀이가 없다(짧은 칸은 조각 가운데만 보인다).
**파일 이름 · 9-slice 자리(slice · width · outset) · 색 · 굵기는 그대로**라 style.css 는 안 바뀐다 — `gen_frames.py` · `gen_sin_frames.py` · `gen_grade_frames.py` 가
그리던 설치본을 이 스크립트가 덮어쓴다(그 셋을 다시 돌리면 짧은 조각으로 돌아간다 — 다시 그릴 땐 이걸 돌린다).
결의 퍼짐은 옛 그림에 맞춘다 — 노이즈 판이 크면 0~1 로 펼 때 값이 가운데로 몰려 닳은 자리가 줄어드므로, 옛 그림이 쓴 정사각 노이즈(같은 시드 · 같은 조각 길이)의
최솟값 · 최댓값을 표준편차 단위로 재서 같은 눈금으로 편다(`gen_sin_lines.py` 와 같은 길).
실행: python output/2026-11-29_worn_frames/gen_long_frames.py"""
import os
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, '..', '..'))
SKINS = os.path.join(ROOT, 'src', 'assets', 'art', 'skins')
FRAMES = os.path.join(HERE, 'frames')

src = open(os.path.join(HERE, 'gen_frames.py'), encoding='utf-8').read()
ns = {'__file__': os.path.join(HERE, 'gen_frames.py')}
exec(src[:src.index('JOBS = {')], ns)
SS, FINAL, ss, pack = ns['SS'], ns['FINAL'], ns['ss'], ns['pack']

EX, EY = 1320, 320   # 새 변 조각 길이(CSS px) — 가로 · 세로

SINS = {'wrath': '#e03030', 'envy': '#30b050', 'greed': '#d0a020', 'sloth': '#7087a8',
        'gluttony': '#e07020', 'lust': '#e03080', 'pride': '#8040e0'}
GRADES = {'normal': '#D8D8D8', 'magic': '#4169E1', 'rare': '#FFD700'}
BLUE, ORANGE = '#40a0f8', '#f8b830'

# (굵기 T, 옛 조각 길이, 옛 시드) → [(설치본 이름, 색)]
JOBS = [
    ((3, 64, 31), [('frame_worn_blue', BLUE)] + [(f'frame_worn_{k}', v) for k, v in SINS.items()]
                  + [(f'frame_worn_grade_{k}', v) for k, v in GRADES.items()]),
    ((2, 64, 31), [('frame_worn_blue_thin', BLUE)] + [(f'frame_worn_{k}_thin', v) for k, v in SINS.items()]),
    ((3, 160, 31 + 17 * 1), [('frame_worn_orange', ORANGE)]),
    ((2, 160, 31 + 17 * 2), [('frame_worn_orange_thin', ORANGE)]),
]


def raw_noise(px, py, sig_x, sig_y, seed):
    rng = np.random.default_rng(seed)
    w = rng.standard_normal((py, px))
    fy = np.fft.fftfreq(py)[:, None]; fx = np.fft.fftfreq(px)[None, :]
    H = np.exp(-2 * (np.pi ** 2) * ((fx * sig_x) ** 2 + (fy * sig_y) ** 2))
    return np.real(np.fft.ifft2(np.fft.fft2(w) * H))


def shape(T, e_ref, seed):
    """`gen_frames.worn` 과 같은 식 — 판이 가로 · 세로로 다르고(조각 EX × EY) 노이즈 눈금을 옛 정사각 판에 맞춘다"""
    m = 1; s = m + T + 3
    nxc, nyc = 2 * s + EX, 2 * s + EY
    Nx, Ny, Px, Py, off = nxc * SS, nyc * SS, EX * SS, EY * SS, s * SS
    X = (np.arange(Nx, dtype=float) + 0.5)[None, :] / SS
    Y = (np.arange(Ny, dtype=float) + 0.5)[:, None] / SS
    ix, iy = (np.arange(Nx) - off) % Px, (np.arange(Ny) - off) % Py
    P = e_ref * SS

    def f(sx, sy, k):
        ref = raw_noise(P, P, sx * SS, sy * SS, seed + k)
        zmin, zmax = (ref.min() - ref.mean()) / ref.std(), (ref.max() - ref.mean()) / ref.std()
        n = raw_noise(Px, Py, sx * SS, sy * SS, seed + 100 + k)
        z = (n - n.mean()) / n.std()
        return np.clip((z[np.ix_(iy, ix)] - zmin) / (zmax - zmin), 0, 1)

    d = np.minimum(np.minimum(X, nxc - X), np.minimum(Y, nyc - Y))
    outer = m + (f(9, 9, 1) - 0.5) * 0.9
    inner = m + T + (f(9, 9, 2) - 0.5) * 1.0
    band = ss(outer - 0.35, outer + 0.35, d) * (1 - ss(inner - 0.35, inner + 0.35, d))
    zone = ss(0.58, 0.72, f(12, 12, 3))
    chip = ss(0.52, 0.62, f(0.7, 0.7, 4)) * zone
    nick = ss(0.88, 0.93, f(1.6, 1.6, 5))
    grain = f(0.6, 0.6, 6)
    a = band * (1 - 0.82 * chip) * (1 - 0.8 * nick) * (0.88 + 0.12 * grain)
    sh = 0.86 + 0.24 * f(3, 3, 7) - 0.16 * zone
    return sh, a, (nxc, nyc)


def downsample(rgba, size_css):
    a = rgba.astype(float)
    pm = a.copy(); pm[..., :3] *= a[..., 3:4] / 255
    sz = (size_css[0] * FINAL, size_css[1] * FINAL)
    ch = [np.asarray(Image.fromarray(pm[..., i].astype(np.float32)).resize(sz, Image.LANCZOS)) for i in range(4)]
    out = np.dstack(ch)
    al = np.clip(out[..., 3], 0, 255)
    rgb = np.where(al[..., None] > 0, out[..., :3] * 255 / np.maximum(al[..., None], 1e-3), 0)
    return Image.fromarray(np.dstack([np.clip(rgb, 0, 255), al]).astype(np.uint8))


for (T, e_ref, seed), outs in JOBS:
    sh, a, size = shape(T, e_ref, seed)
    for name, hexc in outs:
        col = tuple(int(hexc[k:k + 2], 16) for k in (1, 3, 5))
        im = downsample(pack(col, sh, a), size)
        im.save(os.path.join(FRAMES, f'{name}_long.png'))
        p = os.path.join(SKINS, f'{name}.webp')
        im.save(p, lossless=True, quality=100, method=6)
        print(name, T, im.size, os.path.getsize(p))
