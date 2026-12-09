#!/usr/bin/env python3
"""
Makes poe2filters.com's own alert sounds (cloud/src/filter/sound-library.ts) from scratch:
every sound is synthesized here from sine waves, noise and simple filters. No samples, no
recordings, nothing from anyone else, so they're ours to share (MIT, like the rest of the repo).

    python3 design/sounds/make-sounds.py          # writes cloud/public/sounds/*.mp3 and the zips

Needs numpy and ffmpeg. The output is deterministic (fixed random seeds).
"""
import io, os, subprocess, sys, zipfile, wave
import numpy as np

SR = 44100
ROOT = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.normpath(os.path.join(ROOT, "..", "..", "cloud", "public", "sounds"))

SLOTS = ["jackpot", "great", "good", "currency", "unique", "map", "fragment", "gem", "unknown"]
VARIATIONS = {"resonance": {"jackpot": 3, "great": 3, "unique": 2, "currency": 2}}

def t_(dur): return np.arange(int(SR * dur)) / SR
def env(n, a=0.005, d=1.0):
    t = np.arange(n) / SR
    e = np.minimum(1.0, t / max(a, 1e-4)) * np.exp(-t / max(d, 1e-4))
    return e
def note(semi, base): return base * 2 ** (semi / 12)

def mix_into(buf, sig, at):
    i = int(at * SR)
    j = min(len(buf), i + len(sig))
    buf[i:j] += sig[: j - i]

def reverb(x, wet=0.25, size=1.0):
    # A few feedback combs and an all-pass: a small, soft room.
    out = np.copy(x)
    for d, g in [(0.0297, 0.77), (0.0371, 0.74), (0.0411, 0.72), (0.0437, 0.70)]:
        n = int(d * SR * size)
        y = np.zeros(len(x) + n * 30)
        y[: len(x)] += x
        for k in range(n, len(y)):
            y[k] += g * y[k - n]
        out = out + wet * 0.25 * y[: len(x)]
    return out

def lowpass(x, cut):
    a = np.exp(-2 * np.pi * cut / SR)
    y = np.zeros_like(x); s = 0.0
    for i, v in enumerate(x):
        s = (1 - a) * v + a * s; y[i] = s
    return y

# ---- instruments: f(freq, dur, rng) -> samples -------------------------------------------------
def anvil(f, dur, rng):
    t = t_(dur); n = len(t)
    s = sum(a * np.sin(2 * np.pi * f * r * t) * env(n, 0.001, dur * k) for r, a, k in [(1, 1, .45), (2.76, .5, .25), (5.4, .3, .12), (8.93, .18, .06)])
    click = rng.standard_normal(n) * env(n, 0.0005, 0.004) * 0.6
    return s + click
def glass(f, dur, rng):
    t = t_(dur); n = len(t)
    s = sum(a * np.sin(2 * np.pi * f * r * t + p) * env(n, 0.002, dur * k) for r, a, k, p in [(1, 1, .5, 0), (1.003, .6, .5, 1), (2, .35, .3, 0), (3.01, .2, .18, 0), (4.2, .12, .1, 0)])
    return s
def sparkle(f, dur, rng):
    t = t_(dur); n = len(t)
    glide = f * (1 + 0.06 * (1 - np.exp(-t / 0.05)))
    ph = 2 * np.pi * np.cumsum(glide) / SR
    s = np.sin(ph) * env(n, 0.004, dur * .4) + .4 * np.sin(2 * ph) * env(n, 0.004, dur * .2)
    for _ in range(6):
        at = rng.uniform(0, dur * .5); ff = f * rng.choice([2, 3, 4, 5, 6])
        k = int(at * SR); m = n - k
        s[k:] += .12 * np.sin(2 * np.pi * ff * np.arange(m) / SR) * env(m, 0.001, 0.08)
    return s
