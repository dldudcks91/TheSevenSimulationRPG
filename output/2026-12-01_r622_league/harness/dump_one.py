"""레벨 하나를 headless Edge 로 돌린다 — 서버 없이 page.route 로 스냅샷 파일을 내준다(포트 안 씀).
python run_one.py <lv> [r] [t1max] [tag]
"""
import json, sys, time, mimetypes
from pathlib import Path
from urllib.parse import urlparse, unquote
from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent
ROOT = HERE / 'snap' / 'src'
OUT = HERE / 'out'; OUT.mkdir(exist_ok=True)
lv = int(sys.argv[1]); r = int(sys.argv[2]) if len(sys.argv) > 2 else 8
t1max = int(sys.argv[3]) if len(sys.argv) > 3 else 30
tag = sys.argv[4] if len(sys.argv) > 4 else 'lv'
extra = sys.argv[5] if len(sys.argv) > 5 else ''
PAGE = sys.argv[6] if len(sys.argv) > 6 else 'priest_lv.html'   # 예: part=league&k=60
CT = {'.js': 'text/javascript', '.mjs': 'text/javascript', '.csv': 'text/csv; charset=utf-8', '.html': 'text/html; charset=utf-8', '.json': 'application/json', '.css': 'text/css'}

def handle(route):
    p = unquote(urlparse(route.request.url).path).lstrip('/')
    f = (ROOT / p).resolve()
    if ROOT.resolve() not in f.parents or not f.is_file():
        route.fulfill(status=404, body='')
        return
    route.fulfill(status=200, body=f.read_bytes(), headers={'Content-Type': CT.get(f.suffix, mimetypes.guess_type(f.name)[0] or 'application/octet-stream'), 'Cache-Control': 'no-store'})

t0 = time.time(); errs = []
name = f'{tag}{lv:02d}'
with sync_playwright() as pw:
    b = pw.chromium.launch(channel='msedge', headless=True)
    p = b.new_page()
    p.set_default_timeout(0)
    p.route('http://snap.local/**', handle)
    p.on('pageerror', lambda e: errs.append('pageerror: ' + str(e)[:500]))
    p.on('console', lambda m: errs.append('console.' + m.type + ': ' + m.text[:500]) if m.type == 'error' and 'Failed to load resource' not in m.text else None)
    p.goto(f'http://snap.local/dev/{PAGE}?lv={lv}&r={r}&t1max={t1max}' + (f'&{extra}' if extra else ''))
    last = ''
    while True:
        tl = p.title()
        if tl.startswith('DONE'):
            break
        if errs and time.time() - t0 > 30:
            tl = 'HARNESS ABORT'; break
        if time.time() - t0 > 3 * 3600:
            tl = 'HARNESS TIMEOUT'; break
        if tl != last:
            print(name, round(time.time() - t0), tl, flush=True); last = tl
        time.sleep(3)
    data = p.locator('#out').inner_text()
    err = p.locator('#err').inner_text()
    (OUT / (name + '.json')).write_text(data, encoding='utf-8')
    (OUT / (name + '.done')).write_text(json.dumps({'title': tl, 'sec': round(time.time() - t0, 1), 'err': err[:3000], 'page': errs[:30]}, ensure_ascii=False), encoding='utf-8')
    b.close()
print(name, tl, round(time.time() - t0, 1), flush=True)
