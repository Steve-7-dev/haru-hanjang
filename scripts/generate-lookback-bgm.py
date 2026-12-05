#!/usr/bin/env python3
"""Synthesize the original lookback loop. No third-party audio is imported.

Output: assets/audio/lookback-bgm.wav and assets/audio/lookback-bgm.m4a
License of the result: CC0 1.0 (see assets/audio/LICENSE-lookback-bgm.txt).
"""

import math
import struct
import subprocess
import wave
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT_DIR = ROOT / "assets" / "audio"
WAV = OUT_DIR / "lookback-bgm.wav"
M4A = OUT_DIR / "lookback-bgm.m4a"

RATE = 22050
SECONDS = 12
# Integer cycles over the loop so the join is seamless.
# A3 220, E4 330, A4 440, C#5 550.


def sample(t: float) -> float:
    lfo = 0.82 + 0.18 * math.sin(2 * math.pi * 0.5 * t)
    tone = (
        0.46 * math.sin(2 * math.pi * 220 * t)
        + 0.28 * math.sin(2 * math.pi * 330 * t)
        + 0.16 * math.sin(2 * math.pi * 440 * t)
        + 0.08 * math.sin(2 * math.pi * 550 * t)
    )
    # Soft second-harmonic warmth, also an integer number of cycles.
    warmth = 0.06 * math.sin(2 * math.pi * 110 * t)
    return (tone + warmth) * lfo * 0.22


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    frames = []
    total = RATE * SECONDS
    for i in range(total):
        value = max(-1.0, min(1.0, sample(i / RATE)))
        frames.append(struct.pack("<h", int(value * 32767)))
    with wave.open(str(WAV), "w") as handle:
        handle.setnchannels(1)
        handle.setsampwidth(2)
        handle.setframerate(RATE)
        handle.writeframes(b"".join(frames))
    subprocess.run(
        [
            "ffmpeg",
            "-y",
            "-i",
            str(WAV),
            "-c:a",
            "aac",
            "-b:a",
            "64k",
            "-movflags",
            "+faststart",
            str(M4A),
        ],
        check=True,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    WAV.unlink(missing_ok=True)
    print(f"wrote {M4A}")


if __name__ == "__main__":
    main()
