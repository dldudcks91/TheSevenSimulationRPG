"""작업 폴더 src/ 를 이 순간 그대로 떠 둔다 — 그림은 빼고 assets/**/*.js 는 넣는다(ui/data.js 가 portrait_files.js 를 import 한다).
serve.py 도 snap/ 옆에 복사한다 — serve.py 는 「제 옆의 src/」를 내주므로 snap/serve.py 가 snap/src 를 내준다.
사용: python snap.py   (output/2026-12-02_first_wall/snap/ 를 새로 만든다)
"""
import shutil, subprocess, time
from pathlib import Path
REPO = Path(__file__).resolve().parents[3]
DST = Path(__file__).resolve().parent.parent / 'snap'
def ignore(dirpath, names):
    d = Path(dirpath)
    if 'assets' in d.parts:
        return [n for n in names if (d / n).is_file() and not n.endswith('.js')]
    return []
if DST.exists(): shutil.rmtree(DST)
t0 = time.strftime('%Y-%m-%d %H:%M:%S')
shutil.copytree(REPO / 'src', DST / 'src', ignore=ignore)
shutil.copy2(REPO / 'serve.py', DST / 'serve.py')
t1 = time.strftime('%Y-%m-%d %H:%M:%S')
head = subprocess.run(['git', '-C', str(REPO), 'rev-parse', 'HEAD'], capture_output=True, text=True).stdout.strip()
dirty = subprocess.run(['git', '-C', str(REPO), 'status', '--short', '--', 'src', ':!src/assets'], capture_output=True, text=True, encoding='utf-8').stdout.rstrip()
(DST / 'SNAP_AT.txt').write_text(f"copy start {t0} · end {t1}\nHEAD {head}\n-- git status src (assets 제외) --\n{dirty or '(clean)'}\n", encoding='utf-8')
print('snap', t0, t1, head, 'dirty' if dirty else 'clean')
