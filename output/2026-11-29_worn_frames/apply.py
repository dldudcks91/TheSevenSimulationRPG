"""Screenshot the real game (d2min skin) with each worn frame variant swapped in for
the mission guide ring / tutorial bubble / sign card and every sky-blue selection mark."""
import base64, json, os
from playwright.sync_api import sync_playwright

os.environ['PW_TEST_SCREENSHOT_NO_FONTS_READY'] = '1'
HERE = os.path.dirname(os.path.abspath(__file__))
ART = os.path.join(HERE, 'art')
SHOTS = os.path.join(HERE, 'shots'); os.makedirs(SHOTS, exist_ok=True)
META = json.load(open(os.path.join(ART, 'meta.json')))
BASE = 'http://localhost:8777/index.html'
uri = lambda k: 'data:image/png;base64,' + base64.b64encode(open(META[k]['file'], 'rb').read()).decode()

JS = r'''
([v, F]) => {
  if (v === 'now') return 0;
  const bi = (f, extra) => `border:0 solid transparent;border-image:url(${f.uri}) ${f.slice*2} / ${f.width}px / ${f.outset + extra}px ${f.repeat};`;
  const st = document.createElement('style');
  st.textContent = `
    .mission-ring{outline:none!important;animation:none!important;${bi(F.ring, 6)}}
    .mission-coach,.mission-tut-card{border-color:transparent!important;border-image:url(${F.thin.uri}) ${F.thin.slice*2} / ${F.thin.width}px / ${F.thin.outset}px ${F.thin.repeat}!important;}
    .wf-ov{position:fixed;pointer-events:none;z-index:9999;box-sizing:border-box;}`;
  document.head.appendChild(st);
  let n = 0;
  const BLUE = 'rgb(64, 160, 248)';
  for (const el of document.querySelectorAll('body *')) {
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    let grow = null;
    if (cs.outlineStyle !== 'none' && cs.outlineColor === BLUE && parseFloat(cs.outlineWidth) >= 2) {
      grow = parseFloat(cs.outlineOffset) + parseFloat(cs.outlineWidth);
      el.style.setProperty('outline', 'none', 'important');
    } else if (cs.borderTopStyle !== 'none' && cs.borderTopColor === BLUE && parseFloat(cs.borderTopWidth) >= 2) {
      grow = 0;
      el.style.setProperty('border-color', 'transparent', 'important');
    }
    if (grow === null) continue;
    const ov = document.createElement('div');
    ov.className = 'wf-ov';
    ov.style.cssText += `left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;` + bi(F.sel, grow);
    document.body.appendChild(ov); n++;
  }
  return n;
}
'''

VARIANTS = ['now', 'worn', 'corner', 'brush']
with sync_playwright() as p:
    b = p.chromium.launch(channel='msedge')
    for v in VARIANTS:
        F = {} if v == 'now' else {
            'ring': {**META[f'{v}_orange'], 'uri': uri(f'{v}_orange')},
            'thin': {**META[f'{v}_orange_thin'], 'uri': uri(f'{v}_orange_thin')},
            'sel': {**META[f'{v}_blue'], 'uri': uri(f'{v}_blue')},
        }
        for f in F.values(): f.pop('file', None)
        for name, url, prep in [
            ('tut', '?dev=newgame&skin=d2min&lang=ko', 'tut'),
            ('forge', '?dev=mats&skin=d2min&lang=ko', None),
            ('char', '?dev=mats&tab=character&ipk=weapon&open=0&skin=d2min&lang=ko', None),
        ]:
            ctx = b.new_context(viewport={'width': 1600, 'height': 800})
            pg = ctx.new_page(); pg.goto(BASE + url); pg.wait_for_timeout(2500)
            if prep == 'tut':
                pg.query_selector('.mission-tut-card').click(force=True); pg.wait_for_timeout(1500)
                pg.add_style_tag(content='.mission-ring{animation:none!important}')
                pg.wait_for_timeout(200)
            n = pg.evaluate(JS, [v, F])
            pg.wait_for_timeout(300)
            pg.screenshot(path=os.path.join(SHOTS, f'{name}_{v}.png'))
            print(v, name, 'overlays', n)
            ctx.close()
    b.close()
