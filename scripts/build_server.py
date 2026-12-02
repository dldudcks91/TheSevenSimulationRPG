"""결투 서버 함수의 게임 묶음과 보안 규칙 사본을 짓는다 (2026-12-01 · R625 · ARCHITECTURE §8 · §11 · src/dev/README 「서버 함수」).

    python scripts/build_server.py                       # 정식판 = HEAD 의 게임 파일
    python scripts/build_server.py --ref origin/main     # 배포된 판으로
    python scripts/build_server.py --demo _demo/demo-normal.zip   # itch 데모 판을 더 싣는다(여러 번 줄 수 있다)
    python scripts/build_server.py --src <폴더>/src       # 시험용 — 커밋 대신 그 폴더(에뮬레이터 검증 · 배포는 커밋에서)

- `functions/game/live/src/` ← `git archive <ref>` 의 src/ui · src/game_logic · src/data · src/assets/art/faces/portrait_files.js
  (작업 폴더가 아니라 커밋에서 — 병렬 세션이 고치는 중인 CSV 가 섞이지 않는다 · Pages 가 올린 판과 같아야 지문이 맞는다)
- `functions/game/<ZIP 이름>/src/` ← itch 데모 ZIP 의 같은 경로 — 데모는 CSV 열을 덜어 지문이 다르다. 서버가 게임이 보낸 지문으로 판을 고른다
- `_firebase/firestore.rules` ← 저장소 루트 `firestore.rules` 의 __ADMIN_UIDS__ 를 `firebase_admin.local.txt`(줄마다 uid · git 무시)로 채운 사본
- 판마다 Node 로 불러 CSV 지문을 찍는다(`--no-check` 면 건너뛴다)

`functions/game/` · `_firebase/` 는 git 이 무시한다. 짓고 나서 올리는 명령은 src/dev/README 「서버 함수」.
"""
import argparse
import io
import os
import shutil
import subprocess
import sys
import tarfile
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
GAME = os.path.join(ROOT, 'functions', 'game')
RULES_SRC = os.path.join(ROOT, 'firestore.rules')
RULES_OUT = os.path.join(ROOT, '_firebase', 'firestore.rules')
ADMIN_FILE = os.path.join(ROOT, 'firebase_admin.local.txt')
# 서버가 싣는 것 — 조립층(ui/data.js)이 불러오는 화면 모듈까지 ui 통째 · 그림은 초상 목록 한 파일(mock.js 가 import 한다)
PREFIXES = ('src/ui/', 'src/game_logic/', 'src/data/')
SINGLE = ('src/assets/art/faces/portrait_files.js',)


def wanted(name):
    return name.startswith(PREFIXES) or name in SINGLE


def write_member(dest, name, data):
    path = os.path.join(dest, *name.split('/'))
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'wb') as f:
        f.write(data)


def from_git(ref, dest):
    tar = subprocess.run(['git', 'archive', '--format=tar', ref, 'src/ui', 'src/game_logic', 'src/data', *SINGLE],
                         cwd=ROOT, capture_output=True, check=True).stdout
    n = 0
    with tarfile.open(fileobj=io.BytesIO(tar)) as t:
        for m in t.getmembers():
            if m.isfile() and wanted(m.name):
                write_member(dest, m.name, t.extractfile(m).read())
                n += 1
    return n


def from_dir(src_root, dest):
    """`--src` — 커밋 대신 폴더(작업 폴더 `src` · 시험용 사본)에서. `src_root` = src 폴더"""
    base = os.path.dirname(os.path.abspath(src_root))
    n = 0
    for pre in PREFIXES:
        top = os.path.join(base, *pre.strip('/').split('/'))
        for dirpath, _, files in os.walk(top):
            for fn in files:
                full = os.path.join(dirpath, fn)
                name = os.path.relpath(full, base).replace(os.sep, '/')
                with open(full, 'rb') as f:
                    write_member(dest, name, f.read())
                n += 1
    for s in SINGLE:
        with open(os.path.join(base, *s.split('/')), 'rb') as f:
            write_member(dest, s, f.read())
        n += 1
    return n


def from_zip(path, dest):
    n = 0
    with zipfile.ZipFile(path) as z:
        names = z.namelist()
        for s in SINGLE:
            if s not in names:
                sys.exit(f'build_server: {path} 에 {s} 가 없다')
        for name in names:
            if not name.endswith('/') and wanted(name):
                write_member(dest, name, z.read(name))
                n += 1
    return n


