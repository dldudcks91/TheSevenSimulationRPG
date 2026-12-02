import fs from 'node:fs';
import { SYS, D, rngMod } from './boot.mjs';
const { arena } = SYS; const { deriveSeed, makeRng } = rngMod;
const [first, last, out] = process.argv.slice(2);
const comps = [['knight','archer','priest'],['knight','mage','priest'],['warrior','archer','priest'],['knight','archer','archer'],['knight','mage','mage'],['knight','warrior','warrior'],['warrior','mage','archer'],['knight','priest','priest']];
const potion = D.potions.find(p => p.id === 'super_healing');
const loadout = { potions: Array.from({ length: 4 }, () => ({ id: potion.id, heal: potion.heal })), slotMax: 4 };
const team = (cls, seed, key) => { const m = arena.rollTierOpponent('champion', makeRng(deriveSeed(seed, key)), [], { floorRules: true, heroTier: 'rare', rarityWeights: { rare: 1 }, party: { heroes: cls.map(c => ({ cls: c })) } }); m.forEach((p, i) => { p.uid = p.hero.uid = 'u' + key + '-' + i; }); return m; };
const rows = ['seed,i,j,rev,card,win,dur,firstKill,frontKill,kills,dmgOut,dmgOutBack,foeHeal,foePot,dmgIn'];
for (let seed = +first; seed <= +last; seed++) {
  const A = comps.map((c, i) => team(c, seed, 100 + i).map(p => ({ ...p, rank: [0, 0, 1][0] })));
  const A2 = comps.map((c, i) => team(c, seed, 100 + i)).map(t => t.map((p, k) => ({ ...p, rank: [0, 0, 1][k] })));
  const O = comps.map((c, i) => team(c, seed, 200 + i));
  for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) for (const card of ['none', 'crane']) for (const rev of [false, true]) {
    const kit = { ...loadout, rules: card === 'none' ? [] : [{ card: 'hammer_anvil', rule: 'crane_wing', p1: 0.3, p2: null, p3: null }] };
    const fs_ = deriveSeed(seed, 5000 + i * 100 + j);
    const r = arena.fight(rev ? O[j] : A2[i], rev ? A2[i] : O[j], makeRng(fs_), rev ? loadout : kit, rev ? kit : loadout);
    const me = rev ? 'e' : 'p', foe = rev ? 'p' : 'e';
    const foeRank = k => O[j][+k.slice(1)]?.rank ?? 0;
    const isFoe = k => typeof k === 'string' && k.length === 2 && k[0] === foe;
    const isMe = k => typeof k === 'string' && k.length === 2 && k[0] === me;
    let firstKill = '', frontKill = '', kills = 0, dmgOut = 0, dmgOutBack = 0, foeHeal = 0, foePot = 0, dmgIn = 0;
    for (const e of r.timeline) {
      if (e.e === 'down' && isFoe(e.u)) { kills++; if (firstKill === '') firstKill = e.t; if (frontKill === '' && foeRank(e.u) === 0) frontKill = e.t; }
      else if (e.e === 'heal' && isFoe(e.d)) foeHeal += e.amt ?? 0;
      else if (e.e === 'potion' && isFoe(e.u)) foePot += e.amt ?? 0;
      else if (typeof e.dmg === 'number' && e.dmg > 0 && e.e !== 'heal') {
        if (isFoe(e.d)) { dmgOut += e.dmg; if (foeRank(e.d) !== 0) dmgOutBack += e.dmg; }
        else if (isMe(e.d)) dmgIn += e.dmg;
      }
    }
    const win = r.reason === 'timeout' ? 0.5 : (r.won !== rev ? 1 : 0);
    rows.push([seed, i, j, +rev, card, win, r.durationSec, firstKill, frontKill, kills, dmgOut, dmgOutBack, foeHeal, foePot, dmgIn].join(','));
  }
}
fs.writeFileSync(out, rows.join('\n') + '\n');
