# -*- coding: utf-8 -*-
import os, sys, json, subprocess, glob, shutil
from concurrent.futures import ThreadPoolExecutor
from PIL import Image
sys.stdout.reconfigure(encoding='utf-8')

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = r'C:\Users\user\Desktop\python_text\git\TheSevenSimulationRPG'
ART = os.path.join(REPO, 'src', 'assets', 'art')
ext = sorted(glob.glob(os.path.expanduser(r'~\.vscode\extensions\openai.chatgpt-*-win32-x64')), key=os.path.getmtime)[-1]
CODEX = os.path.join(ext, 'bin', 'windows-x86_64', 'codex.exe')

REF = os.path.join(HERE, 'ref'); os.makedirs(REF, exist_ok=True)
def ref(src, name, bg=(40, 40, 40)):
    out = os.path.join(REF, name)
    if not os.path.exists(out):
        im = Image.open(src).convert('RGBA')
        base = Image.new('RGBA', im.size, bg + (255,)); base.alpha_composite(im)
        base.convert('RGB').save(out)
    return out

R = {
 'warrior': ref(os.path.join(ART, 'faces/gemini/hero/warrior_4.webp'), 'warrior.png'),
 'archer': ref(os.path.join(ART, 'faces/gemini/hero/archer_2.webp'), 'archer.png'),
 'mage': ref(os.path.join(ART, 'faces/gemini/hero/mage_3.webp'), 'mage.png'),
 'knight': ref(os.path.join(ART, 'faces/gemini/hero/knight_1.webp'), 'knight.png'),
 'satan': ref(os.path.join(ART, 'faces/gemini/monster/1900.webp'), 'satan.png'),
 'beelz': ref(os.path.join(ART, 'faces/gemini/monster/5900.webp'), 'beelzebub.png'),
 'mammon': ref(os.path.join(ART, 'faces/gemini/monster/3900.webp'), 'mammon.png'),
 'bg105': ref(os.path.join(ART, 'backgrounds/illustrate/background_stage_105.webp'), 'bg_105.png'),
}

STYLE = ("Art style: match the attached reference portraits exactly - the same grim dark-fantasy cartoon look: thick dark ink outlines, "
         "flat cel-shaded color with a light grunge texture, muted mid-value palette (not pastel, not pitch black), hollow shadowed eyes, "
         "gritty old-school look. Not a glossy 3D render, no anime, no sparkles, no lens flares, no neon glow, no gem facets. "
         "Absolutely no text, letters, numbers, logos or watermarks anywhere in the image.")

