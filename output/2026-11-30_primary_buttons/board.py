# -*- coding: utf-8 -*-
"""Capture the real game (HEAD copy served at BASE) with each primary-button variant injected, then compose board.png.
usage: python board.py <base url> <served src dir>   (art/ is copied to <served src>/assets/art/skins/pbtn/)"""
import json, os, shutil, sys
from playwright.sync_api import sync_playwright
from PIL import Image, ImageDraw, ImageFont
sys.stdout.reconfigure(encoding='utf-8')

HERE = os.path.dirname(os.path.abspath(__file__))
BASE = sys.argv[1]
SERVED = sys.argv[2]
SHOT = os.path.join(HERE, 'shots'); os.makedirs(SHOT, exist_ok=True)
dst = os.path.join(SERVED, 'assets', 'art', 'skins', 'pbtn'); os.makedirs(dst, exist_ok=True)
for f in os.listdir(os.path.join(HERE, 'art')):
    if f.endswith('.png'): shutil.copy(os.path.join(HERE, 'art', f), dst)

SKIN = "var(--sk-chrome), #181818"
CSS = {
    'now': '',
    'a': """
html .btn.primary { background: linear-gradient(rgba(128,20,16,.62), rgba(78,10,8,.72)), %s; border-color: transparent;
  border-image: var(--sk-btn) 4 / 4px / 0 stretch; color: #efe4d2; text-shadow: 0 1px 1px #000;
  box-shadow: inset 0 0 0 1px rgba(220,120,100,.14), 0 1px 2px rgba(0,0,0,.8); }
""" % SKIN,
    'b': """
html .btn.primary { background: %s; border-color: transparent;
  border-image: url('assets/art/skins/pbtn/b_worn_red_thin.png') 12 / 6px / 1px repeat; color: #f0d8cc; text-shadow: 0 1px 1px #000;
  box-shadow: 0 1px 2px rgba(0,0,0,.8); }
""" % SKIN,
    'c': """
html .btn.primary { background: url('assets/art/skins/pbtn/c_lacquer.png') 0 0 / 96px 48px repeat, #4a0e0c; border-color: transparent;
  border-image: url('assets/art/skins/pbtn/c_iron_rim.png') 8 / 4px / 0 repeat; color: #f2e6d2; text-shadow: 0 1px 1px #000;
  box-shadow: 0 1px 2px rgba(0,0,0,.8); }
""",
    'g': """
html .btn.primary { background: %s; border-color: transparent;
  border-image: var(--sk-btn) 4 / 4px / 0 stretch; color: #dedad4;
  box-shadow: inset 0 0 0 1px rgba(168, 160, 148, .16), 0 1px 2px rgba(0, 0, 0, .8); }
""" % SKIN,
}
SCREENS = {
    'book': '?dev=book',
    'forge': '?dev=mats&open=0&tab=forge&fg=up&fgi=weapon',
    'research': '?dev=newgame&tab=research',
    'tavern': '?dev=commission&done=1',
}
RECTS = {}
with sync_playwright() as p:
    b = p.chromium.launch(channel='msedge', headless=True, args=['--disk-cache-size=1'])
    for v, css in CSS.items():
        for sname, q in SCREENS.items():
            ctx = b.new_context(viewport={'width': 1600, 'height': 800})
            pg = ctx.new_page()
            pg.goto(BASE + q + '&skin=d2min&lang=ko')
            pg.wait_for_timeout(2200)
            if css: pg.add_style_tag(content=css)
            pg.mouse.move(5, 795)
            pg.wait_for_timeout(500)
            RECTS[(v, sname)] = pg.evaluate("""[...document.querySelectorAll('.btn.primary')].map(e => { const r = e.getBoundingClientRect();
                return { t: e.innerText.trim(), x: r.x, y: r.y, w: r.width, h: r.height }; })""")
            pg.screenshot(path=os.path.join(SHOT, f'{v}_{sname}.png'))
            ctx.close()
    b.close()
json.dump({f'{k[0]}_{k[1]}': r for k, r in RECTS.items()}, open(os.path.join(SHOT, 'rects.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)

# ── compose
L = json.load(open(os.path.join(HERE, 'labels.json'), encoding='utf-8'))
FB = ImageFont.truetype('C:/Windows/Fonts/malgunbd.ttf', 22)
FR = ImageFont.truetype('C:/Windows/Fonts/malgun.ttf', 15)
FT = ImageFont.truetype('C:/Windows/Fonts/malgunbd.ttf', 24)


def crop(v, s, box):
    return Image.open(os.path.join(SHOT, f'{v}_{s}.png')).convert('RGB').crop(box)


def zoom_btn(v, s, pick, k=3, pad=6):
    r = [e for e in RECTS[(v, s)] if pick(e)]
    e = r[-1]
    box = (int(e['x']) - pad, int(e['y']) - pad, int(e['x'] + e['w']) + pad, int(e['y'] + e['h']) + pad)
    im = crop(v, s, box)
    return im.resize((im.width * k, im.height * k), Image.NEAREST)


ROWH = 330
W = 1720
ORDER = [v for v in ['now', 'a', 'b', 'c', 'g'] if v in CSS]
H = 90 + ROWH * len(ORDER) + 50
board = Image.new('RGB', (W, H), (14, 14, 14))
d = ImageDraw.Draw(board)
d.text((24, 18), L['title'], font=FT, fill=(240, 240, 240))
d.text((24, 54), L['sub'], font=FR, fill=(170, 170, 170))
y = 90
for v in ORDER:
    d.rectangle((16, y, W - 16, y + ROWH - 12), outline=(48, 48, 48))
    lab = L['rows'][v]
    d.text((28, y + 14), lab[0], font=FB, fill=(250, 180, 60) if v != 'now' else (240, 240, 240))
    for i, line in enumerate(lab[1:]):
        d.text((28, y + 54 + i * 24), line, font=FR, fill=(200, 200, 200))
    x0 = 250
    board.paste(crop(v, 'book', (620, 236, 1262, 440)), (x0, y + 8))
    board.paste(crop(v, 'book', (966, 58, 1240, 124)), (x0, y + 220))
    board.paste(crop(v, 'research', (1380, 300, 1592, 362)), (x0 + 290, y + 222))
    board.paste(crop(v, 'forge', (975, 276, 1580, 584)).resize((454, 231), Image.LANCZOS), (x0 + 660, y + 8))
    z1 = zoom_btn(v, 'forge', lambda e: e['w'] > 30 and e['y'] > 400)
    z2 = zoom_btn(v, 'book', lambda e: e['y'] > 200 and e['y'] < 450 and e['x'] < 940)
    board.paste(z1, (x0 + 1130, y + 8))
    board.paste(z2, (x0 + 1130, y + 16 + z1.height))
    y += ROWH
d.text((24, H - 36), L['foot'], font=FR, fill=(150, 150, 150))
board.save(os.path.join(HERE, 'board.png'))
print('ok', board.size)
