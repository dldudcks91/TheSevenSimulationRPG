"""셋 비교판 — 줄마다 카드 하나: 설치본(Codex 1차) | GPT 새 판(Codex 2차) | Gemini 판 — 각각 64 정사각 칸 + 96x64 출정 창 크롭.
python make_compare3.py  ->  compare3_1.png · compare3_2.png · compare3_3.png"""
import os
from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
SETS = [("installed", os.path.join(HERE, "final")), ("gpt", os.path.join(HERE, "gpt")), ("gemini", os.path.join(HERE, "gemini", "cut"))]
ORDER = ['wedge', 'shieldwall', 'guard', 'turtle', 'guardian', 'desperate_charge', 'mutual_cover', 'open_order', 'iron_line',
         'pursuit', 'hammer_anvil', 'field_medics', 'vanguard_barrier', 'aimed_fire', 'volley', 'rapid_deployment', 'duel', 'trojan',
         'charge', 'retreat', 'poison_arrow', 'fire_arrow', 'baggage', 'unity', 'dying_curse', 'giant']
BG = (28, 28, 31)
font = ImageFont.truetype("arial.ttf", 12)


def cover(im, w, h):
    s = max(w / im.width, h / im.height)
    r = im.resize((max(w, round(im.width * s)), max(h, round(im.height * s))), Image.LANCZOS)
    l, t = (r.width - w) // 2, (r.height - h) // 2
    return r.crop((l, t, l + w, t + h))


def sheet(ids, path):
    namew, gap, setw, rh = 112, 10, 64 + 6 + 96, 74
    W = namew + gap + len(SETS) * (setw + 22)
    H = 26 + rh * len(ids)
    sh = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(sh)
    for j, (lab, _) in enumerate(SETS):
        d.text((namew + gap + j * (setw + 22), 6), lab, fill=(170, 170, 170), font=font)
    for k, n in enumerate(ids):
        y = 26 + k * rh
        d.text((6, y + 26), n, fill=(210, 210, 210), font=font)
        for j, (_, folder) in enumerate(SETS):
            p = os.path.join(folder, n + ".png")
            if not os.path.exists(p):
                continue
            im = Image.open(p).convert("RGB")
            x = namew + gap + j * (setw + 22)
            sh.paste(cover(im, 64, 64), (x, y))
            sh.paste(cover(im, 96, 64), (x + 70, y))
    sh.save(path)
    print(path, sh.size)


if __name__ == "__main__":
    sheet(ORDER[:9], os.path.join(HERE, "compare3_1.png"))
    sheet(ORDER[9:18], os.path.join(HERE, "compare3_2.png"))
    sheet(ORDER[18:], os.path.join(HERE, "compare3_3.png"))