FP_JS = r"""
import fs from 'node:fs'; import path from 'node:path'; import { pathToFileURL } from 'node:url';
const src = process.argv[1];
const store = {};
globalThis.localStorage = { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
const el = () => ({ style: {}, dataset: {}, classList: { add() {}, remove() {}, toggle() {}, contains: () => false }, appendChild() {}, append() {}, addEventListener() {}, setAttribute() {}, querySelector: () => null });
globalThis.document = { documentElement: el(), head: el(), body: el(), createElement: el, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener() {} };
globalThis.location = { search: '', href: 'https://server.invalid/', hash: '', hostname: 'server.invalid' };
globalThis.window = globalThis;
globalThis.fetch = async url => { try { const t = fs.readFileSync(String(url), 'utf8'); return { ok: true, status: 200, text: async () => t }; } catch { return { ok: false, status: 404, text: async () => '' }; } };
const data = await import(pathToFileURL(path.join(src, 'ui', 'data.js')).href);
await data.loadData(path.join(src, 'data') + path.sep);
data.buildSystems(data.D);
console.log(data.D.fingerprint);
"""


def fingerprint(src):
    r = subprocess.run(['node', '--input-type=module', '-e', FP_JS, src], capture_output=True, text=True, encoding='utf-8')
    if r.returncode != 0:
        sys.exit(f'build_server: {src} 를 못 세웠다\n{r.stderr[-2000:]}')
    return r.stdout.strip().splitlines()[-1]


def render_rules():
    with open(RULES_SRC, encoding='utf-8') as f:
        text = f.read()
    uids = []
    if os.path.exists(ADMIN_FILE):
        with open(ADMIN_FILE, encoding='utf-8') as f:
            uids = [ln.strip() for ln in f if ln.strip() and not ln.strip().startswith('#')]
    for u in uids:
        if not all(c.isalnum() or c in '-_' for c in u):
            sys.exit(f'build_server: 관리자 uid 에 쓸 수 없는 글자 — {u!r}')
    if '__ADMIN_UIDS__' not in text:
        sys.exit('build_server: firestore.rules 에 __ADMIN_UIDS__ 자리가 없다')
    os.makedirs(os.path.dirname(RULES_OUT), exist_ok=True)
    with open(RULES_OUT, 'w', encoding='utf-8', newline='\n') as f:
        f.write(text.replace('__ADMIN_UIDS__', ', '.join(f"'{u}'" for u in uids)))
    return len(uids)


def main():
    if hasattr(sys.stdout, 'reconfigure'):
        sys.stdout.reconfigure(encoding='utf-8')   # Windows 콘솔(cp949)에서 「—」 · 「⚠」 가 안 깨지게
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument('--ref', default='HEAD', help='정식판 게임 파일을 뽑을 커밋 (기본 HEAD)')
    ap.add_argument('--src', default=None, help='커밋 대신 이 src 폴더에서 정식판을 뽑는다(시험용 — 배포는 커밋에서)')
    ap.add_argument('--demo', action='append', default=[], help='함께 실을 itch 데모 ZIP (build_demo.py 의 결과)')
    ap.add_argument('--no-check', action='store_true', help='판마다 Node 로 불러 지문을 찍는 검사를 건너뛴다')
    a = ap.parse_args()

    if os.path.isdir(GAME):
        shutil.rmtree(GAME)
    sets = [('live', (lambda d: from_dir(a.src, d)) if a.src else (lambda d: from_git(a.ref, d)), a.src or a.ref)]
    for z in a.demo:
        name = os.path.splitext(os.path.basename(z))[0]
        if name == 'live':
            sys.exit('build_server: 데모 ZIP 이름이 live 다')
        sets.append((name, lambda d, z=z: from_zip(z, d), z))
    seen = {}
    for name, fill, origin in sets:
        dest = os.path.join(GAME, name)
        n = fill(dest)
        fp = None if a.no_check else fingerprint(os.path.join(dest, 'src'))
        if fp and fp in seen:
            print(f'  ⚠ {name} 의 지문 {fp} 이 {seen[fp]} 과 같다 — 앞 판이 판정한다')
        if fp:
            seen[fp] = name
        print(f'game/{name}: {origin} · 파일 {n}' + (f' · 지문 {fp}' if fp else ''))
    admins = render_rules()
    print(f'규칙 사본: {os.path.relpath(RULES_OUT, ROOT)} · 관리자 uid {admins}' + ('' if admins else ' — ⚠ 비었다(퍼널 · 남의 사본 읽기가 막힌다 · 배포 전에 firebase_admin.local.txt)'))


if __name__ == '__main__':
    main()
