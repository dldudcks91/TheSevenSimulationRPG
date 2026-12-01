"""src/ 를 지금 그대로 떠 둔다 — 그림은 빼고 assets/**/*.js 는 넣는다. 하네스(gold1.*)를 dev/ 에 넣는다."""
import shutil, subprocess, time, sys
from pathlib import Path
REPO = Path(sys.argv[1])
H = Path(__file__).resolve().parent
DST = H.parent / 'snap'
def ignore(dirpath, names):
    d = Path(dirpath)
    if 'assets' in d.parts:
        return [n for n in names if (d / n).is_file() and not n.endswith('.js')]
    return []
if DST.exists(): shutil.rmtree(DST)
shutil.copytree(REPO / 'src', DST / 'src', ignore=ignore)
for f in ('gold1.html', 'gold1.js'):
    shutil.copy(H / f, DST / 'src' / 'dev' / f)
head = subprocess.run(['git', '-C', str(REPO), 'rev-parse', '--short', 'HEAD'], capture_output=True, text=True).stdout.strip()
dirty = subprocess.run(['git', '-C', str(REPO), 'status', '--short', 'src'], capture_output=True, text=True).stdout.strip()
(DST / 'SNAP_AT.txt').write_text(f"{time.strftime('%Y-%m-%d %H:%M:%S')} HEAD {head}\n{dirty or '(src clean)'}\n", encoding='utf-8')
print('snap', time.strftime('%H:%M:%S'), head, 'dirty' if dirty else 'clean')
