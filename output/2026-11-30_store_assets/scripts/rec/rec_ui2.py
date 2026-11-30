# -*- coding: utf-8 -*-
"""Animated UI clips at 1920x1080 with a CSS stage zoom (crisp, ~60fps).
A box (x0,y0,x1,y1) is given in the old 2880x1620 frame coords (stage scale 1.8, y offset 90).
usage: python rec_ui2.py <lang> [shot ...]"""
import sys, os
sys.stdout.reconfigure(encoding='utf-8')
sys.path.insert(0, os.path.dirname(__file__))
from harness import *
from screencast import Recorder, pump
from rec_battle_setup import SETUP_JS

HERE = os.path.dirname(__file__)
lang = sys.argv[1]; only = sys.argv[2:]
HIDE = '.mission-tut-card, .da-wrap, .da-h, .flash, .toast-wrap { display: none !important; }'
PARTY = [['warrior', '1', '0'], ['mage', '0', '0'], ['archer', '1', '2']]

def zoom_css(box):
    x0, y0, x1, y1 = box
    k = 1920 / (x1 - x0)
    return f'#stage.fit {{ transform-origin: 0 0 !important; transform: translate({-k * x0:.1f}px, {k * (90 - y0):.1f}px) scale({1.8 * k:.4f}) !important; }}'

def click_text(page, rx):
    return page.evaluate("""(rx) => { const r = new RegExp(rx); const b = [...document.querySelectorAll('button')].filter(x => r.test(x.textContent.trim()) && x.offsetParent); const n = b[b.length-1]; if (n) { n.click(); return n.textContent.trim(); } return null; }""", rx)

def clip(p, name, url, secs, box, action=None, setup=False, wait=1200):
    b, ctx = launch(p, scale=1.0)
    page = ctx.new_page()
    errs = []
    page.on('pageerror', lambda e: errs.append(str(e)[:150]))
    if setup:
        page.goto(BASE + f'index.html?dev=newgame&cn=max&lang={lang}'); wait_ready(page); page.wait_for_timeout(800)
        page.evaluate(SETUP_JS, PARTY)
    page.goto(BASE + 'index.html' + url + f'&lang={lang}'); wait_ready(page)
    page.add_style_tag(content=HIDE + zoom_css(box))
    page.wait_for_timeout(wait)
    rec = Recorder(page, os.path.join(HERE, 'clips', f'{name}_{lang}'), quality=88, w=1920, h=1080)
    rec.start(); pump(page, 0.6)
    if action: print(name, 'action ->', action(page))
    pump(page, secs); n = rec.stop()
    import json
    fr = json.load(open(os.path.join(HERE, 'clips', f'{name}_{lang}', 'frames.json')))
    t = [f['t'] for f in fr]; g = sorted((y - x) * 1000 for x, y in zip(t, t[1:])) or [0]
    print(name, 'frames', n, 'max gap %.0fms' % g[-1], '>50ms', sum(x > 50 for x in g), 'errs', len(errs)); b.close()

SHOTS = {
 'synth': lambda p: clip(p, 'synth', '?dev=tactics&cards=1&synth=5', 7, (589, 332, 2289, 1288), action=lambda pg: click_text(pg, '^(Synthesize|합성)')),
 'caravan': lambda p: clip(p, 'caravan', '?dev=explore&send=caravan&watch=1', 9, (720, 444, 2555, 1476)),
 'arena': lambda p: clip(p, 'arena', '?dev=arena&friendly=1', 22, (700, 230, 2800, 1411), setup=True, action=lambda pg: click_text(pg, '^(Start duel|결투 시작)')),
}
with sync_playwright() as p:
    for k, fn in SHOTS.items():
        if only and k not in only: continue
        try: fn(p)
        except Exception as e: print(k, 'FAIL', str(e)[:200])
