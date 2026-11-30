# -*- coding: utf-8 -*-
"""Record a battle with a chosen promoted party.
usage: python rec_battle.py <name> <stage> <secs> <speed> <lang> <cls:branch:skill,...> [diff] [scale]
"""
import sys, json, time, os
sys.stdout.reconfigure(encoding='utf-8')
sys.path.insert(0, os.path.dirname(__file__))
from harness import *
from screencast import Recorder, pump

HERE = os.path.dirname(__file__)
name, stage, secs, speed, lang, comp = sys.argv[1], sys.argv[2], float(sys.argv[3]), sys.argv[4], sys.argv[5], sys.argv[6]
diff = sys.argv[7] if len(sys.argv) > 7 else 'normal'
scale = float(sys.argv[8]) if len(sys.argv) > 8 else 1.5
want = [c.split(':') for c in comp.split(',')]  # cls, branchIdx, skillIdx

HIDE_CSS = '.mission-tut-card, .da-wrap, .da-h, .flash, .toast-wrap { display: none !important; } #app.bt-max { --bt-max-card: ' + str(round(1.36 * float(sys.argv[9] if len(sys.argv) > 9 else (sys.argv[8] if len(sys.argv) > 8 else 1.5)), 3)) + ' !important; }'

SETUP_JS = r"""
(want) => {
  const T = __T, G = T.G, SYS = T.SYS, D = T.D, now = T.now();
  const cap = D.balance.hero_level_cap;
  const used = new Set(), picked = [];
  for (const [cls, bi, si] of want) {
    let h = G.heroes.find(x => x.cls === cls && !used.has(x.uid) && !/goblin/i.test(x.name.en || ''));
    if (!h) { const r = SYS.game.adminHero(G, cls, cap); h = r.hero; }
    if (!h) return { err: 'nohero ' + cls };
    used.add(h.uid); picked.push(h);
    let xp = 0; for (let l = h.level; l < cap; l++) xp += SYS.hero.xpNeeded(l);
    SYS.hero.grantXp(h, xp);
    for (const k of Object.keys(h.stats)) h.stats[k] = Math.max(h.stats[k], 20);
    const st = SYS.game.advanceState(G, h.uid, now);
    const br = st.branches[+bi];
    h.masteryPoints = Math.max(h.masteryPoints ?? 0, 30);
    h.advance = br.id; h.advanceSkill = null;
    SYS.game.advanceLearn(G, h.uid, br.skills[+si]);
    for (let i = 0; i < 5; i++) SYS.game.advanceRank(G, h.uid, 'skill', 0, 1);
    for (let i = 0; i < 5; i++) SYS.game.advanceRank(G, h.uid, 'common', i % 3, 1);
  }
  // party = picked, in order
  for (const uid of [...SYS.game.partyOf(G)]) SYS.game.toggleParty(G, uid, now);
  for (const h of picked) SYS.game.toggleParty(G, h.uid, now);
  T.save();
  return picked.map(h => [h.name.en, h.cls, h.advance, h.advanceSkill, h.level]);
}
"""

FXLOG_JS = r"""
() => {
  window.__fxlog = []; let prev = new Set();
  setInterval(() => {
    const cur = new Set(document.querySelectorAll('.fx-sk'));
    for (const n of cur) if (!prev.has(n)) {
      const u = n.closest('.unit');
      window.__fxlog.push({ t: Date.now() / 1000, side: u ? (u.classList.contains('party') ? 'p' : 'e') : '?', cls: n.className.slice(0, 60) });
    }
    prev = cur;
  }, 40);
}
"""

with sync_playwright() as p:
    b, ctx = launch(p, scale=scale)
    page = ctx.new_page()
    errs = []
    page.on('pageerror', lambda e: errs.append(str(e)[:150]))
    page.goto(BASE + f'index.html?dev=newgame&cn=max&lang={lang}'); wait_ready(page); page.wait_for_timeout(800)
    print(page.evaluate(SETUP_JS, want))
    q = f'&diff={diff}' if diff != 'normal' else ''
    page.goto(BASE + f'index.html?dev=play&stage={stage}{q}&lang={lang}'); wait_ready(page)
    page.add_style_tag(content=HIDE_CSS)
    page.wait_for_timeout(300)
    page.click('.bt-max-btn')
    page.wait_for_timeout(300)
    page.evaluate('() => window.dispatchEvent(new Event("resize"))')
    if speed != '1':
        page.evaluate("(s) => { const b=[...document.querySelectorAll('button')].find(x => x.textContent.trim() === '×' + s); if (b) b.click(); }", speed)
    page.evaluate(FXLOG_JS)
    outdir = os.path.join(HERE, 'clips', name)
    rec = Recorder(page, outdir, quality=88, w=int(1920 * scale), h=int(1080 * scale))
    rec.start(); pump(page, secs); n = rec.stop()
    log = page.evaluate('() => window.__fxlog')
    json.dump(log, open(os.path.join(outdir, 'fxlog.json'), 'w'))
    fr = json.load(open(os.path.join(outdir, 'frames.json')))
    print(name, 'frames', n, 'fps', round(n / max(1e-6, fr[-1]['t'] - fr[0]['t']), 1), 'fx events', len(log), 'errs', len(errs), set(errs))
    b.close()
