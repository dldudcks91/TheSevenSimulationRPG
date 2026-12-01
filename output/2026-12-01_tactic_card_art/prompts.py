COMMON = """Create ONE finished square illustration for a tactic card in a grim dark-fantasy medieval strategy RPG.

FORMAT: square picture, full-bleed scene that fills the whole canvas edge to edge. NO circle, NO medallion, NO rim, NO border, NO frame, NO vignette. No text, letters, numbers, symbols, diagrams, arrows-as-markers or UI.

READABILITY IS THE WHOLE POINT: the card is shown tiny (about 48 to 110 pixels). Use FEW, BIG figures: draw exactly the figures listed in SCENE and nobody else - no extra soldiers, no crowd, no distant army. Each standing person is large, about 55 to 60 percent of the picture height, and the group together fills most of the picture width - zoom in, little empty ground around the group. Keep every head and the key action inside the middle band of the picture (between 20% and 80% of the height) and away from the outer 6% on the left and right, because the top and bottom may be cropped. Leave clear empty ground between figures; no overlapping heads.

STYLE: copy ONLY the drawing style of the attached artworks (crops of older cards): flat-shaded dark cartoon woodcut, firm near-black outer outlines, few interior lines, warm ivory-grey steel, muted brick-red cloth, matte slate blue-grey ground, medium value colors. ALLIES: ivory steel helmet with a black visor slit, brick-red tunic and cape. ENEMIES (only if SCENE lists them): same build in muted blue cloth.

FLAT FILLS ONLY: every surface is one flat color plus one flat shadow shape. No texture, no grain, no noise, no speckles, no scratches, no fine cracks, no splatter dots.

NOT CUTE: grim and angular, adult proportions, heavy armor; no chibi, no round toy shapes, no candy colors, no sparkles.

BACKGROUND: plain flat slate blue-grey battlefield ground with at most one or two big simple shapes (a low ridge, a horizon band). Nothing else.

The enemy side is to the RIGHT. Moderately elevated three-quarter side view.

SCENE:
"""

SCENES = {
    # 진형 16
    "wedge": "THREE allies in an arrowhead pointing right. The crested leader stands at the tip, thrusting a spear at ONE blue enemy at the far right; the two other allies stand behind him, one upper-left and one lower-left, all three weapons converging on that same enemy. The triangle shape is the first read.",
    "shieldwall": "TWO allied shieldbearers stand side by side at the right holding big overlapping round red shields facing right, two blue-fletched enemy arrows stuck in the shields. ONE allied archer crouches safely behind them at the left, unhurt.",
    "guard": "THREE allies. The crested leader holding a small ochre pennant stands at the left-center. A big heavy-armored bodyguard has stepped in front of him (to the right) and raises a tall red shield that catches a blue enemy arrow meant for the leader. The third ally stands behind the leader.",
    "turtle": "THREE allies huddled tightly together under a box of raised rectangular red shields: one shield wall facing right and a flat shield roof above them, their three helmets visible in the dark gap under the roof edge. Four blue-fletched enemy arrows stuck in the shields.",
    "guardian": "ONE crested leader stands alone at the right front, planting a huge red tower shield, two blue arrows stuck in it. TWO allies stand close together behind him at the left, safe in his long shadow.",
    "desperate_charge": "THREE allies charging to the right side by side in one row, swords raised high, capes streaming back, leaning hard into the run. Three big ochre dust strokes behind their boots. Reckless, all-out attack.",
    "mutual_cover": "TWO allied shieldbearers at the right front: a blue enemy blade strikes at one of them and the other has stepped sideways to thrust his red shield in front of his partner, taking the blow. ONE allied spearman waits at the left rear.",
    "open_order": "THREE allies spread far apart across the left half of the ground with wide empty gaps between them. ONE big flat orange fire blast bursts harmlessly in the empty gap between them, hitting nobody.",
    "iron_line": "THREE allies stand on a rocky riverbank facing right, a wide deep-blue river with two pale curling waves right behind them at the left, no way back. The middle one is down on one knee, bleeding, bracing on his upright sword and refusing to fall; the other two stand firm beside him.",
    "pursuit": "THREE allies running to the right in a tight pack, chasing ONE limping wounded blue enemy at the far right who clutches his bleeding side. A wide empty gap between the pack and the enemy; a dropped blue shield on the ground behind him.",
    "hammer_anvil": "THREE allies in a crescent that opens to the right: one at the upper right tip, one at the lower right tip, the crested leader at the back of the curve on the left. TWO blue enemies stand trapped inside the hollow of the crescent, one in front of the other.",
    "field_medics": "TWO bandaged allies fight at the right front, facing right. ONE allied medic wearing an ivory apron over red cloth kneels at the left rear beside an open satchel, tossing a bold ivory roll of bandage toward them. No cross symbols.",
    "vanguard_barrier": "ONE ally stands at the right front completely wrapped by ONE bright cyan crescent-shaped magic barrier in front of him. TWO allies stand at the left rear, outside the barrier.",
    "aimed_fire": "ONE allied shieldbearer crouches low at the right front. TWO allied archers stand tall at the left rear drawing their bows, both arrows aimed over his head at the same point to the right, where one small pale glint shines.",
    "volley": "THREE allied archers stand in a line at the left, all loosing arrows to the right at once. Their three arrows fly toward ONE blue enemy shieldbearer at the far right whose shield already bristles with arrows.",
    "rapid_deployment": "THREE allies sprinting forward to the right and fanning apart as they go, short ochre dust marks at their boots. The middle one raises a small ochre signal pennant. Speed and spreading out.",
    # 그 밖 2 (그림 있음)
    "duel": "TWO knights only, crossing swords in the center: the red-caped allied leader with a red crest at the left, the blue-caped enemy leader with a horned helmet at the right. A red banner behind the left knight, a blue banner behind the right knight. Ochre background.",
    "trojan": "A big wooden horse on wheels standing beside a grey stone castle gate on the right. ONE red-caped allied soldier climbs down a rope out of the horse's belly. Dark slate night sky.",
    # 그 밖 8 (그림 없음 · 기획 중)
    "charge": "TWO allied knights on armored horses charging to the right with lances lowered, cloaks flying. ONE allied footsoldier at the left rear, left behind, just starting to move.",
    "retreat": "A wounded allied front fighter turns away and stumbles back to the left, clutching his side. A fresh allied shieldbearer strides past him to the right to take his place. A third ally stands at the left rear.",
    "poison_arrow": "THREE allied archers. The middle one dips his arrowhead into a clay pot of bubbling sickly-green venom; the two others draw bows with green dripping arrowheads aimed to the right.",
    "fire_arrow": "THREE allied archers loosing flaming arrows to the right; an iron brazier with big flat orange flames stands beside them at the left.",
    "baggage": "A small two-wheeled wooden supply cart loaded with barrels and red potion bottles at the left. ONE allied quartermaster on the cart hands red potion bottles to TWO allies at the right.",
    "unity": "THREE allies standing shoulder to shoulder facing right, all three raising their swords together so the blades cross at one point above their heads.",
    "dying_curse": "ONE fallen ally lies on the ground at the left; thick purple-black curse smoke rises from his body and streams to the right onto TWO blue enemies, whose armor and shields crack under it.",
    "giant": "ONE allied hero grown huge, filling most of the picture height, stands between TWO fallen allies lying on the ground at his feet. TWO blue enemies at the right are only knee-high to him and step back.",
}

