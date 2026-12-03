# 측정 러너 — src 를 빈 포트로 서빙(측정 페이지만 스크래치에서) → 헤드리스 Edge 로 열고 DONE 까지 기다려 JSON 저장
# 사용: python run_measure.py <repo_root> <out.json> [query]
import sys, os, json, time, threading, functools
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright

ROOT, OUT = sys.argv[1], sys.argv[2]
QUERY = sys.argv[3] if len(sys.argv) > 3 else 'n=10'
SRC = os.path.join(ROOT, 'src')
HERE = os.path.dirname(os.path.abspath(__file__))
PAGE = '/dev/measure_t4.html'

class H(SimpleHTTPRequestHandler):
    def translate_path(self, path):
        p = path.split('?', 1)[0]
        if p == PAGE:
            return os.path.join(HERE, 'measure_t4.html')
        return super().translate_path(path)
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()
    def log_message(self, *a):
        pass

class S(ThreadingHTTPServer):
    request_queue_size = 256   # 기본 5 — loadData 가 CSV 를 한꺼번에 받으면 넘쳐 Failed to fetch(12-02 2차 첫 시도)
    daemon_threads = True

srv = S(('127.0.0.1', 0), functools.partial(H, directory=SRC))
port = srv.server_address[1]
threading.Thread(target=srv.serve_forever, daemon=True).start()
print('port', port, flush=True)
t0 = time.time()
try:
    with sync_playwright() as pw:
        br = pw.chromium.launch(channel='msedge', headless=True)
        pg = br.new_context().new_page()
        pg.set_default_timeout(600000)
        for attempt in range(3):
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
            # 데이터 읽기 실패만 다시 연다(측정 중 오류는 그대로 낸다)
            if h.startswith('FAIL') and 'Failed to fetch' in pg.inner_text('#out'):
                print(f'retry {attempt + 1} — Failed to fetch', flush=True)
                continue
            break
        txt = pg.inner_text('#out')
        open(OUT, 'w', encoding='utf-8').write(txt)
        print(txt[:3000], flush=True)
        br.close()
finally:
    srv.shutdown()
