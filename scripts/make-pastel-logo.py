#!/usr/bin/env python3
"""Recolor the rainbow sunglasses mark with the PR #14 pastel palette.

Sunglasses (low-chroma pixels) stay. Saturated stripes map onto the soft
colors from constants/popArt.ts, plus a mint and a lilac in the same range.
"""

from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]

# Edges are normalized (x + y) / (width + height).
BANDS = [
    (0.16, (0xF5, 0xC6, 0xD9)),  # blush  #F5C6D9
    (0.32, (0xF5, 0xD4, 0xC1)),  # peach  #F5D4C1
    (0.48, (0xF3, 0xE7, 0xB8)),  # cream  #F3E7B8
    (0.66, (0xD6, 0xE8, 0xD6)),  # mint, between cream and cyan
    (0.80, (0xC5, 0xE8, 0xEF)),  # cyan   #C5E8EF
    (0.88, (0xC9, 0xD6, 0xF0)),  # periwinkle, near the auth blue
    (1.01, (0xE2, 0xD0, 0xE8)),  # lilac
]
BG = (0xF6, 0xF3, 0xF5)


def band_color(t: float) -> tuple[int, int, int]:
    for edge, color in BANDS:
        if t <= edge:
            return color
    return BANDS[-1][1]


def recolor(im: Image.Image, *, fill_transparent: bool) -> Image.Image:
    im = im.convert("RGBA")
    src = im.load()
    w, h = im.size
    denom = max(1, (w - 1) + (h - 1))
    out = Image.new("RGBA", (w, h))
    op = out.load()
    for y in range(h):
        for x in range(w):
            r, g, b, a = src[x, y]
            pastel = band_color((x + y) / denom)
            if a == 0:
                op[x, y] = (*pastel, 255) if fill_transparent else (0, 0, 0, 0)
                continue
            chroma = max(r, g, b) - min(r, g, b)
            if chroma < 48:
                op[x, y] = (r, g, b, 255 if fill_transparent else a)
                continue
            if chroma < 90:
                lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255
                op[x, y] = (int(pastel[0] * lum), int(pastel[1] * lum), int(pastel[2] * lum), 255 if fill_transparent else a)
            else:
                op[x, y] = (*pastel, 255 if fill_transparent else a)
    return out


def monochrome(im: Image.Image) -> Image.Image:
    im = im.convert("RGBA")
    src = im.load()
    w, h = im.size
    out = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    op = out.load()
    for y in range(h):
        for x in range(w):
            r, g, b, a = src[x, y]
            if a < 160:
                continue
            chroma = max(r, g, b) - min(r, g, b)
            lum = 0.2126 * r + 0.7152 * g + 0.0722 * b
            if chroma < 48 and lum < 80:
                op[x, y] = (0, 0, 0, 255)
    return out


def main() -> None:
    mark = Image.open(ROOT / "assets/images/brand-mark.png")
    pastel = recolor(mark, fill_transparent=False)
    pastel.save(ROOT / "assets/images/brand-mark.png")

    favicon = Image.open(ROOT / "assets/images/favicon.png")
    recolor(favicon, fill_transparent=False).save(ROOT / "assets/images/favicon.png")

    for name in ("icon-192.png", "icon-512.png", "apple-touch-icon.png"):
        path = ROOT / "web-public" / name
        recolor(Image.open(path), fill_transparent=False).save(path)

    icon = recolor(mark, fill_transparent=True).convert("RGB")
    icon.save(ROOT / "assets/images/icon.png")
    icon.resize((512, 512), Image.Resampling.LANCZOS).save(ROOT / "app/icon.png")
    icon.resize((180, 180), Image.Resampling.LANCZOS).save(ROOT / "app/apple-icon.png")

    fg = recolor(mark, fill_transparent=False).resize((512, 512), Image.Resampling.LANCZOS)
    fg.save(ROOT / "assets/images/android-icon-foreground.png")
    Image.new("RGBA", (512, 512), (*BG, 255)).save(ROOT / "assets/images/android-icon-background.png")
    mono = monochrome(mark).resize((432, 432), Image.Resampling.LANCZOS)
    mono.save(ROOT / "assets/images/android-icon-monochrome.png")
    print("pastel logos written")


if __name__ == "__main__":
    main()
