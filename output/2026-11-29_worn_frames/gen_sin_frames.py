"""죄종 색 낡은 네모(A 닳은 칠) 일곱 장 — 원정의 장소 줄 · 상단바 부대 칸에 쓴다 (2026-11-30 사용자 「각 죄종색에 맞는 걸로」 · ADR-1454 · ADR-1455).
`gen_frames.py` 의 그리기 함수(`worn`)를 그대로 쓰고 **하늘 그림(worn_blue)과 같은 시드 · 굵기 · 길이**로 색만 바꿔 그린다 — 모양이 하늘 그림과 같다.
색 = `src/ui/mock.js:SINS[*].color` (바뀌면 여기를 고치고 다시 돌린다).
출력 = `frames/worn_<죄종>.png` + 게임 설치본 `src/assets/art/skins/frame_worn_<죄종>.webp`(무손실).
실행: python output/2026-11-29_worn_frames/gen_sin_frames.py  (먼저 하늘 그림을 다시 그려 설치본과 픽셀이 같은지 대조한다)"""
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
worn, downsample = ns['worn'], ns['downsample']
SEED_BLUE = 31   # gen_frames.py JOBS 의 첫 줄(worn_blue)이 받는 시드 = 31 + 17 * 0

SINS = {'wrath': '#e03030', 'envy': '#30b050', 'greed': '#d0a020', 'sloth': '#7087a8',
        'gluttony': '#e07020', 'lust': '#e03080', 'pride': '#8040e0'}


def draw(color):
    rgba, meta = worn(color, 3, 64, seed=SEED_BLUE)
    return downsample(rgba, meta['ncss'])


# 대조 — 같은 시드로 그린 하늘 그림이 설치본과 같아야 모양이 같다
blue = np.asarray(draw(ns['BLUE']).convert('RGBA'), dtype=int)
inst = np.asarray(Image.open(os.path.join(SKINS, 'frame_worn_blue.webp')).convert('RGBA'), dtype=int)
diff = None
if blue.shape == inst.shape:   # 완전 투명 픽셀의 RGB 는 안 본다 — 알파 + 보이는 픽셀의 색만
    vis = (blue[..., 3] > 8) & (inst[..., 3] > 8)
    diff = max(np.abs(blue[..., 3] - inst[..., 3]).max(), np.abs(blue[..., :3] - inst[..., :3])[vis].max())
print('blue check - shape', blue.shape, inst.shape, 'max diff', diff)
assert diff is not None and diff <= 2, 'gen_frames.py 의 하늘 그림이 설치본과 다르다 — 시드 · 인자를 확인'

for sin, hexc in SINS.items():
    col = tuple(int(hexc[k:k + 2], 16) for k in (1, 3, 5))
    im = draw(col)
    im.save(os.path.join(FRAMES, f'worn_{sin}.png'))
    im.save(os.path.join(SKINS, f'frame_worn_{sin}.webp'), lossless=True, quality=100, method=6)
    print(sin, hexc, im.size)

# 2px 판(`_thin`) — 출정 창의 작은 버튼(편성 부대 · 출발 칸 · 반복 원정 · 높이 25 ~ 36px)용 [2026-11-30 사용자 「굵기는 각 크기에 맞춰서」 · ADR-1459].
#   굵기 2 · 변 조각 길이 64(하늘 그림과 같다 · 작은 버튼 변에 맞다) · CSS = slice 12 / 6px / 1px.
#   `blue` = 고른 색 하늘(style.css `--color-info` 값 · gen_frames.py BLUE) — 반복 원정의 켠 테두리 [2026-11-30 사용자 「밖에서 쓰는 하늘색」 · ADR-1474 — 옛 켜기 초록 `toggle`]
THIN = {**SINS, 'blue': '#40a0f8'}
for name, hexc in THIN.items():
    col = tuple(int(hexc[k:k + 2], 16) for k in (1, 3, 5))
    rgba, meta = worn(col, 2, 64, seed=SEED_BLUE)
    im = downsample(rgba, meta['ncss'])
    im.save(os.path.join(FRAMES, f'worn_{name}_thin.png'))
    im.save(os.path.join(SKINS, f'frame_worn_{name}_thin.webp'), lossless=True, quality=100, method=6)
    print(name, 'thin', hexc, im.size, 'slice/width/outset css =', meta['slice'], meta['width'], meta['outset'])
