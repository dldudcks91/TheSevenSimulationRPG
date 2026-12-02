"""src/ 를 지금 그대로 떠 둔다 — 그림은 빼고 assets/**/*.js 는 넣는다 · arena.js 에 차림 덮어쓰기(kit) 하나만 얹는다(스냅샷 안에서만).
python snap.py <저장소 폴더>   (2026-12-01 r622_league/harness/snap.py 에서 옮김 · battle.js 실험 패치는 뺐다)"""
import shutil, subprocess, time, sys
from pathlib import Path
REPO = Path(sys.argv[1])
HERE = Path(__file__).resolve().parent
DST = HERE / 'snap'
def ignore(dirpath, names):
    d = Path(dirpath)
    if 'assets' in d.parts:
        return [n for n in names if (d / n).is_file() and not n.endswith('.js')]
    return []
if DST.exists(): shutil.rmtree(DST)
shutil.copytree(REPO / 'src', DST / 'src', ignore=ignore)
ar = DST / 'src' / 'game_logic' / 'arena.js'
t = ar.read_text(encoding='utf-8')
old_sig = "function rollTierOpponent(tierId, rng, taken = [], { floorRules = false, rarityWeights = null, heroTier = null, party = null } = {}) {"
new_sig = "function rollTierOpponent(tierId, rng, taken = [], { floorRules = false, rarityWeights = null, heroTier = null, party = null, kit: kitOver = null } = {}) {"
old_kit = "const kit = { ...T, ...(rarityWeights ? { rarityWeights: { ...rarityWeights } } : {}), ...(heroTier ? { heroTier } : {}) };"
new_kit = "const kit = { ...T, ...(kitOver ?? {}), ...(rarityWeights ? { rarityWeights: { ...rarityWeights } } : {}), ...(heroTier ? { heroTier } : {}) };"
assert t.count(old_sig) == 1 and t.count(old_kit) == 1, 'arena.js 모양이 바뀌었다'
ar.write_text(t.replace(old_sig, new_sig).replace(old_kit, new_kit), encoding='utf-8')
shutil.copy(HERE / 'stat_sweep.html', DST / 'src' / 'dev' / 'stat_sweep.html')
head = subprocess.run(['git', '-C', str(REPO), 'rev-parse', '--short', 'HEAD'], capture_output=True, text=True).stdout.strip()
dirty = subprocess.run(['git', '-C', str(REPO), 'status', '--short', 'src'], capture_output=True, text=True).stdout.strip()
(HERE / 'SNAP_AT.txt').write_text(f"{time.strftime('%Y-%m-%d %H:%M:%S')} HEAD {head} + 작업 폴더\n{dirty or '(src clean)'}\n", encoding='utf-8')
print('snap', time.strftime('%H:%M:%S'), head, 'dirty' if dirty else 'clean')
