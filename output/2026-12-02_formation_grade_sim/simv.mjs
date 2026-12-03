import fs from 'node:fs';
import { SYS, D, rngMod } from './boot.mjs';
const { arena } = SYS;
const { deriveSeed, makeRng } = rngMod;
const [first, last, out, only] = process.argv.slice(2);
const comps = [
  ['knight', 'archer', 'priest'], ['knight', 'mage', 'priest'], ['warrior', 'archer', 'priest'], ['knight', 'archer', 'archer'],
  ['knight', 'mage', 'mage'], ['knight', 'warrior', 'warrior'], ['warrior', 'mage', 'archer'], ['knight', 'priest', 'priest'],
];
const potion = D.potions.find(p => p.id === 'super_healing');
const loadout = { potions: Array.from({ length: 4 }, () => ({ id: potion.id, heal: potion.heal })), slotMax: 4 };
const RANKS = { front: [0, 0, 0], '2-1': [0, 0, 1], '1-2': [0, 1, 1], back: [1, 1, 1] };
const V = [];
const add = (f, card, rule, vals, extra = {}) => vals.forEach(v => V.push({ f, card, rule, ...extra, ...v }));
for (const f of Object.keys(RANKS)) V.push({ f, card: 'base' });
const G = (f, card, rule, vals, mk = p1 => ({ p1 })) => add(f, card, rule, vals.map(mk));
G('front', 'desperate_charge', 'desperate_charge', [0.10, 0.12, 0.15, 0.18, 0.20]);
G('front', 'iron_line', 'last_stand', [0, 0.03, 0.06, 0.12, 0.18]);
G('front', 'pursuit', 'pursuit', [0.09, 0.12, 0.16, 0.19, 0.23]);
G('2-1', 'mutual_cover', 'mutual_cover', [0.06, 0.17, 0.27, 0.37, 0.47], p2 => ({ p1: 0.3, p2 }));
G('2-1', 'hammer_splash', 'crane_wing', [0.34, 0.41, 0.47, 0.54, 0.61], p1 => ({ p1, p2: 0, p3: 1 }));
G('2-1', 'field_medics', 'field_medics', [0.47, 0.68, 0.93, 1.18, 1.43]);
G('1-2', 'guardian', 'guardian', [0.19, 0.23, 0.26, 0.29, 0.33]);
G('1-2', 'vanguard_barrier', 'vanguard_barrier', [0.25, 0.32, 0.40, 0.49, 0.60]);
G('1-2', 'aimed_fire', 'aimed_fire', [0.29, 0.37, 0.46, 0.57, 0.68]);
G('back', 'open_order', 'open_order', [0.33, 0.42, 0.50, 0.59, 0.66]);
G('back', 'volley', 'focused_fire', [0.14, 0.19, 0.24, 0.29, 0.34]);
G('back', 'rapid_deployment', 'rapid_deployment', [0.23, 0.28, 0.32, 0.37, 0.45]);
const vars = only ? V.filter(v => v.f === only) : V;
function team(classes, seed, key) {
  const m = arena.rollTierOpponent('champion', makeRng(deriveSeed(seed, key)), [], {
    floorRules: true, heroTier: 'rare', rarityWeights: { rare: 1 }, party: { heroes: classes.map(cls => ({ cls })) } });
  m.forEach((p, i) => { p.uid = p.hero.uid = 'u-' + key + '-' + i; });
  return m;
}
const lines = ['seed,f,card,p1,p2,comp,win,loss,draw'];
const t0 = Date.now(); let n = 0;
for (let seed = +first; seed <= +last; seed++) {
  const att = comps.map((c, i) => team(c, seed, 100 + i));
  const opp = comps.map((c, i) => team(c, seed, 200 + i));
  for (const v of vars) {
    const rules = v.card === 'base' ? [] : [{ card: v.card, rule: v.rule, p1: v.p1 ?? null, p2: v.p2 ?? null, p3: v.p3 ?? null }];
    const kit = { ...loadout, rules };
    for (let i = 0; i < att.length; i++) {
      const a = att[i].map((p, k) => ({ ...p, rank: RANKS[v.f][k] }));
      let w = 0, l = 0, d = 0;
      for (let j = 0; j < opp.length; j++) {
        const fs = deriveSeed(seed, 5000 + i * 100 + j);
        for (const rev of [false, true]) {
          const o = arena.fight(rev ? opp[j] : a, rev ? a : opp[j], makeRng(fs), rev ? loadout : kit, rev ? kit : loadout);
          n++;
          if (o.reason === 'timeout') d++;
          else if (o.won !== rev) w++; else l++;
        }
      }
      lines.push([seed, v.f, v.card, v.p1 ?? '', v.p2 ?? '', i, w, l, d].join(','));
    }
  }
}
fs.writeFileSync(out, lines.join('\n') + '\n');
console.log('fights', n, 'sec', (Date.now() - t0) / 1000);
