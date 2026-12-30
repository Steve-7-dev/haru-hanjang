#!/usr/bin/env python3
"""Synthesize the original lookback loops. No third-party audio is imported.

Tracks (all original synthesis):
  lookback-bgm.m4a              Soft Day (default)
  lookback-bgm-calm-piano.m4a   Calm Piano
  lookback-bgm-bright-acoustic.m4a  Bright Acoustic
  lookback-bgm-chill-lofi.m4a   Chill Lofi
  lookback-bgm-music-box.m4a    Music Box

License of the result: CC0 1.0 (see assets/audio/LICENSE-lookback-bgm.txt).
"""

from __future__ import annotations

import math
import struct
import subprocess
import sys
import wave
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
OUT_DIR = ROOT / "assets" / "audio"

RATE = 22050
DEFAULT_SECONDS = 12
LOOP_SECONDS = 16
RNG = np.random.default_rng(20261230)


def midi_hz(note: float) -> float:
    return 440.0 * (2.0 ** ((note - 69.0) / 12.0))


def write_wav(path: Path, samples: np.ndarray) -> None:
    clipped = np.clip(samples, -1.0, 1.0)
    frames = b"".join(struct.pack("<h", int(v * 32767)) for v in clipped)
    with wave.open(str(path), "w") as handle:
        handle.setnchannels(1)
        handle.setsampwidth(2)
        handle.setframerate(RATE)
        handle.writeframes(frames)


