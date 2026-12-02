import io
p = 'src/game_logic/battle.js'
s = io.open(p, encoding='utf-8', newline='').read()
reps = [
 # pursuit bonus: damage to the lowest-hp-ratio living foe
 ("            if (card?.rule === 'focused_fire' && (d.rank ?? 0) === 0) return (1 + card.p1) * dd;\n",
  "            if (card?.rule === 'focused_fire' && (d.rank ?? 0) === 0) return (1 + card.p1) * dd;\n"
  "            if (card?.rule === 'pursuit' && card.p1) { const al = sideList(d.side).filter(x => x.hp > 0 && !x.summon); if (al.length && hpRatio(d) <= Math.min(...al.map(hpRatio))) return (1 + card.p1) * dd; }\n"),
 # last stand hp
 ("                lastStandUsed[d.side] = true;\n                d.hp = 1;\n",
  "                lastStandUsed[d.side] = true;\n                d.hp = Math.max(1, Math.round(d.hpMax * (card.p1 ?? 0)));\n"),
 # mutual cover reduction p2
 ("            return mate.hp > 0 && amount > 0 ? { mate, amount, card: cover.card } : null;",
  "            return mate.hp > 0 && amount > 0 ? { mate, amount, land: Math.floor(amount * (1 - (cover.p2 ?? 0))), card: cover.card } : null;"),
 ("                list.push([share.mate, share.amount, share.card]);",
  "                list.push([share.mate, share.land, share.card]);"),
 ("            if (share) sharedDamage += tacLand(a, share.mate, share.amount, share.card, d, ty, bar, by);",
  "            if (share) sharedDamage += tacLand(a, share.mate, share.land, share.card, d, ty, bar, by);"),
 # crane wing amplify p2
 ("            return back.length ? { back, amount, card: card.card, side } : null;",
  "            return back.length ? { back, amount, land: Math.floor(amount * (1 + (card.p2 ?? 0))), card: card.card, side } : null;"),
 ("            const total = wing.amount * copies;",
  "            const total = wing.land * copies;"),
]
for a, b in reps:
    n = s.count(a)
    assert n == 1, (n, a[:60])
    s = s.replace(a, b)
io.open(p, 'w', encoding='utf-8', newline='').write(s)
print('patched', len(reps))
