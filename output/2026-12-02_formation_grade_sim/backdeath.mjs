import fs from 'node:fs';
import { SYS, D, rngMod } from './boot.mjs';
const { arena } = SYS; const { deriveSeed, makeRng } = rngMod;
const [first, last, out] = process.argv.slice(2);
const comps = [
  ['knight', 'archer', 'priest'], ['knight', 'mage', 'priest'], ['warrior', 'archer', 'priest'], ['knight', 'archer', 'archer'],
  ['knight', 'mage', 'mage'], ['knight', 'warrior', 'warrior'], ['warrior', 'mage', 'archer'], ['knight', 'priest', 'priest'],
];
const potion = D.potions.find(p => p.id === 'super_healing');
const loadout = { potions: Array.from({ length: 4 }, () => ({ id: potion.id, heal: potion.heal })), slotMax: 4 };
const team = (cls, seed, key) => { const m = arena.rollTierOpponent('champion', makeRng(deriveSeed(seed, key)), [], { floorRules: true, heroTier: 'rare', rarityWeights: { rare: 1 }, party: { heroes: cls.map(c => ({ cls: c })) } }); m.forEach((p, i) => { p.uid = p.hero.uid = 'u' + key + '-' + i; }); return m; };
const rows = ['seed,i,j,side,ranks,oppcomp,firstDown,backDownWhileFront,backDmgFrontAlive,backDmgTotal,backDmgLeaderAlone,sideDmgFrontAlive,downs'];
for (let seed = +first; seed <= +last; seed++) {
  const A = comps.map((c, i) => team(c, seed, 100 + i)), O = comps.map((c, i) => team(c, seed, 200 + i));
  for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) {
    const r = arena.fight(A[i], O[j], makeRng(deriveSeed(seed, 5000 + i * 100 + j)), loadout, loadout);
    for (const [side, pre, T, oc] of [['A', 'p', A[i], j], ['O', 'e', O[j], i]]) {
      const rank = k => T[+k.slice(1)]?.rank ?? 0;
      const mine = k => typeof k === 'string' && k.length === 2 && k[0] === pre;
      const alive = { [pre + 0]: true, [pre + 1]: true, [pre + 2]: true };
      const frontAlive = () => [0, 1, 2].some(n => (T[n].rank ?? 0) === 0 && alive[pre + n]);
      const leaderAlone = () => (T[0].rank ?? 0) === 0 && alive[pre + 0] && ![1, 2].some(n => (T[n].rank ?? 0) === 0 && alive[pre + n]);
      let firstDown = '', bdwf = 0, bf = 0, bt = 0, bl = 0, sf = 0; const downs = [];
      let lastT = -1, sameT = [];
      for (const e of r.timeline) {
        if (e.e === 'down' && mine(e.u)) {
          const isBack = rank(e.u) !== 0;
          if (!firstDown) {
            const simult = r.timeline.filter(x => x.e === 'down' && mine(x.u) && x.t === e.t).map(x => rank(x.u) !== 0);
            firstDown = simult.some(b => b) && simult.some(b => !b) ? 'both' : isBack ? 'back' : 'front';
          }
          if (isBack && frontAlive()) bdwf = 1;
          alive[e.u] = false; downs.push((isBack ? 'B' : 'F') + e.t);
        } else if (e.e === 'rise' && mine(e.u)) alive[e.u] = true;
        else if (mine(e.d) && typeof e.dmg === 'number' && e.dmg > 0) {
          const fa = frontAlive();
          if (fa) sf += e.dmg;
          if (rank(e.d) !== 0) { bt += e.dmg; if (fa) bf += e.dmg; if (leaderAlone()) bl += e.dmg; }
        }
      }
      rows.push([seed, i, j, side, T.map(p => p.rank ?? 0).join(''), comps[oc].join('+'), firstDown, bdwf, bf, bt, bl, sf, downs.join(' ')].join(','));
    }
  }
}
fs.writeFileSync(out, rows.join('\n') + '\n');
