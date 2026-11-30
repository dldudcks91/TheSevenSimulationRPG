# -*- coding: utf-8 -*-
"""Recording harness: Edge headless + app.js accessor injection (no product code change)."""
import sys, json, time, os, urllib.request
from playwright.sync_api import sync_playwright

PORT = int(os.environ.get('REC_PORT', '8891'))
BASE = f'http://localhost:{PORT}/'

ACCESSOR = r"""
;window.__T = { get G(){return G}, set G(v){G=v}, get SYS(){return SYS}, get D(){return D}, state, render, save, now, runBattle, watchBattle, heroById, startGame };
"""

def install(context):
    def handle(route):
        url = route.request.url
        if url.split('?')[0].endswith('/ui/app.js'):
            resp = route.fetch()
            body = (resp.text().replace('lab.xp.length', '(lab.xp ?? []).length')
                    .replace('lab.forge?.items.length', '(lab.forge?.items ?? []).length')
                    .replace('Object.keys(lab.gained).length', 'Object.keys(lab.gained ?? {}).length')) + ACCESSOR
            route.fulfill(status=200, body=body, headers={'content-type': 'application/javascript; charset=utf-8', 'cache-control': 'no-store'})
        else:
            route.continue_()
    context.route('**/ui/app.js*', handle)

def launch(p, w=1920, h=1080, scale=1.0, video_dir=None):
    browser = p.chromium.launch(channel='msedge', headless=True, args=['--disable-gpu-vsync', '--force-color-profile=srgb'])
    kw = dict(viewport={'width': int(w * scale), 'height': int(h * scale)}, device_scale_factor=1)
    if video_dir:
        kw['record_video_dir'] = video_dir
        kw['record_video_size'] = {'width': int(w * scale), 'height': int(h * scale)}
    ctx = browser.new_context(**kw)
    install(ctx)
    return browser, ctx

# JS: build a showcase roster ??level cap, promoted, advance skill learned + ranked, max stats
BUILD_JS = r"""
(opts) => {
  const T = window.__T, G = T.G, SYS = T.SYS, D = T.D, now = T.now();
  const out = [];
  const cap = D.balance.hero_level_cap;
  for (const h of G.heroes) {
    let xp = 0; for (let l = h.level; l < (opts.lv || cap); l++) xp += SYS.hero.xpNeeded(l);
    SYS.hero.grantXp(h, xp);
    if (opts.stats) for (const k of Object.keys(h.stats)) h.stats[k] = Math.max(h.stats[k], opts.stats);
    const st = SYS.game.advanceState(G, h.uid, now);
    const bi = (opts.branch && opts.branch[h.cls] != null) ? opts.branch[h.cls] : 0;
    const br = st.branches[bi] || st.branches[0];
    if (br) {
      h.masteryPoints = Math.max(h.masteryPoints ?? 0, 20);
      h.advance = br.id;
      const si = (opts.skill && opts.skill[h.cls] != null) ? opts.skill[h.cls] : 0;
      const r1 = SYS.game.advanceLearn(G, h.uid, br.skills[si] || br.skills[0]);
      for (let i = 0; i < 5; i++) SYS.game.advanceRank(G, h.uid, 'skill', 0, 1);
      for (let i = 0; i < 5; i++) SYS.game.advanceRank(G, h.uid, 'common', i % 3, 1);
      out.push({ name: h.name, cls: h.cls, lv: h.level, adv: h.advance, skill: h.advanceSkill, learn: r1 });
    } else out.push({ name: h.name, cls: h.cls, lv: h.level, adv: null });
  }
  T.save();
  return out;
}
"""

def wait_ready(page, timeout=15000):
    page.wait_for_function('() => window.__T && window.__T.SYS && window.__T.D && window.__T.G', timeout=timeout)

