# -*- coding: utf-8 -*-
"""Record UI shots (static screenshots + short animated clips) at 2880x1620.
usage: python rec_ui.py <lang> [shot ...]"""
import sys, json, time, os
sys.stdout.reconfigure(encoding='utf-8')
sys.path.insert(0, os.path.dirname(__file__))
from harness import *
from screencast import Recorder, pump
from rec_battle_setup import SETUP_JS

HERE = os.path.dirname(__file__)
lang = sys.argv[1]
only = sys.argv[2:]
S = 1.5
HIDE_CSS = '.mission-tut-card, .da-wrap, .da-h, .flash, .toast-wrap { display: none !important; }'
PARTY = [['warrior', '1', '0'], ['mage', '0', '0'], ['archer', '1', '2']]

def click_text(page, rx, sel='button'):
    return page.evaluate("""([rx, sel]) => { const r = new RegExp(rx); const b = [...document.querySelectorAll(sel)].filter(x => r.test(x.textContent.trim()) && x.offsetParent); const n = b[b.length-1]; if (n) { n.click(); return n.textContent.trim(); } return null; }""", [rx, sel])

def open_page(p, url, setup=False):
    b, ctx = launch(p, scale=S)
    page = ctx.new_page()
    errs = []
    page.on('pageerror', lambda e: errs.append(str(e)[:150]))
    if setup:
        page.goto(BASE + f'index.html?dev=newgame&cn=max&lang={lang}'); wait_ready(page); page.wait_for_timeout(800)
        page.evaluate(SETUP_JS, PARTY)
    page.goto(BASE + 'index.html' + url + f'&lang={lang}')
    if 'screen=start' in url: page.wait_for_timeout(2500)
    else: wait_ready(page)
    page.add_style_tag(content=HIDE_CSS)
    return b, page, errs

def still(p, name, url, wait=1500, setup=False, pre=None):
    b, page, errs = open_page(p, url, setup)
    page.wait_for_timeout(wait)
    if pre: pre(page); page.wait_for_timeout(700)
    os.makedirs(os.path.join(HERE, 'ui', lang), exist_ok=True)
    page.screenshot(path=os.path.join(HERE, 'ui', lang, name + '.png'))
    print(name, 'still', 'errs', len(errs)); b.close()

def clip(p, name, url, secs, action=None, wait=1200, setup=False, pre=None):
    b, page, errs = open_page(p, url, setup)
    page.wait_for_timeout(wait)
    if pre: pre(page); page.wait_for_timeout(600)
    rec = Recorder(page, os.path.join(HERE, 'clips', f'{name}_{lang}'), quality=90, w=int(1920 * S), h=int(1080 * S))
    rec.start(); pump(page, 0.6)
    if action: print(name, 'action ->', action(page))
    pump(page, secs); n = rec.stop()
    print(name, 'clip frames', n, 'errs', len(errs)); b.close()

SHOTS = {
 'adv_room': lambda p: still(p, 'adv_room', '?dev=book&lib=adv'),
 'tree': lambda p: still(p, 'tree', '?dev=tree&adv=1'),
 'tip': lambda p: still(p, 'tip', '?dev=tip&i=1', wait=2500),
 'report': lambda p: still(p, 'report', '?dev=battle&runs=6'),
 'codex': lambda p: still(p, 'codex', '?dev=newgame&tab=codex&cxlv=4'),
 'start': lambda p: still(p, 'start', '?screen=start', wait=2500),
 'character': lambda p: still(p, 'character', '?tab=character', setup=True),
 'synth': lambda p: clip(p, 'synth', '?dev=tactics&cards=1&synth=5', 7, action=lambda pg: click_text(pg, '^(Synthesize|합성)')),
 'forge': lambda p: clip(p, 'forge', '?dev=mats&tab=forge&fg=up&fgi=weapon&fgu=1&open=0', 5, action=lambda pg: pg.evaluate("() => { const b = document.querySelector('.btn.lg.fg-go-foot'); if (b) { b.click(); return b.textContent; } return null; }")),
 'caravan': lambda p: clip(p, 'caravan', '?dev=explore&send=caravan&watch=1', 9),
 'arena': lambda p: clip(p, 'arena', '?dev=arena&friendly=1', 22, setup=True, action=lambda pg: (click_text(pg, '^(Start duel|결투 시작)'), pg.wait_for_timeout(800), pg.evaluate("() => { const b = document.querySelector('.bt-max-btn'); if (b) { b.click(); return 'max'; } return 'nomax'; }"))),
 'multi': lambda p: clip(p, 'multi', '?dev=play&parties=3&stage=3011', 6, setup=False),
}

with sync_playwright() as p:
    for k, fn in SHOTS.items():
        if only and k not in only: continue
        try: fn(p)
        except Exception as e: print(k, 'FAIL', str(e)[:200])
