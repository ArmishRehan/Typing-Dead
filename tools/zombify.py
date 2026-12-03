"""Turns Microsoft Rocketbox (MIT) skins into zombie skins.
usage: python tools/zombify.py <folder with .tga textures> <output folder>
"""
import sys
import numpy as np
from PIL import Image, ImageFilter

SRC, OUT = sys.argv[1], sys.argv[2]
SIZE = 1024
ZOMBIES = ['m013', 'm017', 'f008', 'm020', 'm106']
HUNTER = 'm009'
rng = np.random.default_rng(13)
yy, xx = np.mgrid[0:SIZE, 0:SIZE] / SIZE


def load(name, mode='RGB'):
    img = Image.open(f'{SRC}/{name}.tga').convert(mode).resize((SIZE, SIZE), Image.LANCZOS)
    return np.asarray(img).astype(np.float32) / 255


def save(a, name, size=SIZE):
    Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)).resize((size, size), Image.LANCZOS).save(f'{OUT}/{name}.png')


def noise(cells, octaves=4):
    """Smooth 0..1 noise."""
    total, amp, out = 0, 1, np.zeros((SIZE, SIZE), np.float32)
    for i in range(octaves):
        n = min(SIZE, cells * 2 ** i)
        grid = Image.fromarray((rng.random((n, n)) * 255).astype(np.uint8))
        out += amp * np.asarray(grid.resize((SIZE, SIZE), Image.BICUBIC)).astype(np.float32) / 255
        total += amp
        amp *= 0.5
    return out / total


def step(a, lo, hi):
    t = np.clip((a - lo) / (hi - lo), 0, 1)
    return t * t * (3 - 2 * t)


def blob(x, y, rx, ry):
    return np.exp(-(((xx - x) / rx) ** 2 + ((yy - y) / ry) ** 2))


def mix(a, color, mask):
    m = mask[..., None]
    return a * (1 - m) + np.asarray(color, np.float32) * m


def skin_mask(a):
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    raw = ((r > g * 1.1) & (g > b * 1.0) & (r > 0.36) & (r - b > 0.09)).astype(np.float32)
    img = Image.fromarray((raw * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(3))
    return np.asarray(img).astype(np.float32) / 255


def dead_skin(a, mask):
    lum = a.mean(-1, keepdims=True)
    pale = lum * np.array([0.70, 0.74, 0.62]) * 1.15
    blotch = step(noise(10), 0.48, 0.66)[..., None]
    pale = pale * (1 - blotch * 0.5) + lum * np.array([0.44, 0.33, 0.36]) * blotch * 0.5
    veins = step(1 - np.abs(noise(14, 3) - 0.5) * 2, 0.93, 1.0)[..., None]
    pale = pale * (1 - veins * 0.42) + np.array([0.16, 0.19, 0.2]) * veins * 0.42
    m = mask[..., None]
    return a * (1 - m * 0.9) + pale * m * 0.9


def blood(a, mask):
    """Dark dried edge with a wetter centre."""
    a = mix(a, [0.075, 0.014, 0.011], step(mask, 0.12, 0.6) * 0.82)
    return mix(a, [0.19, 0.014, 0.011], step(mask, 0.6, 1.0) * 0.55)


def drips(mask, length=90):
    out, run = mask.copy(), mask.copy()
    for i in range(1, length, 3):
        run = np.roll(mask, i, 0)
        out = np.maximum(out, run * (1 - i / length) * (noise_cols > 0.55))
    return out


noise_cols = np.repeat(np.asarray(Image.fromarray((rng.random((1, 160)) * 255).astype(np.uint8)).resize((SIZE, 1), Image.BICUBIC)).astype(np.float32) / 255, SIZE, 0)

for t in ZOMBIES:
    head = load(t + '_head_color')
    sm = skin_mask(head)
    head = dead_skin(head, sm)
    head *= 0.92
    for ex in (0.435, 0.567):                       # sunken eyes
        head = mix(head, [0.055, 0.03, 0.035], np.clip(blob(ex, 0.287, 0.042, 0.036) * 1.0, 0, 0.88))
    for cx in (0.40, 0.60):                         # hollow cheeks
        head = mix(head, [0.12, 0.1, 0.09], blob(cx, 0.40, 0.03, 0.05) * 0.6)
    mouth = np.clip(blob(0.5 + rng.uniform(-.015, .015), 0.43, 0.05, 0.034) * step(noise(40), 0.3, 0.62) * 1.5, 0, 1)
    head = blood(head, drips(mouth, 120))
    sx = rng.choice([0.36, 0.64])
    wound = np.clip(blob(sx, rng.uniform(0.3, 0.42), 0.05, 0.07) * step(noise(36), 0.42, 0.62) * 1.6, 0, 1)
    head = blood(head, wound)
    head = blood(head, step(noise(50, 5), 0.69, 0.8) * sm)
    eye = ((xx - 0.2625) ** 2 + (yy - 0.932) ** 2) ** 0.5
    ring = step(eye, 0.05, 0.035)
    milky = np.full_like(head, 0.0) + np.array([0.86, 0.83, 0.66])
    milky = mix(milky, [0.55, 0.5, 0.36], step(eye, 0.018, 0.013))
    milky = mix(milky, [0.4, 0.03, 0.02], step(eye, 0.022, 0.05) * 0.65)
    head = head * (1 - ring[..., None]) + milky * ring[..., None]
    save(head, t + '_head')

    body = load(t + '_body_color')
    sm = skin_mask(body) if t in ('m017', 'f008', 'm106') else skin_mask(body) * (yy > 0.8)
    body = dead_skin(body, sm)
    grey = body.mean(-1, keepdims=True)
    body = (body * 0.72 + grey * 0.28) * 0.8        # faded cloth
    dirt = step(noise(7, 5), 0.45, 0.7)
    body = mix(body, [0.085, 0.07, 0.05], dirt * 0.62)
    chest = np.clip((blob(0.5, 0.55, 0.16, 0.16) + blob(0.5, 0.2, 0.12, 0.1) * 0.6) * step(noise(20, 5), 0.36, 0.64) * 1.2, 0, 1)
    body = blood(body, drips(chest, 150))
    body = blood(body, step(noise(26, 5), 0.66, 0.8) * 0.8)
    if t == 'm017':                                 # cover the cartoon shirt print
        body = blood(body, np.clip(blob(0.5, 0.6, 0.12, 0.08) * 1.6 * (0.6 + noise(20)), 0, 1))
    save(body, t + '_body')

for part in ('head', 'body'):
    save(load(f'{HUNTER}_{part}_color') * 0.9, f'{HUNTER}_{part}')
for t in ZOMBIES + [HUNTER]:
    for part in ('head', 'body'):
        save(load(f'{t}_{part}_normal'), f'{t}_{part}_n', 512)
    hair = load(t + '_opacity_color', 'RGBA')
    hair[..., :3] *= 0.75
    save(hair, t + '_opacity', 512)
