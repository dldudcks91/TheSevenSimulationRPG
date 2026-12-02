"""Apply the cells the user picked on 2026-11-29 from the 「11-25 다시 뽑은 몬스터 · Gemini 4」 board (Gemini style only).

Same cut as apply_draft_portraits_20261117.py: the whole cell is keyed and shrunk to 512 px (no face seating).
Picks were read off the board as "sheet k-cell n". The pick is the first portrait of that elite.
Re-running re-cuts the picks from the sheets.
  python scripts/apply_draft_portraits_20261129.py [--preview OUT.png]
Requires Pillow and numpy.
"""

from __future__ import annotations

import sys

from PIL import Image, ImageDraw

from apply_draft_portraits_20261031 import FACES, READY, SSOT
from apply_draft_portraits_20261117 import cut_all
from export_face_portraits import export_one


#        target: (sheet slug, sheet k, cell n, SSOT name)
SELECTED = {
    "3403_elite": ("ch3_st4_palace_guard_captain_elite_r4", 2, 5, "palace_guard_captain_elite"),
    # 12-02 「11-29 다시 뽑은 몬스터」 판에서 고른 칸
    "3402_elite": ("ch3_st4_palace_guard_archer_elite_r5", 2, 5, "palace_guard_archer_elite"),
    "4102_elite": ("ch4_st1_troll_shaman_elite_r4", 1, 2, "troll_shaman_elite"),
    "4201": ("ch4_st2_frost_wraith_r15", 2, 1, "frost_wraith"),
    "4202": ("ch4_st2_frozen_wailer_r15", 1, 1, "frozen_wailer"),
    "5301_elite": ("ch5_st3_scarab_soldier_elite_r3", 1, 1, "scarab_soldier_elite"),
    "5302_elite": ("ch5_st3_scarab_mage_elite_r3", 2, 5, "scarab_mage_elite"),
    "5303_elite": ("ch5_st3_scarab_queen_elite_r3", 1, 1, "scarab_queen_elite"),
}
# 12-02 사용자 지시 「스카라브 마법사 일반 · 정예 둘 다 오른쪽 바라보도록」 — 좌우 반전.
# 일반 5302 는 11-17 THIRD 와 같은 칸을 다시 잘라 뒤집는다(다시 돌려도 두 번 뒤집히지 않는다).
RECUT = {
    "5302": ("ch5_st3_scarab_mage_r5", 3, 8, "scarab_mage_fireball"),
}
FLIPPED = {"5302", "5302_elite"}


def cut_flipped(table):
    for target_id, name, portrait, sheet_name, n, box in cut_all(table):
        if target_id in FLIPPED:
            portrait = portrait.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
        yield target_id, name, portrait, sheet_name, n, box


def cut_every():
    yield from cut_flipped(SELECTED)
    yield from cut_flipped(RECUT)


def preview(out: str) -> None:
    cells = list(cut_every())
    T = 256
    sheet = Image.new("RGB", (T * len(cells), T + 24), (40, 44, 52))
    d = ImageDraw.Draw(sheet)
    for i, (tid, _, p, _, _, _) in enumerate(cells):
        small = p.resize((T, T))
        sheet.paste(small, (i * T, 24), small)
        d.text((i * T + 6, 6), tid, fill=(255, 255, 255))
    sheet.save(out)
    print("preview", out)


def main() -> None:
    if "--preview" in sys.argv:
        preview(sys.argv[sys.argv.index("--preview") + 1])
        return
    READY.mkdir(parents=True, exist_ok=True)
    for target_id, name, portrait, sheet_name, n, box in cut_every():
        target = READY / f"{target_id}.png"
        portrait.save(target)
        portrait.save(SSOT / f"{name}.png")
        exported, size = export_one(target, 256)
        print(f"Installed {exported.relative_to(FACES)} ({size:,} bytes) from {sheet_name} cell {n} crop {box}")


if __name__ == "__main__":
    main()
