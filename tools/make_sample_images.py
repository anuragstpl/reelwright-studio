#!/usr/bin/env python3
"""Draw the three pictures used by the Photo story sample (ui/samples/photo/).

    pip install cairocffi pillow
    python3 tools/make_sample_images.py

The pictures are original drawings made by this script, so they can ship with the app.
"""
import io
import math
import os
import random

import cairocffi as cairo
from PIL import Image

W, H = 1200, 1800
OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "ui", "samples", "photo")

LOOKS = {
    "dawn": dict(sky=[(0, "#2b2f6b"), (0.45, "#e9806e"), (0.75, "#ffd39a")], hills=["#7a4f79", "#59406d", "#3a2d57"],
                 orb=("#fff1c9", 0.50, 0.60, 120), glow="#ffb37a", house="#2a2146", roof="#3a2d57", win="#ffd98a", tree="#2f2550"),
    "noon": dict(sky=[(0, "#2f8fd8"), (0.6, "#9bd4f5"), (1, "#e8f6ff")], hills=["#7fc77a", "#4fa96a", "#2f7f5a"],
                 orb=("#fffbe0", 0.72, 0.16, 95), glow="#fff6b8", house="#f4ede0", roof="#c4573f", win="#35506b", tree="#256046"),
    "night": dict(sky=[(0, "#070b1e"), (0.6, "#14224a"), (1, "#263b6e")], hills=["#1d2c52", "#14203f", "#0c1630"],
                  orb=("#f3f1e4", 0.26, 0.18, 74), glow="#9fb6ff", house="#0a1226", roof="#0c1630", win="#ffcf66", tree="#0a1328"),
}


def rgb(h):
    h = h.lstrip("#")
    return tuple(int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))


def scene(kind):
    look = LOOKS[kind]
    surface = cairo.ImageSurface(cairo.FORMAT_RGB24, W, H)
    c = cairo.Context(surface)
    sky = cairo.LinearGradient(0, 0, 0, H * 0.8)
    for off, col in look["sky"]:
        sky.add_color_stop_rgb(off, *rgb(col))
    c.set_source(sky)
    c.paint()
    rnd = random.Random(kind)
    if kind == "night":
        for _ in range(260):
            c.set_source_rgba(1, 1, 1, 0.35 + rnd.random() * 0.6)
            c.arc(rnd.random() * W, rnd.random() * H * 0.62, rnd.random() * 2.6 + 0.6, 0, 7)
            c.fill()
    col, fx, fy, radius = look["orb"]
    ox, oy = fx * W, fy * H
    glow = cairo.RadialGradient(ox, oy, radius * 0.6, ox, oy, radius * 5)
    glow.add_color_stop_rgba(0, *rgb(look["glow"]), 0.55)
    glow.add_color_stop_rgba(1, *rgb(look["glow"]), 0)
    c.set_source(glow)
    c.paint()
    c.set_source_rgb(*rgb(col))
    c.arc(ox, oy, radius, 0, 7)
    c.fill()
    if kind == "night":  # a few soft craters on the full moon
        for dx, dy, r in [(-20, -14, 16), (22, 8, 11), (-4, 28, 8)]:
            c.set_source_rgba(0.6, 0.62, 0.7, 0.35)
            c.arc(ox + dx, oy + dy, r, 0, 7)
            c.fill()
    if kind == "noon":
        for cx, cy, sc in [(260, 330, 1.0), (880, 520, 0.8), (520, 680, 0.6)]:
            c.set_source_rgba(1, 1, 1, 0.92)
            for dx, dy, r in [(0, 0, 70), (80, -26, 90), (170, 0, 74), (90, 24, 80)]:
                c.arc(cx + dx * sc, cy + dy * sc, r * sc, 0, 7)
                c.fill()
    for i, col in enumerate(look["hills"]):
        base, amp = H * (0.60 + i * 0.10), 70 - i * 12
        c.move_to(0, H)
        for x in range(0, W + 1, 12):
            c.line_to(x, base + math.sin(x / (230 - i * 34) + i * 1.7) * amp + math.sin(x / 97 + i) * amp * 0.25)
        c.line_to(W, H)
        c.close_path()
        c.set_source_rgb(*rgb(col))
        c.fill()
    hx, hy, hw, hh = W * 0.60, H * 0.665, 190, 150
    c.set_source_rgb(*rgb(look["house"]))
    c.rectangle(hx, hy, hw, hh)
    c.fill()
    c.move_to(hx - 22, hy)
    c.line_to(hx + hw / 2, hy - 104)
    c.line_to(hx + hw + 22, hy)
    c.close_path()
    c.set_source_rgb(*rgb(look["roof"]))
    c.fill()
    c.set_source_rgb(*rgb(look["win"]))
    for wx in (38, 110):
        c.rectangle(hx + wx, hy + 44, 46, 56)
        c.fill()
    if kind in ("night", "dawn"):
        light = cairo.RadialGradient(hx + 97, hy + 72, 10, hx + 97, hy + 72, 260 if kind == "night" else 150)
        light.add_color_stop_rgba(0, *rgb(look["win"]), 0.38 if kind == "night" else 0.2)
        light.add_color_stop_rgba(1, *rgb(look["win"]), 0)
        c.set_source(light)
        c.paint()
    for tx, ty, sc in [(W * 0.22, H * 0.70, 1.2), (W * 0.33, H * 0.725, 0.8), (W * 0.87, H * 0.74, 1.0)]:
        c.set_source_rgb(*rgb(look["tree"]))
        c.rectangle(tx - 9 * sc, ty, 18 * sc, 120 * sc)
        c.fill()
        for k in range(3):
            c.move_to(tx - 80 * sc + k * 14 * sc, ty + 20 * sc - k * 62 * sc)
            c.line_to(tx, ty - 130 * sc - k * 62 * sc)
            c.line_to(tx + 80 * sc - k * 14 * sc, ty + 20 * sc - k * 62 * sc)
            c.close_path()
            c.fill()
    buf = io.BytesIO()
    surface.write_to_png(buf)
    buf.seek(0)
    return Image.open(buf).convert("RGB")


if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    for kind in LOOKS:
        path = os.path.join(OUT, f"hill-{kind}.jpg")
        scene(kind).save(path, quality=86)
        print(path, os.path.getsize(path))
