"""11-19 판(c0eecd5d)부터 12-01 판(b2819766)까지 커밋마다 src 사본을 뜬다 — 1-1 III 첫 도전 짐이 어느 커밋에서 줄었나 (2026-12-03).
사본 = bisect/src/<번호>_<커밋>/ (assets 는 portrait_files.js 만) · 하네스 = ../harness/early.html 을 각 사본 dev/ 에 넣는다.
serve.py 는 저장소 것을 bisect/ 에 복사 — 제 옆 src/ 를 내주므로 http://127.0.0.1:<포트>/<번호>_<커밋>/dev/early.html 로 연다.
사용: python build.py
"""
import io, shutil, subprocess, tarfile
from pathlib import Path
HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
COMMITS = ['c0eecd5d', 'dfde4f7d', '7a82d63a', '92afca65', 'daf2f453', '3dd861ec', '0a8ea7b7', '73b5967c',
           'e217d98f', '8a92c525', 'ab0773a0', '6c308561', '6c1bf799', '00da20c1', 'b2819766']
DST = HERE / 'src'
if DST.exists(): shutil.rmtree(DST)
DST.mkdir(parents=True)
shutil.copy2(REPO / 'serve.py', HERE / 'serve.py')
harness = (HERE.parent / 'harness' / 'early.html').read_bytes()
for i, c in enumerate(COMMITS):
    tag = f'{i:02d}_{c}'
    files = subprocess.run(['git', '-C', str(REPO), 'ls-tree', '-r', '--name-only', c, 'src'], capture_output=True, text=True, encoding='utf-8').stdout.split('\n')
    keep = [f for f in files if f and (not f.startswith('src/assets/') or f.endswith('.js'))]
    tar = subprocess.run(['git', '-C', str(REPO), 'archive', '--format=tar', c, '--'] + keep, capture_output=True).stdout
    out = DST / tag
    with tarfile.open(fileobj=io.BytesIO(tar)) as tf:
        for m in tf.getmembers():
            if not m.isfile(): continue
            p = out / m.name[len('src/'):]
            p.parent.mkdir(parents=True, exist_ok=True)
            p.write_bytes(tf.extractfile(m).read())
    (out / 'dev' / 'early.html').write_bytes(harness)
    print(tag, len(keep))
