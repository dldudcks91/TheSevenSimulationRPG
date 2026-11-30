# -*- coding: utf-8 -*-
SETUP_JS = r"""
(want) => {
  const T = __T, G = T.G, SYS = T.SYS, D = T.D, now = T.now();
  const cap = D.balance.hero_level_cap;
  const used = new Set(), picked = [];
  for (const [cls, bi, si] of want) {
    let h = G.heroes.find(x => x.cls === cls && !used.has(x.uid) && !/goblin/i.test(x.name.en || ''));
    if (!h) { const r = SYS.game.adminHero(G, cls, cap); h = r.hero; }
    if (!h) return { err: 'nohero ' + cls };
    used.add(h.uid); picked.push(h);
    let xp = 0; for (let l = h.level; l < cap; l++) xp += SYS.hero.xpNeeded(l);
    SYS.hero.grantXp(h, xp);
    for (const k of Object.keys(h.stats)) h.stats[k] = Math.max(h.stats[k], 20);
    const st = SYS.game.advanceState(G, h.uid, now);
    const br = st.branches[+bi];
    h.masteryPoints = Math.max(h.masteryPoints ?? 0, 30);
    h.advance = br.id; h.advanceSkill = null;
    SYS.game.advanceLearn(G, h.uid, br.skills[+si]);
    for (let i = 0; i < 5; i++) SYS.game.advanceRank(G, h.uid, 'skill', 0, 1);
    for (let i = 0; i < 5; i++) SYS.game.advanceRank(G, h.uid, 'common', i % 3, 1);
  }
  // party = picked, in order
  for (const uid of [...SYS.game.partyOf(G)]) SYS.game.toggleParty(G, uid, now);
  for (const h of picked) SYS.game.toggleParty(G, h.uid, now);
  T.save();
  return picked.map(h => [h.name.en, h.cls, h.advance, h.advanceSkill, h.level]);
}
"""
