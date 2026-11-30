"""죄종 색 낡은 선(A 닳은 칠) 일곱 장 — `D2 Min` 출정 창 머리 띠의 아랫줄 (2026-11-30 사용자 「조각 길게 뽑아서 다시 넣어봐」 · ADR-1479 · ADR-1483).
낡은 네모(`gen_frames.py` 의 `worn`)의 **아랫변만** 가로로 길게 그린 한 줄 그림이다 — 2px 판(`_thin`)과 같은 식 · 같은 굵기(2) · 같은 여백(바깥 1 · 안쪽 3).
네모 그림은 변 조각이 64px 라 띠(최대 약 1284px)를 따라 같은 닳은 자국이 열여덟 번 되풀이됐다 — 이 그림은 한 조각이 1320px 라 띠 안에서 되풀이가 없다.
결(노이즈)의 퍼짐은 네모 그림과 같게 맞춘다 — 노이즈 판이 크면 최댓값이 멀어져 0~1 로 펼 때 값이 가운데로 몰리므로(닳은 자리 · 흠집이 줄어든다),
하늘 네모(worn_blue · 시드 31)가 쓴 정사각 노이즈의 최솟값 · 최댓값을 표준편차 단위로 재서 같은 눈금으로 편다.
색 = `src/ui/mock.js:SINS[*].color` (gen_sin_frames.py 와 같다 · 바뀌면 여기를 고치고 다시 돌린다).
출력 = `frames/worn_<죄종>_line.png` + 게임 설치본 `src/assets/art/skins/frame_worn_<죄종>_line.webp`(무손실 · 2640 × 12 = CSS 1320 × 6 의 2배).
CSS = `border-image: <그림> 0 0 12 0 / 0 0 6px 0 / 0 0 1px 0 repeat` (style.css 「낡은 네모」 절).
실행: python output/2026-11-29_worn_frames/gen_sin_lines.py"""
import os
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, '..', '..'))
SKINS = os.path.join(ROOT, 'src', 'assets', 'art', 'skins')
FRAMES = os.path.join(HERE, 'frames')

# gen_frames.py 의 함수만 읽는다 — 그 파일 아래의 JOBS 실행부(시안 아홉 장 다시 쓰기)는 돌리지 않는다
src = open(os.path.join(HERE, 'gen_frames.py'), encoding='utf-8').read()
ns = {'__file__': os.path.join(HERE, 'gen_frames.py')}
exec(src[:src.index('JOBS = {')], ns)
SS, FINAL, ss, pack = ns['SS'], ns['FINAL'], ns['ss'], ns['pack']

SEED = 31          # 하늘 네모(worn_blue)의 시드 — 결의 종류(시드 + k)를 같게 쓴다
E_REF = 64         # 네모 그림의 변 조각 길이 — 노이즈 눈금을 여기서 잰다
L = 1320           # 이 그림의 길이(CSS px) — 출정 창 머리 띠(창 1300 − 여백 38 + 띠 넘침 22 = 1284)보다 길다
M, T = 1, 2        # 바깥 여백 · 굵기 — 2px 판과 같다
S = M + T + 3      # 그림 높이(CSS px) = 네모 그림의 조각 두께
PY = E_REF * SS    # 노이즈 판 세로 — 네모 그림의 노이즈 판과 같은 크기(결의 세로 퍼짐이 같다)

SINS = {'wrath': '#e03030', 'envy': '#30b050', 'greed': '#d0a020', 'sloth': '#7087a8',
        'gluttony': '#e07020', 'lust': '#e03080', 'pride': '#8040e0'}


def raw_noise(px, py, sig_x, sig_y, seed):
    """`gen_frames.torus_noise` 와 같은 필터 — 정규화만 뺀다(가로 · 세로 크기가 다를 수 있다)"""
    rng = np.random.default_rng(seed)
    w = rng.standard_normal((py, px))
    fy = np.fft.fftfreq(py)[:, None]; fx = np.fft.fftfreq(px)[None, :]
    H = np.exp(-2 * (np.pi ** 2) * ((fx * sig_x) ** 2 + (fy * sig_y) ** 2))
    return np.real(np.fft.ifft2(np.fft.fft2(w) * H))


def field(sx, sy, k, nx, ny):
    """네모 그림의 같은 결과 같은 눈금 — 정사각 판(E_REF)의 최솟값 · 최댓값을 표준편차 단위로 재서 긴 판에 그대로 쓴다"""
    ref = raw_noise(PY, PY, sx * SS, sy * SS, SEED + k)
    zmin, zmax = (ref.min() - ref.mean()) / ref.std(), (ref.max() - ref.mean()) / ref.std()
    n = raw_noise(L * SS, PY, sx * SS, sy * SS, SEED + 100 + k)
    z = (n - n.mean()) / n.std()
    return np.clip((z[:ny, :nx] - zmin) / (zmax - zmin), 0, 1)


def strip_shape():
    nx, ny = L * SS, S * SS
    y = (np.arange(ny, dtype=float) + 0.5)[:, None] / SS
    d = np.broadcast_to(S - y, (ny, nx))                    # 아랫변까지 거리 — 네모 그림 아랫변의 d 와 같다
    f = lambda sx, sy, k: field(sx, sy, k, nx, ny)
    outer = M + (f(9, 9, 1) - 0.5) * 0.9
    inner = M + T + (f(9, 9, 2) - 0.5) * 1.0
    band = ss(outer - 0.35, outer + 0.35, d) * (1 - ss(inner - 0.35, inner + 0.35, d))
    zone = ss(0.58, 0.72, f(12, 12, 3))
    chip = ss(0.52, 0.62, f(0.7, 0.7, 4)) * zone
    nick = ss(0.88, 0.93, f(1.6, 1.6, 5))
    grain = f(0.6, 0.6, 6)
    a = band * (1 - 0.82 * chip) * (1 - 0.8 * nick) * (0.88 + 0.12 * grain)
    shade = 0.86 + 0.24 * f(3, 3, 7) - 0.16 * zone
    return shade, a


def downsample(rgba):
    """`gen_frames.downsample` 과 같은 길(곱한 알파 · LANCZOS) — 가로 · 세로가 다른 판"""
    a = rgba.astype(float)
    pm = a.copy(); pm[..., :3] *= a[..., 3:4] / 255
    sz = (L * FINAL, S * FINAL)
    ch = [np.asarray(Image.fromarray(pm[..., i].astype(np.float32), 'F').resize(sz, Image.LANCZOS)) for i in range(4)]
    out = np.dstack(ch)
    al = np.clip(out[..., 3], 0, 255)
    rgb = np.where(al[..., None] > 0, out[..., :3] * 255 / np.maximum(al[..., None], 1e-3), 0)
    return Image.fromarray(np.dstack([np.clip(rgb, 0, 255), al]).astype(np.uint8), 'RGBA')


shade, alpha = strip_shape()
for sin, hexc in SINS.items():
    col = tuple(int(hexc[k:k + 2], 16) for k in (1, 3, 5))
    im = downsample(pack(col, shade, alpha))
    im.save(os.path.join(FRAMES, f'worn_{sin}_line.png'))
    im.save(os.path.join(SKINS, f'frame_worn_{sin}_line.webp'), lossless=True, quality=100, method=6)
    print(sin, hexc, im.size, os.path.getsize(os.path.join(SKINS, f'frame_worn_{sin}_line.webp')))
