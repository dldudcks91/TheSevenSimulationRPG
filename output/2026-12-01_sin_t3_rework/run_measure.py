# 측정 러너 — src 를 빈 포트로 서빙(측정 페이지만 스크래치에서) → 헤드리스 Edge 로 열고 DONE 까지 기다려 JSON 저장
# 사용: python run_measure.py <repo_root> <out.json> [query]
import sys, os, json, time, threading, functools
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright

ROOT, OUT = sys.argv[1], sys.argv[2]
QUERY = sys.argv[3] if len(sys.argv) > 3 else 'n=10'
SRC = os.path.join(ROOT, 'src')
HERE = os.path.dirname(os.path.abspath(__file__))
PAGE = '/dev/measure_t3.html'

class H(SimpleHTTPRequestHandler):
    def translate_path(self, path):
        p = path.split('?', 1)[0]
        if p == PAGE:
            return os.path.join(HERE, 'measure_t3.html')
        return super().translate_path(path)
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()
    def log_message(self, *a):
        pass

srv = ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(H, directory=SRC))
port = srv.server_address[1]
threading.Thread(target=srv.serve_forever, daemon=True).start()
print('port', port, flush=True)
t0 = time.time()
try:
    with sync_playwright() as pw:
        br = pw.chromium.launch(channel='msedge', headless=True)
        pg = br.new_context().new_page()
        pg.set_default_timeout(600000)
        pg.goto(f'http://127.0.0.1:{port}{PAGE}?{QUERY}')
        last = ''
        while True:
            h = pg.inner_text('#head')
            if h != last:
                print(f'[{time.time() - t0:.0f}s] {h}', flush=True)
                last = h
            if h.startswith('DONE') or h.startswith('FAIL'):
                break
            time.sleep(5)
        txt = pg.inner_text('#out')
        open(OUT, 'w', encoding='utf-8').write(txt)
        print(txt[:3000], flush=True)
        br.close()
finally:
    srv.shutdown()
