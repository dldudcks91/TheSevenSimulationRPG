"""의뢰 등급 색 낡은 네모(A 닳은 칠) 세 장 — 진행 중 의뢰 카드의 고른 표시 (2026-11-30 사용자 「우리 쓰는박스」 · 「색은 해당 난이도 색으로」 · ADR-1471).
`gen_sin_frames.py` 와 같은 길 — `gen_frames.py` 의 그리기 함수(`worn`)를 **하늘 그림(worn_blue)과 같은 시드 · 굵기 3 · 길이 64**로 색만 바꿔 그린다.
색 = `src/ui/style.css` 의 `--rarity-normal` · `--rarity-magic` · `--rarity-rare` (바뀌면 여기를 고치고 다시 돌린다).
출력 = `frames/worn_grade_<등급>.png` + 게임 설치본 `src/assets/art/skins/frame_worn_grade_<등급>.webp`(무손실).
실행: python output/2026-11-29_worn_frames/gen_grade_frames.py  (먼저 하늘 그림을 다시 그려 설치본과 픽셀이 같은지 대조한다)"""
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

GRADES = {'normal': '#D8D8D8', 'magic': '#4169E1', 'rare': '#FFD700'}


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

for grade, hexc in GRADES.items():
    col = tuple(int(hexc[k:k + 2], 16) for k in (1, 3, 5))
    im = draw(col)
    im.save(os.path.join(FRAMES, f'worn_grade_{grade}.png'))
    im.save(os.path.join(SKINS, f'frame_worn_grade_{grade}.webp'), lossless=True, quality=100, method=6)
    print(grade, hexc, im.size)
