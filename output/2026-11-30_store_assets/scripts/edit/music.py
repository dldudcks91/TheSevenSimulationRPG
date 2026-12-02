# -*- coding: utf-8 -*-
"""Synthesize a dark trailer track (100 BPM, D minor) aligned to the edit timeline."""
import numpy as np, sys, os, wave
def _nfft(n):
    return 1 << int(np.ceil(np.log2(max(2, n))))

def fftconvolve(a, b):
    n = len(a) + len(b) - 1; m = _nfft(n)
    return np.fft.irfft(np.fft.rfft(a, m) * np.fft.rfft(b, m), m)[:n]

def lfilter(bc, ac, x):  # only used for one-pole lowpass: y = (1-a) x + a y[-1]
    a = -ac[1]; m = _nfft(len(x) + int(SR * 0.05))
    f = np.fft.rfftfreq(m, 1.0 / SR)
    w = 2 * np.pi * f / SR
    H = bc[0] / (1 - a * np.exp(-1j * w))
    return np.fft.irfft(np.fft.rfft(x, m) * H, m)[:len(x)]

SR = 48000
BEAT = 0.6
HERE = os.path.dirname(os.path.abspath(__file__))
DUR = float(sys.argv[1]) if len(sys.argv) > 1 else 68.4
OUT = sys.argv[2] if len(sys.argv) > 2 else os.path.join(HERE, 'music.wav')
# section marks (seconds) - must match edit timeline
LOGO = 6.0; GROOVE = 8.4; MONTAGE = 19.2; LOOT = 36.0; EXPLORE = 46.8; ARENA = 51.6; CLIMAX = 57.6; END = 62.4
if '--steam70' in sys.argv:
    # 96 BPM gives four bars per 10-second chapter. The first heavy accent lands on Bash.
    BEAT = 0.625
    LOGO, GROOVE, MONTAGE, LOOT, EXPLORE, ARENA, CLIMAX, END = 3, 5, 20, 30, 40, 50, 60, 67

rng = np.random.default_rng(7)
N = int(DUR * SR) + SR * 3
L = np.zeros(N); R = np.zeros(N)

def add(sig, t, gain=1.0, pan=0.0):
    i = int(t * SR)
    if i >= N: return
    s = sig[: N - i] * gain
    L[i:i + len(s)] += s * np.sqrt(0.5 * (1 - pan)); R[i:i + len(s)] += s * np.sqrt(0.5 * (1 + pan))

def env_exp(n, tau):
    return np.exp(-np.arange(n) / (tau * SR))

def lowpass(x, fc):
    a = np.exp(-2 * np.pi * fc / SR)
    return lfilter([1 - a], [1, -a], x)

def highpass(x, fc):
    return x - lowpass(x, fc)

def taiko(gain=1.0, f0=110, f1=42, dur=0.9):
    n = int(dur * SR); t = np.arange(n) / SR
    f = f1 + (f0 - f1) * np.exp(-t / 0.03)
    ph = 2 * np.pi * np.cumsum(f) / SR
    body = np.sin(ph) * env_exp(n, 0.28)
    click = lowpass(rng.standard_normal(n), 1800) * env_exp(n, 0.012) * 0.8
    return np.tanh((body + click) * 1.6) * gain

def snare(dur=0.35):
    n = int(dur * SR)
    nz = highpass(lowpass(rng.standard_normal(n), 6000), 700) * env_exp(n, 0.07)
    tone = np.sin(2 * np.pi * 190 * np.arange(n) / SR) * env_exp(n, 0.04)
    return (nz * 0.9 + tone * 0.4)

def saw(f, n, det=0.0):
    t = np.arange(n) / SR
    ph = (f * (1 + det)) * t
    return 2 * (ph - np.floor(ph + 0.5))

def pluck_bass(f, dur=0.55):
    n = int(dur * SR)
    x = saw(f, n) * 0.6 + saw(f, n, 0.004) * 0.4
    e = env_exp(n, 0.18)
    y = lowpass(x * e, 380) * 2.2
    return np.tanh(y)

def pad(freqs, dur, attack=0.6, fc=900):
    n = int(dur * SR)
    x = np.zeros(n)
    for f in freqs:
        for d in (-0.006, 0, 0.007):
            x += saw(f, n, d)
    x /= (len(freqs) * 3)
    e = np.minimum(1, np.arange(n) / (attack * SR)) * np.minimum(1, (n - np.arange(n)) / (0.4 * SR))
    return lowpass(lowpass(x * e, fc), fc) * 1.6

def boom(dur=4.0):
    n = int(dur * SR); t = np.arange(n) / SR
    f = 30 + 60 * np.exp(-t / 0.08)
    b = np.sin(2 * np.pi * np.cumsum(f) / SR) * env_exp(n, 1.1)
    nz = lowpass(rng.standard_normal(n), 900) * env_exp(n, 0.35) * 0.6
    return np.tanh((b + nz) * 1.5)

def riser(dur):
    n = int(dur * SR); t = np.arange(n) / SR
    nz = rng.standard_normal(n)
    y = np.zeros(n)
    # sweep via chunked lowpass
    ch = SR // 20
    for k in range(0, n, ch):
        fc = 300 + 7000 * (k / n) ** 2
        y[k:k + ch] = lowpass(nz[k:k + ch], fc)
    return y * (t / dur) ** 2 * 0.7