def brass(f, dur, rng):
    t = t_(dur); n = len(t)
    vib = 1 + 0.004 * np.sin(2 * np.pi * 5.5 * t) * np.minimum(1, t / 0.15)
    ph = 2 * np.pi * np.cumsum(f * vib) / SR
    s = sum(np.sin(k * ph) / k ** 1.1 for k in range(1, 9))
    e = np.minimum(1, t / 0.03) * np.where(t < dur * .7, 1.0, np.exp(-(t - dur * .7) / (dur * .12)))
    return lowpass(s * e, 2600)
def drop(f, dur, rng):
    t = t_(dur); n = len(t)
    pitch = f * (1 + 0.9 * np.exp(-t / 0.025))
    ph = 2 * np.pi * np.cumsum(pitch) / SR
    pad = np.sin(2 * np.pi * f / 2 * t) * np.sin(np.pi * np.minimum(1, t / dur)) * .35
    return np.sin(ph) * env(n, 0.002, dur * .3) + pad
def bowl(f, dur, rng):
    t = t_(dur); n = len(t)
    s = 0
    for r, a, k in [(1, 1, .9), (2.71, .45, .55), (5.15, .2, .3)]:
        s = s + a * (np.sin(2 * np.pi * f * r * t) + np.sin(2 * np.pi * (f * r + 1.6) * t)) * .5 * env(n, 0.01, dur * k)
    return s
def fmbell(f, dur, rng):
    t = t_(dur); n = len(t)
    mod = np.sin(2 * np.pi * f * 3.5 * t) * 4.0 * env(n, 0.001, dur * .2)
    return np.sin(2 * np.pi * f * t + mod) * env(n, 0.002, dur * .45)
def chip(f, dur, rng):
    t = t_(dur); n = len(t)
    sq = np.sign(np.sin(2 * np.pi * f * t)) * .5 + .25 * np.sign(np.sin(2 * np.pi * f * 2 * t))
    e = np.where(t < dur * .8, 1.0, 0.0) * (0.6 + 0.4 * np.exp(-t / (dur * .5)))
    return lowpass(sq * e, 6000)
def drum(f, dur, rng):
    t = t_(dur); n = len(t)
    pitch = f * (1 + 2.5 * np.exp(-t / 0.03))
    body = np.sin(2 * np.pi * np.cumsum(pitch) / SR) * env(n, 0.001, dur * .35)
    noise = lowpass(rng.standard_normal(n), 1800) * env(n, 0.0005, 0.03) * .8
    return body + noise
def gong(f, dur, rng):
    t = t_(dur); n = len(t)
    s = sum(a * np.sin(2 * np.pi * f * r * t + rng.uniform(0, 6)) * env(n, 0.02, dur * k) for r, a, k in [(1, 1, .7), (1.41, .6, .6), (2.32, .5, .4), (2.94, .4, .35), (3.88, .3, .25), (5.2, .2, .2)])
    return s
def marimba(f, dur, rng):
    t = t_(dur); n = len(t)
    return np.sin(2 * np.pi * f * t) * env(n, 0.002, dur * .22) + .25 * np.sin(2 * np.pi * f * 3.93 * t) * env(n, 0.001, dur * .05)

# ---- motifs: (semitone, start, length) per slot; the pack's base pitch and instrument play them ----
MOTIF = {
    "jackpot":  [(0, 0, 1.6), (4, .09, 1.5), (7, .18, 1.4), (12, .27, 1.6), (16, .36, 1.5)],
    "great":    [(7, 0, .9), (12, .12, 1.0)],
    "good":     [(12, 0, .7)],
    "currency": [(19, 0, .35), (24, .08, .6)],
    "unique":   [(0, 0, 1.1), (3, .14, 1.0), (7, .28, 1.2)],
    "map":      [(0, 0, .8), (7, .16, .9)],
    "fragment": [(10, 0, .6), (7, .12, .6), (12, .24, .8)],
    "gem":      [(16, 0, .3), (19, .06, .3), (24, .12, .3), (28, .18, .6)],
    "unknown":  [(12, 0, .2), (13, .1, .2), (12, .2, .2), (13, .3, .2), (12, .4, .5)],
}

