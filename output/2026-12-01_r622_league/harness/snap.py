"""src/ 를 지금 그대로 떠 둔다 — 그림은 빼고 assets/**/*.js 는 넣는다 · arena.js 에 차림 덮어쓰기(kit) 하나만 얹는다(스냅샷 안에서만)."""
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
# 하네스 전용 — rollTierOpponent 가 차림(kit)을 받아 등급 행을 덮는다 (레벨 단위 측정)
ar = DST / 'src' / 'game_logic' / 'arena.js'
t = ar.read_text(encoding='utf-8')
old_sig = "function rollTierOpponent(tierId, rng, taken = [], { floorRules = false, rarityWeights = null, heroTier = null, party = null } = {}) {"
new_sig = "function rollTierOpponent(tierId, rng, taken = [], { floorRules = false, rarityWeights = null, heroTier = null, party = null, kit: kitOver = null } = {}) {"
old_kit = "const kit = { ...T, ...(rarityWeights ? { rarityWeights: { ...rarityWeights } } : {}), ...(heroTier ? { heroTier } : {}) };"
new_kit = "const kit = { ...T, ...(kitOver ?? {}), ...(rarityWeights ? { rarityWeights: { ...rarityWeights } } : {}), ...(heroTier ? { heroTier } : {}) };"
assert t.count(old_sig) == 1 and t.count(old_kit) == 1, 'arena.js 모양이 바뀌었다'
t = t.replace(old_sig, new_sig).replace(old_kit, new_kit)
ar.write_text(t, encoding='utf-8')
# 하네스 전용 — 실험 nosure=1 이면 마법 무기도 적중을 굴린다(마법사 「안 빗나감」 몫 재기 · 2026-11-30)
bt = DST / 'src' / 'game_logic' / 'battle.js'
b = bt.read_text(encoding='utf-8')
old_sure = "sureHit: c.basic_attack === false,"
assert b.count(old_sure) == 1, 'battle.js 모양이 바뀌었다'
bt.write_text(b.replace(old_sure, "sureHit: c.basic_attack === false && !globalThis.__noSureHit,"), encoding='utf-8')
shutil.copy(HERE / 'priest_lv.html', DST / 'src' / 'dev' / 'priest_lv.html')
head = subprocess.run(['git', '-C', str(REPO), 'rev-parse', '--short', 'HEAD'], capture_output=True, text=True).stdout.strip()
dirty = subprocess.run(['git', '-C', str(REPO), 'status', '--short', 'src'], capture_output=True, text=True).stdout.strip()
(HERE / 'SNAP_AT.txt').write_text(f"{time.strftime('%Y-%m-%d %H:%M:%S')} HEAD {head}\n{dirty or '(src clean)'}\n", encoding='utf-8')
print('snap', time.strftime('%H:%M:%S'), head, 'dirty' if dirty else 'clean')
