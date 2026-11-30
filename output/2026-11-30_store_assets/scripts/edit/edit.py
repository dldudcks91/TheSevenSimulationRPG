# -*- coding: utf-8 -*-
"""Trailer editor: builds 1920x1080 frames and pipes them to ffmpeg.
usage: python edit.py <lang> <variant: steam|crazy_land|crazy_port> [out]"""
import os, sys, json, bisect, math, subprocess, glob
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageEnhance
sys.stdout.reconfigure(encoding='utf-8')

HERE = os.path.dirname(os.path.abspath(__file__))
SCR = os.path.dirname(HERE)
REC = os.path.join(SCR, 'rec')
KEY = os.path.join(SCR, 'keyart')
REPO = r'C:\Users\user\Desktop\python_text\git\TheSevenSimulationRPG'
FFMPEG = glob.glob(os.path.expandvars(r'%LOCALAPPDATA%\Microsoft\WinGet\Packages\Gyan.FFmpeg*\ffmpeg-*\bin\ffmpeg.exe'))[0]
lang = sys.argv[1] if len(sys.argv) > 1 else 'en'
variant = sys.argv[2] if len(sys.argv) > 2 else 'steam'
FPS = 60
W, H = (1080, 1620) if variant == 'crazy_port' else (1920, 1080)

LOGO = Image.open(os.path.join(REPO, r'src\assets\art\logo\source\codex_20261027\installed\08_dagger_trim.png')).convert('RGBA')
KEYART = Image.open(os.path.join(KEY, 'out', 'k1_party_vs_satan.png')).convert('RGB')
PICKS = json.load(open(os.path.join(HERE, f'picks_{lang}.json')))

FONT_EN = r'C:\Windows\Fonts\georgiab.ttf'
FONT_KO = r'C:\Windows\Fonts\malgunbd.ttf'
TXT = {
 'en': {'party': 'SEND YOUR PARTY INTO BATTLE', 'adv': 'ADVANCE YOUR CLASS', 'skills': 'UNLEASH ADVANCED SKILLS',
        'loot': 'LOOT  ·  EQUIP  ·  SYNTHESIZE', 'caravan': 'ESCORT CARAVANS ACROSS THE MAP', 'arena': 'PROVE YOUR PARTY IN THE ARENA',
        'lords': 'FACE THE LORDS OF SIN', 'wish': 'WISHLIST ON STEAM'},
 'ko': {'party': '파티를 원정에 보내라', 'adv': '전직하라', 'skills': '전직 스킬을 펼쳐라',
        'loot': '줍고  ·  입히고  ·  합성하라', 'caravan': '지도 위 상단을 호위하라', 'arena': '결투장에서 증명하라',
        'lords': '죄종의 군주들에 맞서라', 'wish': '스팀에서 찜하기'},
}[lang]

# ---------- sources
class Clip:
    def __init__(self, name):
        self.d = os.path.join(REC, 'clips', name)
        fr = json.load(open(os.path.join(self.d, 'frames.json')))
        self.t0 = fr[0]['t']; self.ts = [f['t'] - self.t0 for f in fr]; self.files = [f['file'] for f in fr]
        self.cache = (None, None)
        self.size = Image.open(os.path.join(self.d, self.files[0])).size
    def at(self, t):
        i = max(0, bisect.bisect_right(self.ts, t) - 1)
        if self.cache[0] != i:
            self.cache = (i, Image.open(os.path.join(self.d, self.files[i])).convert('RGB'))
        return self.cache[1]

CLIPS = {}
def clip(name):
    if name not in CLIPS: CLIPS[name] = Clip(name)
    return CLIPS[name]

STILLS = {}
def still(name):
    if name not in STILLS: STILLS[name] = Image.open(os.path.join(REC, 'ui', lang, name + '.png')).convert('RGB')
    return STILLS[name]

def ease(x):
    x = min(1, max(0, x)); return x * x * (3 - 2 * x)

def lerp_box(a, b, k):
    return tuple(a[i] + (b[i] - a[i]) * k for i in range(4))

def fit_box(box, aspect):
    """adjust (x0,y0,x1,y1) to aspect around center"""
    x0, y0, x1, y1 = box; cx, cy = (x0 + x1) / 2, (y0 + y1) / 2; w, h = x1 - x0, y1 - y0
    if w / h > aspect: w = h * aspect
    else: h = w / aspect
    return (cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2)