JOBS = {
 'k1_party_vs_satan': (
   "Create one finished key art illustration for a PC game store page, landscape 1536x1024. "
   "Scene: three adventurers in the lower foreground seen from a low three-quarter back angle - a fur-clad bearded warrior with a greataxe (like the warrior reference), "
   "a hooded archer drawing a bow (like the archer reference), an old grey-bearded mage holding fire in one hand (like the mage reference) - "
   "facing a colossal red horned demon lord (the Satan reference) who towers over a burning battlefield of broken spears and torn red banners. "
   "One clear focal point: the demon's face and the heroes' silhouettes, lit by red-orange firelight against a dark smoky sky. "
   "Keep the top-center band of the image calm and dark (empty smoky sky) so a title logo can be placed there later. ",
   ['warrior', 'archer', 'mage', 'satan', 'bg105']),
 'k2_seven_lords': (
   "Create one finished key art illustration for a PC game store page, landscape 1536x1024. "
   "Scene: seven huge demon-lord faces arranged in a wide arc across a dark stormy sky, each representing one deadly sin and each lit with its own color "
   "(red horned wrath demon like the Satan reference, golden crowned greedy ogre like the Mammon reference, a fly-faced gluttony demon like the Beelzebub reference, "
   "a pale grey goat-horned sloth lord, a green sea serpent of envy, a violet seductive lust demon, a pale fallen angel of pride). "
   "Below them, small but readable, a party of three heroes (warrior, knight, mage) stands on a rocky ridge with weapons drawn, facing up at them. "
   "Keep the center of the arc (middle of the image) emptier and darker so a title logo can sit there later. ",
   ['satan', 'mammon', 'beelz', 'warrior', 'knight', 'mage']),
 'k3_vertical_hero': (
   "Create one finished key art illustration for a PC game store page, portrait 1024x1536. "
   "Scene: a grim bearded warrior hero (like the warrior reference) in the lower-middle, waist-up, raising a legendary greatsword that glows with a hot orange ember edge; "
   "at his feet a broken treasure chest spills gold coins, a horned helmet and a rune-carved shield. Behind him, filling the upper half, "
   "the giant snarling face of a red horned demon lord (the Satan reference) emerging from smoke and fire. "
   "Strong silhouette, high contrast, readable even as a small thumbnail. Keep the top 20% darker and simpler for a title logo. ",
   ['warrior', 'satan', 'bg105']),
 'k4_loot_party': (
   "Create one finished key art illustration for a PC game store page, landscape 1536x1024. "
   "Scene: a party of three heroes (an armored knight in a closed helmet like the knight reference, a hooded archer like the archer reference, an old mage like the mage reference) "
   "standing around a freshly opened iron-bound treasure chest in a dark ruined dungeon; from the chest pours loot - a sword with an orange glow, "
   "a blue-glowing helmet, rings, gold coins - lighting their grim faces from below. In the shadows behind them, the red eyes and fangs of a huge fly-faced demon lord "
   "(like the Beelzebub reference) watch. Keep the upper third darker and simpler for a title logo. ",
   ['knight', 'archer', 'mage', 'beelz']),
}

def run(name):
    prompt, refs = JOBS[name]
    wd = os.path.join(HERE, 'runs', name); os.makedirs(wd, exist_ok=True)
    full = prompt + STYLE + " Generate exactly one image with the image generation tool, then reply with only the saved image path."
    open(os.path.join(wd, 'prompt.txt'), 'w', encoding='utf-8').write(full)
    cmd = [CODEX, 'exec', '-s', 'read-only', '-C', wd, '--skip-git-repo-check', '-c', 'model_reasoning_effort="low"', '--json', '-o', os.path.join(wd, 'last.txt')]
    for r in refs: cmd += ['-i', R[r]]
    cmd += ['-']
    with open(os.path.join(wd, 'events.jsonl'), 'w', encoding='utf-8') as ev:
        p = subprocess.run(cmd, input=full.encode('utf-8'), stdout=ev, stderr=subprocess.PIPE, timeout=900)
    last = open(os.path.join(wd, 'last.txt'), encoding='utf-8', errors='ignore').read().strip() if os.path.exists(os.path.join(wd, 'last.txt')) else ''
    # find image: from last.txt path or thread dir
    img = None
    for tok in last.replace('`', ' ').split():
        if tok.lower().endswith('.png') and os.path.exists(tok): img = tok
    if not img:
        try:
            first = json.loads(open(os.path.join(wd, 'events.jsonl'), encoding='utf-8').readline())
            tid = first.get('thread_id')
            cand = sorted(glob.glob(os.path.expanduser(rf'~\.codex\generated_images\{tid}\*.png')), key=os.path.getmtime)
            if cand: img = cand[-1]
        except Exception as e:
            pass
    out = None
    if img:
        out = os.path.join(HERE, 'out', name + '.png'); os.makedirs(os.path.dirname(out), exist_ok=True)
        shutil.copy(img, out)
    return name, p.returncode, out, p.stderr.decode('utf-8', 'ignore')[-300:]

if __name__ == '__main__':
    names = sys.argv[1:] or list(JOBS)
    with ThreadPoolExecutor(4) as ex:
        for name, rc, out, err in ex.map(run, names):
            print(name, rc, out, '' if out else err)