def encode_m4a(wav: Path, m4a: Path) -> None:
    subprocess.run(
        [
            "ffmpeg",
            "-y",
            "-i",
            str(wav),
            "-c:a",
            "aac",
            "-b:a",
            "64k",
            "-movflags",
            "+faststart",
            str(m4a),
        ],
        check=True,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    wav.unlink(missing_ok=True)


def rms_normalize(samples: np.ndarray, target: float = 0.078, peak_cap: float = 0.62) -> np.ndarray:
    """Match Soft Day loudness so track switches stay comfortable at 0.18 volume."""
    rms = float(np.sqrt(np.mean(samples * samples))) or 1.0
    out = samples * (target / rms)
    peak = float(np.max(np.abs(out))) or 1.0
    if peak > peak_cap:
        out *= peak_cap / peak
    return out


def rotate_to_quiet(samples: np.ndarray, window_ms: float = 48.0) -> np.ndarray:
    """Move the loop join to a quiet moment so attacks do not click on wrap."""
    window = max(8, int(RATE * window_ms / 1000.0))
    n = len(samples)
    wrapped = np.concatenate([samples, samples[:window]])
    energy = np.convolve(wrapped * wrapped, np.ones(window) / window, mode="valid")
    # energy[i] is the window that starts at samples[i], wrapping at the end.
    shift = int(np.argmin(energy[:n]))
    return np.roll(samples, -shift)


def seamless(samples: np.ndarray) -> np.ndarray:
    """Circular mix already wraps decays; park the join in a quiet pocket."""
    return rms_normalize(rotate_to_quiet(samples))


def wrap_add(buf: np.ndarray, start: int, voice: np.ndarray) -> None:
    n = len(buf)
    if n == 0 or len(voice) == 0:
        return
    idx = start % n
    remaining = len(voice)
    offset = 0
    while remaining > 0:
        take = min(remaining, n - idx)
        buf[idx : idx + take] += voice[offset : offset + take]
        remaining -= take
        offset += take
        idx = 0


def env_adsr(n: int, attack: float, decay: float, sustain: float, release: float) -> np.ndarray:
    a = max(1, int(attack * RATE))
    d = max(1, int(decay * RATE))
    r = max(1, int(release * RATE))
    s = max(0, n - a - d - r)
    parts = [
        np.linspace(0.0, 1.0, a, endpoint=False),
        np.linspace(1.0, sustain, d, endpoint=False),
        np.full(s, sustain),
        np.linspace(sustain, 0.0, r, endpoint=True),
    ]
    env = np.concatenate(parts)
    if len(env) < n:
        env = np.pad(env, (0, n - len(env)))
    return env[:n]


def sine(freq: float, n: int, phase: float = 0.0) -> np.ndarray:
    t = np.arange(n) / RATE
    return np.sin(2 * math.pi * freq * t + phase)


def piano_voice(freq: float, seconds: float, velocity: float = 0.55) -> np.ndarray:
    n = int(seconds * RATE)
    t = np.arange(n) / RATE
    sig = np.zeros(n)
    inharm = 0.00035
    partials = (1.0, 0.52, 0.28, 0.14, 0.08, 0.05, 0.03, 0.02)
    for k, amp in enumerate(partials, start=1):
        fk = freq * k * math.sqrt(1.0 + inharm * k * k)
        decay = np.exp(-t * (1.55 + 0.85 * k + freq / 1800.0))
        sig += amp * decay * np.sin(2 * math.pi * fk * t)
    hammer_n = min(n, int(0.012 * RATE))
    hammer = RNG.normal(0.0, 1.0, hammer_n) * np.exp(-np.arange(hammer_n) / (0.0028 * RATE))
    sig[:hammer_n] += 0.08 * hammer
    attack = 1.0 - np.exp(-t * 520.0)
    return sig * attack * velocity


def guitar_pluck(freq: float, seconds: float, velocity: float = 0.5, decay: float = 0.996) -> np.ndarray:
    n = int(seconds * RATE)
    period = max(2, int(round(RATE / freq)))
    buf = RNG.uniform(-1.0, 1.0, period)
    buf = 0.5 * (buf + np.roll(buf, 1))
    out = np.empty(n)
    idx = 0
    for i in range(n):
        out[i] = buf[idx]
        nxt = (idx + 1) % period
        buf[idx] = decay * 0.5 * (buf[idx] + buf[nxt])
        idx = nxt
    t = np.arange(n) / RATE
    body = 0.18 * np.sin(2 * math.pi * freq * t) * np.exp(-t * 3.4)
    return (out * 0.82 + body) * velocity


def music_box_voice(freq: float, seconds: float, velocity: float = 0.42) -> np.ndarray:
    n = int(seconds * RATE)
    t = np.arange(n) / RATE
    # Slightly stretched partials and a fast, glassy decay.
    sig = (
        1.00 * np.sin(2 * math.pi * freq * t)
        + 0.28 * np.sin(2 * math.pi * freq * 2.01 * t)
        + 0.12 * np.sin(2 * math.pi * freq * 3.02 * t)
        + 0.05 * np.sin(2 * math.pi * freq * 4.07 * t)
    )
    decay = np.exp(-t * (3.4 + freq / 2400.0))
    attack = 1.0 - np.exp(-t * 900.0)
    return sig * decay * attack * velocity


def pad_tone(freq: float, n: int, amp: float) -> np.ndarray:
    t = np.arange(n) / RATE
    lfo = 0.88 + 0.12 * np.sin(2 * math.pi * (1.0 / LOOP_SECONDS) * t)
    tone = (
        np.sin(2 * math.pi * freq * t)
        + 0.35 * np.sin(2 * math.pi * freq * 2 * t)
        + 0.12 * np.sin(2 * math.pi * freq * 3 * t)
    )
    return tone * lfo * amp


def soft_kick(seconds: float = 0.28) -> np.ndarray:
    n = int(seconds * RATE)
    t = np.arange(n) / RATE
    freq = 92.0 * np.exp(-t * 14.0) + 38.0
    phase = 2 * math.pi * np.cumsum(freq) / RATE
    click = np.exp(-t * 80.0) * 0.08
    return (np.sin(phase) * np.exp(-t * 9.5) + click) * 0.34


def soft_hat(seconds: float = 0.08) -> np.ndarray:
    n = int(seconds * RATE)
    noise = RNG.normal(0.0, 1.0, n)
    # Cheap high-pass: difference + decay.
    hp = np.diff(noise, prepend=noise[0])
    t = np.arange(n) / RATE
    return hp * np.exp(-t * 48.0) * 0.045


def vinyl_bed(n: int) -> np.ndarray:
    noise = RNG.normal(0.0, 1.0, n)
    crackle = np.zeros(n)
    hits = RNG.choice(n, size=max(8, n // 1800), replace=False)
    crackle[hits] = RNG.uniform(0.15, 0.45, size=len(hits)) * RNG.choice([-1.0, 1.0], size=len(hits))
    rumble = np.convolve(noise, np.ones(24) / 24.0, mode="same")
    return rumble * 0.012 + crackle * 0.03


def lowpass(samples: np.ndarray, cutoff: float) -> np.ndarray:
    # One-pole low-pass, comfortable for lofi without extra deps.
    rc = 1.0 / (2 * math.pi * cutoff)
    dt = 1.0 / RATE
    alpha = dt / (rc + dt)
    out = np.empty_like(samples)
    acc = 0.0
    for i, value in enumerate(samples):
        acc += alpha * (value - acc)
        out[i] = acc
    return out


def default_soft_day() -> np.ndarray:
    """Original Soft Day pad: integer-cycle sines, 12s seamless loop."""
    total = RATE * DEFAULT_SECONDS
    t = np.arange(total) / RATE
    lfo = 0.82 + 0.18 * np.sin(2 * math.pi * 0.5 * t)
    tone = (
        0.46 * np.sin(2 * math.pi * 220 * t)
        + 0.28 * np.sin(2 * math.pi * 330 * t)
        + 0.16 * np.sin(2 * math.pi * 440 * t)
        + 0.08 * np.sin(2 * math.pi * 550 * t)
    )
    warmth = 0.06 * np.sin(2 * math.pi * 110 * t)
    return (tone + warmth) * lfo * 0.22


def calm_piano() -> np.ndarray:
    n = RATE * LOOP_SECONDS
    buf = pad_tone(midi_hz(53), n, 0.045) + pad_tone(midi_hz(57), n, 0.03)  # F3 / A3 bed
    beat = LOOP_SECONDS / 8.0  # 8 half-notes over 16s → slow 60bpm feel with space
    # Left-hand roots, right-hand broken chords in F major.
    left = [41, 48, 41, 46, 41, 48, 43, 41]  # F2 C3 F2 Bb2 ...
    right = [
        [65, 69, 72],
        [64, 67, 72],
        [65, 69, 72],
        [62, 65, 70],
        [65, 69, 72],
        [64, 67, 71],
        [62, 67, 70],
        [60, 65, 69],
    ]
    for i in range(8):
        start = int(i * beat * RATE)
        wrap_add(buf, start, piano_voice(midi_hz(left[i]), 3.4, 0.42))
        chord = right[i]
        for j, note in enumerate(chord):
            wrap_add(buf, start + int((0.18 + j * 0.22) * RATE), piano_voice(midi_hz(note), 2.8, 0.34))
        wrap_add(buf, start + int(0.95 * RATE), piano_voice(midi_hz(chord[1] + 12), 2.2, 0.22))
    return seamless(buf)


def bright_acoustic() -> np.ndarray:
    n = RATE * LOOP_SECONDS
    buf = np.zeros(n)
    bpm = 120.0
    beat = 60.0 / bpm
    # G – D – Em – C, two bars each at 120bpm = 16s.
    progression = [
        [55, 59, 62, 67],  # G3 B3 D4 G4
        [50, 57, 62, 66],  # D3 A3 D4 F#4
        [52, 55, 59, 64],  # E3 G3 B3 E4
        [48, 55, 60, 64],  # C3 G3 C4 E4
    ]
    beats_total = int(LOOP_SECONDS / beat)
    for b in range(beats_total):
        chord = progression[(b // 8) % 4]
        start = int(b * beat * RATE)
        # Down-strum on the beat, lighter up-strum on the off-beat.
        for k, note in enumerate(chord):
            wrap_add(buf, start + int(k * 0.012 * RATE), guitar_pluck(midi_hz(note), 1.15, 0.38, 0.9955))
        if b % 2 == 1:
            for k, note in enumerate(reversed(chord)):
                wrap_add(
                    buf,
                    start + int((0.5 * beat + k * 0.01) * RATE),
                    guitar_pluck(midi_hz(note + 12), 0.7, 0.18, 0.994),
                )
        # Occasional brighter melody ping.
        if b % 4 == 0:
            melody = [71, 74, 76, 74][(b // 4) % 4]
            wrap_add(buf, start + int(0.02 * RATE), guitar_pluck(midi_hz(melody), 0.9, 0.22, 0.993))
    # Soft high shimmer so it stays airy rather than harsh.
    buf += pad_tone(midi_hz(79), n, 0.012)
    return seamless(buf)


def chill_lofi() -> np.ndarray:
    n = RATE * LOOP_SECONDS
    buf = vinyl_bed(n)
    bpm = 80.0
    beat = 60.0 / bpm
    chords = [
        [57, 60, 64, 67],  # Am7
        [53, 57, 60, 64],  # Fmaj7
        [48, 52, 55, 59],  # Cmaj7
        [52, 55, 59, 62],  # Em7
    ]
    beats_total = int(round(LOOP_SECONDS / beat))
    kick = soft_kick()
    hat = soft_hat()
    for b in range(beats_total):
        start = int(b * beat * RATE)
        wrap_add(buf, start, kick)
        wrap_add(buf, start + int(0.5 * beat * RATE), hat)
        if b % 2 == 0:
            chord = chords[(b // 4) % 4]
            for j, note in enumerate(chord):
                voice_n = int(2.4 * RATE)
                t = np.arange(voice_n) / RATE
                freq = midi_hz(note) * (1.0 + 0.0015 * math.sin(j + 1))
                tone = np.sin(2 * math.pi * freq * t) + 0.22 * np.sin(2 * math.pi * freq * 2 * t)
                env = env_adsr(voice_n, 0.04, 0.3, 0.45, 1.4)
                wrap_add(buf, start + int(j * 0.018 * RATE), tone * env * 0.11)
        # Lazy off-beat bass
        if b % 2 == 0:
            root = chords[(b // 4) % 4][0] - 12
            bass_n = int(1.6 * RATE)
            t = np.arange(bass_n) / RATE
            bass = np.sin(2 * math.pi * midi_hz(root) * t) * np.exp(-t * 1.4)
            wrap_add(buf, start, bass * 0.22)
    # Warm the filter on a doubled buffer so the loop join stays continuous.
    warmed = lowpass(np.concatenate([buf, buf]), 2800.0)
    buf = warmed[len(buf) :]
    return seamless(buf)


def music_box() -> np.ndarray:
    n = RATE * LOOP_SECONDS
    buf = pad_tone(midi_hz(48), n, 0.012) + pad_tone(midi_hz(55), n, 0.008)
    # C pentatonic lullaby in the music-box register.
    melody = [
        84, 88, 91, 88, 86, 84, 81, 84,
        86, 88, 91, 93, 91, 88, 86, 84,
        81, 84, 88, 86, 84, 81, 79, 81,
        84, 86, 88, 84, 81, 79, 76, 79,
    ]
    step = LOOP_SECONDS / len(melody)
    harmony = [60, 64, 67, 64]
    for i, note in enumerate(melody):
        start = int(i * step * RATE)
        wrap_add(buf, start, music_box_voice(midi_hz(note), 1.8, 0.46))
        if i % 4 == 0:
            wrap_add(buf, start, music_box_voice(midi_hz(harmony[(i // 4) % 4] + 12), 2.2, 0.18))
            wrap_add(buf, start + int(0.04 * RATE), piano_voice(midi_hz(harmony[(i // 4) % 4] - 12), 2.6, 0.10))
    return seamless(buf)


TRACKS = (
    ("lookback-bgm", default_soft_day),
    ("lookback-bgm-calm-piano", calm_piano),
    ("lookback-bgm-bright-acoustic", bright_acoustic),
    ("lookback-bgm-chill-lofi", chill_lofi),
    ("lookback-bgm-music-box", music_box),
)


def render_track(stem: str, builder) -> None:
    m4a = OUT_DIR / f"{stem}.m4a"
    wav = OUT_DIR / f"{stem}.wav"
    samples = builder()
    write_wav(wav, samples)
    encode_m4a(wav, m4a)
    print(f"wrote {m4a} ({m4a.stat().st_size} bytes)")


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    regen_default = "--regen-default" in sys.argv
    for stem, builder in TRACKS:
        if stem == "lookback-bgm" and (OUT_DIR / "lookback-bgm.m4a").exists() and not regen_default:
            print(f"keep existing default {OUT_DIR / 'lookback-bgm.m4a'}")
            continue
        render_track(stem, builder)


if __name__ == "__main__":
    main()