PACKS = {
    # id: (instrument, base Hz, reverb wet, peak dB, time stretch)
    "forge":     (anvil,   392.0, .30, -1, 1.0),
    "glacier":   (glass,   784.0, .35, -2, 1.0),
    "starfall":  (sparkle, 659.3, .45, -2, 1.1),
    "herald":    (brass,   261.6, .25, -2, 1.2),
    "tide":      (drop,    440.0, .40, -2, 1.2),
    "resonance": (bowl,    196.0, .45, -2, 1.8),
    "crystal":   (fmbell,  523.3, .50, -2, 1.1),
    "coin":      (chip,    523.3, .10, -4, .7),
    "drums":     (drum,    110.0, .20, -1, 1.0),
    "hush":      (marimba, 349.2, .25, -9, .9),
}

def render(pack, slot, var):
    inst, base, wet, peak, stretch = PACKS[pack]
    rng = np.random.default_rng(hash((pack, slot, var)) & 0xFFFF)
    motif = MOTIF[slot]
    if var:  # variations: another key, and the top notes in another order
        base = base * 2 ** ([0, 2, 5][var] / 12)
        if len(motif) > 2: motif = motif[:-2] + [(motif[-1][0], motif[-2][1], motif[-2][2]), (motif[-2][0], motif[-1][1], motif[-1][2])]
    if pack == "drums":
        motif = [(m[0] // 2, m[1], m[2]) for m in motif]
    total = max(st + ln for _, st, ln in motif) * stretch + 0.6
    buf = np.zeros(int(SR * total))
    for semi, st, ln in motif:
        mix_into(buf, inst(note(semi, base), ln * stretch, rng), st * stretch)
    if pack == "drums" and slot == "jackpot":
        mix_into(buf, gong(110.0, 2.4, rng) * .8, 0.4)
    buf = reverb(buf, wet)
    # Fade the tail, trim silence, set the peak.
    buf *= np.minimum(1, (len(buf) - np.arange(len(buf))) / (0.08 * SR))
    buf /= max(1e-9, np.max(np.abs(buf)))
    return buf * 10 ** (peak / 20)

def to_mp3(x, path):
    pcm = (np.clip(x, -1, 1) * 32767).astype(np.int16)
    b = io.BytesIO()
    with wave.open(b, "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "wav", "-i", "-", "-codec:a", "libmp3lame", "-b:a", "96k", "-ac", "1",
                    "-map_metadata", "-1", "-fflags", "+bitexact", "-flags:a", "+bitexact", path], input=b.getvalue(), check=True)

def main():
    os.makedirs(OUT, exist_ok=True)
    only = sys.argv[1:]
    for pack in PACKS:
        if only and pack not in only: continue
        files = []
        for slot in SLOTS:
            for v in range(VARIATIONS.get(pack, {}).get(slot, 1)):
                name = f"p2f-{pack}-{slot}{'' if v == 0 else f'-{v + 1}'}.mp3"
                to_mp3(render(pack, slot, v), os.path.join(OUT, name))
                files.append(name)
        # One zip per pack, for players to put next to their filter.
        zpath = os.path.join(OUT, f"p2f-{pack}-sounds.zip")
        with zipfile.ZipFile(zpath, "w", zipfile.ZIP_DEFLATED) as z:
            for f in files:
                zi = zipfile.ZipInfo(f, date_time=(2026, 12, 9, 0, 0, 0))
                z.writestr(zi, open(os.path.join(OUT, f), "rb").read())
            z.writestr(zipfile.ZipInfo("README.txt", date_time=(2026, 12, 9, 0, 0, 0)),
                "poe2filters.com sound pack. Put these .mp3 files in the same folder as your filter\r\n"
                "(Documents/My Games/Path of Exile 2). Filters from poe2filters.com play them automatically;\r\n"
                "without them, the game's own alerts play. Made from scratch by poe2filters.com, MIT license.\r\n")
        print(pack, len(files), "files")

if __name__ == "__main__":
    main()
