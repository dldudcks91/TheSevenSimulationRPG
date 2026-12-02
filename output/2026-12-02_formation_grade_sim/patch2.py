import io
p = 'src/game_logic/battle.js'
s = io.open(p, encoding='utf-8', newline='').read()
reps = [
 ("            if (!card || !lead || lead.hp <= 0 || !aloneInFront(lead, sideList(d.side))) return 1;",
  "            if (!card || (card.p2 !== 1 && (!lead || lead.hp <= 0 || !aloneInFront(lead, sideList(d.side))))) return 1;"),
 ("            return back.length ? { back, amount, land: Math.floor(amount * (1 + (card.p2 ?? 0))), card: card.card, side } : null;",
  "            return back.length ? { back, amount, splash: card.p3 === 1, land: Math.floor(amount * (1 + (card.p2 ?? 0))), card: card.card, side } : null;"),
 ("            if (wing) damage -= wing.amount;",
  "            if (wing && !wing.splash) damage -= wing.amount;"),
 ("            const frontDamage = total - (wing?.amount ?? 0);",
  "            const frontDamage = total - (wing && !wing.splash ? wing.amount : 0);"),
]
for a, b in reps:
    n = s.count(a); assert n == 1, (n, a[:70]); s = s.replace(a, b)
io.open(p, 'w', encoding='utf-8', newline='').write(s)
print('patched', len(reps))