# v2 고침 (2026-12-01) — 산개 · 학익진 · 수호자 · 거짓 후퇴 · 거인
SCENES.update({
    "open_order": "THREE allies standing FAR APART from each other: one at the left, one in the middle, one at the right, each separated by a wide empty gap; each one crouches and raises an arm to shield his face. TWO big flat orange fire bursts strike the EMPTY ground in the gaps between them, hitting nobody. The fire falls from the enemy side; the allies did NOT cast it, their hands are empty of magic.",
    "hammer_anvil": "Seen from high above. THREE allies stand at three points of a wide crescent that opens to the right: one at the upper middle, one at the lower middle, the crested leader at the left. TWO blue enemies stand close together in the empty center inside the crescent. Wide empty ground between every figure; nobody overlaps. All three allies point their weapons inward at the trapped enemies.",
    "guardian": "ONE crested leader stands ALONE at the right, planting a huge plain flat red tower shield (no pattern) facing right, three blue-fletched enemy arrows stuck in it. Behind him at the LEFT, TWO allies crouch low, hidden and safe behind his back. The lone leader in front is the first read.",
    "retreat": "TWO allies swap places in the middle: a wounded, bleeding ally turns and walks BACK to the left clutching his side, while a fresh ally with a raised shield strides FORWARD to the right past him; they pass shoulder to shoulder. A THIRD ally waits at the left. ONE blue enemy at the right raises a sword at the empty spot.",
    "giant": "ONE allied hero grown HUGE stands at the left-center, filling about 80 percent of the picture height. TWO fallen allies lie at his feet. THREE small blue enemies at the right, only as tall as his knees, step back in fear.",
})

# v3 고침 — 산개 · 거짓 후퇴
SCENES.update({
    "open_order": "THREE allies spread FAR APART: one near the left edge, one at the center, one near the right edge; the empty gap between neighbours is as wide as a whole figure. They stand tall, each stepping sideways away from the blasts. In the two wide gaps, TWO round flat orange fire explosions burst on the empty ground with dark scorch marks, hitting nobody. Lots of empty ground between the three: scattered, not a group.",
    "retreat": "The two middle figures face OPPOSITE directions and cross each other: on the right, a wounded bleeding ally has turned his back to the enemy side and limps away to the LEFT clutching his side; on the left, a fresh ally with a raised red shield charges forward to the RIGHT past him. A THIRD ally stands at the far left. No enemies.",
})
