#!/usr/bin/env python3
"""Draws the Home Screen icons from the moth in js/art.js."""
import os
import re

from PIL import Image, ImageDraw

os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
BACKGROUND = "#2b3a67"
COLORS = {"w": "#f6efdf", "a": "#f6efdf", "b": "#e9b44c", "o": "#e0851b"}

with open("js/art.js", encoding="utf-8") as f:
    rows = re.search(r"MOTH = grid\(`(.*?)`\)", f.read(), re.S).group(1).split()
assert len(rows) == 15 and all(len(r) == 15 for r in rows)

for size in (180, 192, 512):
    # iOS rounds the corners itself, so the background fills the whole square.
    image = Image.new("RGB", (size, size), BACKGROUND)
    draw = ImageDraw.Draw(image)
    cell = int(size * 0.8 / 15)
    gap = max(1, round(cell * 0.08))
    start = (size - cell * 15 + gap) // 2
    for y, row in enumerate(rows):
        for x, kind in enumerate(row):
            if kind != ".":
                left, top = start + x * cell, start + y * cell
                draw.rectangle([left, top, left + cell - gap - 1, top + cell - gap - 1], COLORS[kind])
    image.save(f"icons/icon-{size}.png", optimize=True)
    print(f"icons/icon-{size}.png")