def render_box(img, box):
    if W < H:  # portrait target: show the 16:9 box across the width, fill above/below with a blurred zoom
        box = fit_box(box, 16 / 9)
        fg_h = int(W * 9 / 16)
        fg = img.resize((W, fg_h), Image.LANCZOS, box=box)
        bw = (box[3] - box[1]) * W / H
        cx = (box[0] + box[2]) / 2
        bgb = (cx - bw / 2, box[1], cx + bw / 2, box[3])
        bg = img.resize((W // 4, H // 4), Image.BILINEAR, box=bgb).filter(ImageFilter.GaussianBlur(6)).resize((W, H), Image.BILINEAR)
        bg = ImageEnhance.Brightness(bg).enhance(0.45)
        bg.paste(fg, (0, (H - fg_h) // 2))
        return bg
    box = fit_box(box, W / H)
    return img.resize((W, H), Image.LANCZOS if (box[2] - box[0]) > W * 1.2 else Image.BICUBIC, box=box)

def frac(img, fb):
    w, h = img.size
    return (fb[0] * w, fb[1] * h, fb[2] * w, fb[3] * h)

# crops in source px of 2880x1620 battle frames (cards at x 654-2226, y 480-1380)
# battle sources are 1920x1080 with cards drawn at 1.5x (cards at x 300-1620, y 255-1010) - zoom stays <= 1.15x
SW, SH = 1920, 1080
CX, CY = 960, 632
def cbox(w):
    h = w * 9 / 16
    x0 = min(max(0, CX - w / 2), SW - w); y0 = min(max(0, CY - h / 2), SH - h)
    return (x0, y0, x0 + w, y0 + h)
FULL = (0, 0, SW, SH)
ZOOM = FULL
TIGHT0, TIGHT1 = cbox(1780), cbox(1680)
# hand-picked windows (seconds into each battle clip) - boss alive for hook / climax (checked on contact sheets)
CUTS = json.load(open(os.path.join(HERE, f'cuts_{lang}.json')))   # from pick2.py (stall-free, boss-alive windows checked on contact sheets)
if variant == 'crazy_port':
    # portrait: keep the whole card block (1572 wide) -> box aspect 2:3 is impossible; handled in render_box via fit (we pad)
    pass

# ---------- pick windows
used = {b: set() for b in PICKS}
def take(b, min_t=0.0, best=False):
    lst = [(i, p) for i, p in enumerate(PICKS[b]) if i not in used[b] and p['t'] >= min_t]
    if best: lst.sort(key=lambda x: -x[1]['n'])
    i, p = lst[0]; used[b].add(i); return p['t']

# ---------- text helpers
def text_layer(txt, size, font=None, color=(236, 226, 206), tracking=0.12, bar=True):
    font = ImageFont.truetype(font or (FONT_KO if lang == 'ko' else FONT_EN), size)
    chars = list(txt)
    adv = [font.getlength(c) for c in chars]
    track = size * tracking if lang == 'en' else size * 0.04
    tw = int(sum(adv) + track * (len(chars) - 1)) + 8
    th = int(size * 1.6)
    lay = Image.new('RGBA', (tw + 40, th + 30), (0, 0, 0, 0))
    sh = Image.new('L', lay.size, 0)
    d = ImageDraw.Draw(lay); ds = ImageDraw.Draw(sh)
    x = 20
    for c, a in zip(chars, adv):
        ds.text((x, 10), c, font=font, fill=255)
        d.text((x, 10), c, font=font, fill=color + (255,))
        x += a + track
    shadow = sh.filter(ImageFilter.GaussianBlur(size / 6)).point(lambda v: int(v * 0.9))
    out = Image.new('RGBA', lay.size, (0, 0, 0, 0))
    out.paste((0, 0, 0, 255), (0, 0), shadow)
    out.alpha_composite(lay)
    if bar:
        bd = ImageDraw.Draw(out)
        bw = min(tw * 0.5, 260); y = int(size * 1.38) + 10
        bd.rectangle([out.width / 2 - bw / 2, y, out.width / 2 + bw / 2, y + max(2, size // 20)], fill=(190, 30, 22, 255))
    return out

CAP_CACHE = {}
def caption(img, key, alpha, y_frac=0.86, size=None):
    if alpha <= 0: return img
    size = size or (54 if W >= 1920 else 46)
    if (key, size) not in CAP_CACHE: CAP_CACHE[(key, size)] = text_layer(TXT[key], size)
    lay = CAP_CACHE[(key, size)]
    base = img.convert('RGBA')
    # dark band
    band = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    bh = int(lay.height * 1.9); by = int(H * y_frac - bh / 2)
    grad = np.zeros((H, W), np.uint8)
    for yy in range(max(0, by), min(H, by + bh)):
        k = 1 - abs((yy - by) / bh * 2 - 1)
        grad[yy, :] = int(150 * min(1, k * 1.6) * alpha)
    band.putalpha(Image.fromarray(grad))
    base = Image.alpha_composite(base, band)
    l2 = lay.copy(); l2.putalpha(l2.getchannel('A').point(lambda v: int(v * alpha)))
    base.alpha_composite(l2, (int(W / 2 - lay.width / 2), int(H * y_frac - lay.height / 2)))
    return base.convert('RGB')

def logo_img(width):
    return LOGO.resize((int(width), int(LOGO.height * width / LOGO.width)), Image.LANCZOS)

def paste_logo(img, width, cx, cy, alpha=1.0, glow=True):
    lg = logo_img(width)
    base = img.convert('RGBA')
    x, y = int(cx - lg.width / 2), int(cy - lg.height / 2)
    a = lg.getchannel('A')
    halo = Image.new('L', base.size, 0); halo.paste(a, (x, y))
    sh = halo.filter(ImageFilter.GaussianBlur(width / 60)).point(lambda v: int(v * 0.95 * alpha))
    base = Image.composite(Image.new('RGBA', base.size, (0, 0, 0, 255)), base, sh)
    if glow:
        g = halo.filter(ImageFilter.GaussianBlur(width / 25)).point(lambda v: int(v * 0.5 * alpha))
        base = Image.composite(Image.new('RGBA', base.size, (200, 40, 20, 255)), base, g)
    if alpha < 1: lg.putalpha(a.point(lambda v: int(v * alpha)))
    base.alpha_composite(lg, (x, y))
    return base.convert('RGB')

rng = np.random.default_rng(3)
EMBERS = [(rng.uniform(0, 1), rng.uniform(0, 1), rng.uniform(0.04, 0.12), rng.uniform(1.5, 4.5), rng.uniform(0, 6.28)) for _ in range(90)]
def embers(img, t, strength=1.0):
    d = ImageDraw.Draw(img, 'RGBA')
    for x0, y0, sp, r, ph in EMBERS:
        y = (y0 - t * sp) % 1.0; x = x0 + 0.02 * math.sin(t * 1.5 + ph)
        a = int(200 * strength * (0.5 + 0.5 * math.sin(t * 3 + ph)) * min(1, y * 3))
        rr = r * (W / 1920)
        d.ellipse([x * W - rr, y * H - rr, x * W + rr, y * H + rr], fill=(255, 140 + int(60 * math.sin(ph)), 40, a))
    return img

# ---------- timeline
def build():
    T = []  # (start, dur, fn(local_t)->Image, caption key or None)
    def seg_clip(name, ts, dur, b0, b1):
        c = clip(name)
        T.append((dur, lambda u, c=c, ts=ts, dur=dur, b0=b0, b1=b1: render_box(c.at(ts + u), lerp_box(b0, b1, ease(u / dur)))))
    def seg_still(name, dur, f0, f1):
        im = still(name)
        T.append((dur, lambda u, im=im, dur=dur, f0=f0, f1=f1: render_box(im, lerp_box(frac(im, f0), frac(im, f1), ease(u / dur)))))
    WIN = 2.4
    if variant != 'steam':
        # CrazyGames preview: static cover first, then gameplay only - no text, no logo card, no sound
        cov = Image.open(os.path.join(KEY, 'capsules', 'crazygames', 'landscape_1920x1080_A.jpg' if W > H else 'portrait_800x1200_A.png')).convert('RGB').resize((W, H), Image.LANCZOS)
        T.append((1.2, lambda u, cov=cov: cov))
        for b, ts in CUTS['crazy']:
            seg_clip(f'{b}_{lang}', ts, WIN, ZOOM, cbox(1800))
        return T
    # hook
    for b, ts, d in CUTS['hook']:
        seg_clip(f'{b}_{lang}', ts, d, TIGHT0, TIGHT1)
    # logo card
    kd = ImageEnhance.Brightness(KEYART.resize((W, int(KEYART.height * W / KEYART.width)) if W / H > KEYART.width / KEYART.height else (int(KEYART.width * H / KEYART.height), H), Image.LANCZOS)).enhance(0.22)
    def logo_card(u, kd=kd):
        bg = Image.new('RGB', (W, H), (6, 3, 3)); bg.paste(kd, ((W - kd.width) // 2, (H - kd.height) // 2))
        bg = embers(bg, u + 10, 0.8)
        k = ease(u / 0.35); s = 1.18 - 0.18 * ease(u / 0.5)
        return paste_logo(bg, W * 0.62 * s, W / 2, H * 0.47, alpha=k)
    T.append((2.4, logo_card))
    # party
    b, ts, d = CUTS['party']
    seg_clip(f'{b}_{lang}', ts, d, FULL, cbox(1780))
    # advancement
    if variant == 'steam':
        seg_still('adv_room', 3.0, (0, 0, 1, 1), (0.05, 0.13, 0.62, 0.69))
        seg_still('tree', 3.0, (0.02, 0.05, 0.98, 0.95), (0.36, 0.14, 0.88, 0.66))
    # montage
    for b, ts in CUTS['montage']:
        seg_clip(f'{b}_{lang}', ts, WIN, ZOOM, cbox(1820))
    if variant == 'steam':
        # loot
        seg_still('report', 2.4, (0.12, 0.04, 0.92, 0.84), (0.42, 0.06, 0.92, 0.56))
        seg_still('character', 3.0, (0.1, 0.06, 0.98, 0.94), (0.2, 0.14, 0.75, 0.69))
        # UI clips are recorded already zoomed (CSS stage scale) at 1920x1080
        seg_clip(f'synth_{lang}', 0.5, 5.4, FULL, (56, 32, 1863, 1048))
        # caravan
        seg_clip(f'caravan_{lang}', 3.0, 4.8, FULL, (60, 60, 1860, 1072))
        # arena
        seg_clip(f'arena_{lang}', 3.0, 6.0, FULL, (171, 46, 1725, 920))
    # climax
    for b, ts in CUTS['climax']:
        seg_clip(f'{b}_{lang}', ts, 2.4, ZOOM, TIGHT1)
    # end card
    ka = KEYART.resize((int(W * 1.08), int(W * 1.08 * KEYART.height / KEYART.width)) if W / H > KEYART.width / KEYART.height else (int(H * 1.08 * KEYART.width / KEYART.height), int(H * 1.08)), Image.LANCZOS)
    def end_card(u, ka=ka):
        s = 1.0 + 0.04 * ease(u / 6.0)
        img = ka.resize((int(ka.width * s / 1.08), int(ka.height * s / 1.08)), Image.BICUBIC)
        bg = Image.new('RGB', (W, H), (0, 0, 0)); bg.paste(img, ((W - img.width) // 2, (H - img.height) // 2))
        bg = ImageEnhance.Brightness(bg).enhance(0.5 + 0.1 * ease(u / 1.0))
        bg = embers(bg, u, 0.7)
        bg = paste_logo(bg, W * (0.56 if W > H else 0.86), W / 2, H * (0.40 if W > H else 0.30), alpha=ease((u - 0.15) / 0.5))
        if variant == 'steam':
            bg = caption(bg, 'wish', ease((u - 1.2) / 0.6), y_frac=0.70, size=46)
        return bg
    T.append((6.0 if variant == 'steam' else 2.5, end_card))
    return T

CAPS_STEAM = [  # (start, end, key)
    (8.6, 13.0, 'party'), (13.4, 19.0, 'adv'), (19.3, 22.6, 'skills'), (36.1, 46.6, 'loot'),
    (46.9, 51.4, 'caravan'), (51.7, 57.4, 'arena'), (57.7, 62.2, 'lords')]
FLASH = [6.0, 8.4, 19.2, 36.0, 57.6, 62.4]

def main():
    T = build()
    total = sum(d for d, _ in T)
    out = sys.argv[3] if len(sys.argv) > 3 else os.path.join(HERE, f'trailer_{variant}_{lang}.mp4')
    music = os.path.join(HERE, 'music.wav')
    cmd = [FFMPEG, '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-']
    if variant == 'steam': cmd += ['-i', music]
    cmd += ['-c:v', 'libx264', '-preset', 'slow', '-crf', '16', '-pix_fmt', 'yuv420p', '-r', str(FPS)]
    cmd += (['-c:a', 'aac', '-b:a', '256k', '-shortest'] if variant == 'steam' else ['-an'])
    cmd += ['-movflags', '+faststart', out]
    p = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    n = int(round(total * FPS))
    starts = []; acc = 0
    for d, _ in T: starts.append(acc); acc += d
    for f in range(n):
        t = f / FPS
        i = max(0, bisect.bisect_right(starts, t + 1e-9) - 1)
        u = t - starts[i]
        img = T[i][1](u)
        if img.size != (W, H): img = img.resize((W, H))
        if variant == 'steam':
            for a, b, key in CAPS_STEAM:
                if a <= t <= b:
                    al = min(ease((t - a) / 0.35), ease((b - t) / 0.35))
                    img = caption(img, key, al)
        for ft in FLASH if variant == 'steam' else []:
            if 0 <= t - ft < 0.2:
                k = 1 - (t - ft) / 0.2
                img = Image.blend(img, Image.new('RGB', (W, H), (255, 236, 220)), 0.55 * k * k)
        # fade in/out
        if t < 0.15: img = Image.blend(Image.new('RGB', (W, H)), img, t / 0.15)
        if total - t < 0.8: img = Image.blend(Image.new('RGB', (W, H)), img, max(0, (total - t) / 0.8))
        p.stdin.write(img.tobytes())
        if f % 150 == 0: print(f'{t:5.1f}s / {total:.1f}s', flush=True)
    p.stdin.close(); p.wait()
    print('done', out, round(total, 2), 's')

if __name__ == '__main__':
    main()