def reverse_swell(dur):
    s = riser(dur)
    tone = pad([73.42, 110.0, 146.83], dur, attack=dur * 0.9, fc=1500)
    return s * 0.6 + tone * (np.arange(len(tone)) / len(tone)) ** 2

def bell(f, dur=2.5):
    n = int(dur * SR); t = np.arange(n) / SR
    x = sum(a * np.sin(2 * np.pi * f * m * t) * np.exp(-t / (dur * d)) for m, a, d in [(1, 1, .5), (2.76, .5, .25), (5.4, .25, .12), (8.9, .12, .07)])
    return x * 0.5

D2, F2, G2, A2, Bb1, C2 = 73.42, 87.31, 98.0, 110.0, 58.27, 65.41
CHORDS = [  # (bass root, pad freqs) per bar (4 beats = 2.4s)
    (D2, [146.83, 174.61, 220.0]), (Bb1 * 2, [116.54 * 2 / 2 * 2, 146.83, 174.61]), (C2 * 2, [130.81, 164.81, 196.0]), (A2, [138.59, 164.81, 220.0]),
]
BAR = BEAT * 4

def bar_chord(t):
    return CHORDS[int(t // BAR) % 4]

def section_intensity(t):
    if t < LOGO: return 0.8
    if t < GROOVE: return 0.0
    if t < MONTAGE: return 0.6
    if t < LOOT: return 1.0
    if t < EXPLORE: return 0.55
    if t < ARENA: return 0.65
    if t < END: return 1.0
    return 0.0

# --- drums & bass on the grid
t = 0.0
step = BEAT / 2
k = 0
while t < END - 1e-6:
    I = section_intensity(t)
    if I > 0:
        beat_pos = k % 8  # 8 eighths per bar
        if beat_pos in (0, 3, 6) or (I >= 1.0 and beat_pos == 7):
            add(taiko(0.9 if beat_pos == 0 else 0.6), t, 0.55 * (0.6 + 0.4 * I), pan=-0.1 if beat_pos % 2 else 0.1)
        if I >= 0.6 and beat_pos in (2, 6):
            add(snare(), t, 0.22 * I, pan=0.2)
        if I >= 1.0 and beat_pos in (5,):
            add(snare(0.2), t, 0.12, pan=-0.3)
        root = bar_chord(t)[0]
        if t >= GROOVE or t < LOGO:
            add(pluck_bass(root if beat_pos not in (3, 7) else root * 2 ** (7 / 12)), t, 0.32 * (0.5 + 0.5 * I))
        if I >= 1.0:  # ostinato
            f = [293.66, 440.0, 349.23, 440.0][k % 4] * (1 if int(t // BAR) % 2 == 0 else 1.0)
            n = int(step * SR)
            o = lowpass(saw(f, n) * env_exp(n, 0.09), 2200) * 0.5
            add(o, t, 0.13, pan=0.35 if k % 2 else -0.35)
    t += step; k += 1

# --- pads per bar
t = 0.0
while t < END:
    I = section_intensity(t)
    if I > 0:
        root, fr = bar_chord(t)
        add(pad(fr, BAR + 0.3, attack=0.4, fc=700 + 900 * I), t, 0.42)
    t += BAR

# --- logo hit
add(reverse_swell(1.2), LOGO - 1.2, 0.6)
add(boom(4.5), LOGO, 1.0)
add(pad([73.42, 146.83, 174.61, 220.0], GROOVE - LOGO + 0.8, attack=0.05, fc=1200), LOGO, 0.5)
add(bell(587.33, 3.0), LOGO + 0.05, 0.10, pan=0.3)
# section accents
for s in (GROOVE, MONTAGE, LOOT, EXPLORE, ARENA, CLIMAX):
    add(taiko(1.0, 140, 38, 1.4), s, 0.7)
    add(riser(1.2), s - 1.2, 0.25)
# loot bells
for i, s in enumerate([LOOT + 0.3, LOOT + 2.7, LOOT + 5.1, LOOT + 7.5]):
    add(bell([880.0, 1174.66, 987.77, 1318.5][i], 2.2), s, 0.12, pan=(-0.4 if i % 2 else 0.4))
# end
add(riser(2.4), END - 2.4, 0.5)
add(boom(5.5), END, 1.1)
add(pad([73.42, 110.0, 146.83, 174.61, 220.0], DUR - END + 1.5, attack=0.05, fc=1400), END, 0.55)
add(bell(293.66, 4.0), END, 0.15)

# --- reverb
ir_n = int(1.8 * SR)
ir = rng.standard_normal(ir_n) * np.exp(-np.arange(ir_n) / (0.45 * SR))
ir = lowpass(ir, 5000); ir /= np.sqrt((ir ** 2).sum())
wetL = fftconvolve(L, ir)[:N]; wetR = fftconvolve(R, ir[::-1].copy() * 0.98)[:N]
L2 = L + wetL * 0.35; R2 = R + wetR * 0.35
out = np.stack([L2, R2], 1)[: int(DUR * SR)]
# fade out last 2s
fo = int(2.0 * SR); out[-fo:] *= np.linspace(1, 0, fo)[:, None]
out = np.tanh(out / (np.abs(out).max() + 1e-9) * 1.4) * 0.89
pcm = (out * 32767).astype(np.int16)
with wave.open(OUT, 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
print('wrote', OUT, round(len(pcm) / SR, 2), 's')
