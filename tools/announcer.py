"""Paints the Announcer (level 10) from Microsoft Rocketbox's Male_Adult_03 (MIT): a grey suit, white shirt and dark tie,
and a week of reading. Dead skin and clouded eyes, but no wounds: nobody ever touched him.
usage: python tools/announcer.py <folder with the m004 .tga textures> <output folder>
"""
import sys
import numpy as np
from PIL import Image, ImageFilter

SRC, OUT = sys.argv[1], sys.argv[2]
SIZE = 1024
rng = np.random.default_rng(21)
yy, xx = np.mgrid[0:SIZE, 0:SIZE] / SIZE


def load(name, mode='RGB'):
    return np.asarray(Image.open(f'{SRC}/m004_{name}.tga').convert(mode).resize((SIZE, SIZE), Image.LANCZOS)).astype(np.float32) / 255


def save(a, name, size=SIZE):
    Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)).resize((size, size), Image.LANCZOS).save(f'{OUT}/ann_{name}.png')


def soft(mask, r):
    return np.asarray(Image.fromarray((np.clip(mask, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r))).astype(np.float32) / 255


def noise(cells, octaves=4):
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
    m = np.clip(mask, 0, 1)[..., None]
    return a * (1 - m) + np.asarray(color, np.float32) * m


def dead(a, mask):
    lum = a.mean(-1, keepdims=True)
    pale = lum * np.array([0.78, 0.79, 0.69]) * 1.06
    blotch = step(noise(9), 0.5, 0.7)[..., None]
    pale = pale * (1 - blotch * 0.4) + lum * np.array([0.5, 0.42, 0.44]) * blotch * 0.4
    veins = step(1 - np.abs(noise(13, 3) - 0.5) * 2, 0.94, 1.0)[..., None]
    pale = pale * (1 - veins * 0.16) + np.array([0.2, 0.22, 0.25]) * veins * 0.16
    m = mask[..., None]
    return a * (1 - m) + pale * m


# The head: face, hair and neck above, the mouth and an eye below.
head = load('head_color')
top = (yy < 0.73).astype(np.float32)
head = dead(head, top * 0.92)
for ex in (0.432, 0.568):
    head = mix(head, [0.1, 0.065, 0.07], blob(ex, 0.287, 0.046, 0.034) * 0.72)     # sunken, dark round the eyes
for cx in (0.375, 0.625):
    head = mix(head, [0.2, 0.18, 0.165], blob(cx, 0.40, 0.035, 0.06) * 0.45)       # hollow cheeks
lips = blob(0.497, 0.405, 0.055, 0.011)
head = mix(head, [0.17, 0.1, 0.105], lips * 0.75)                                  # dry, split lips
head = mix(head, [0.1, 0.03, 0.03], lips * step(noise(60, 2), 0.55, 0.7) * 0.8)
for ex, s in ((0.262, 1), (0.738, -1)):                                            # dried blood, out of each ear and down the neck
    line = np.zeros((SIZE, SIZE), np.float32)
    for k in np.linspace(0, 1, 60):
        line = np.maximum(line, blob(ex + s * 0.012 * np.sin(k * 5) + s * 0.01 * k, 0.345 + k * 0.17, 0.008 * (1.15 - k * 0.7), 0.01) * (1 - k * 0.35))
    head = mix(head, [0.16, 0.03, 0.025], line * (0.55 + 0.45 * noise(50)) * 0.95)
# The eye: clouded over, the iris still there behind it.
d = ((xx - 0.2625) ** 2 + (yy - 0.932) ** 2) ** 0.5
eye = np.full_like(head, 0) + np.array([0.80, 0.78, 0.70])
eye = mix(eye, [0.50, 0.55, 0.55], step(d, 0.019, 0.015))
eye = mix(eye, [0.30, 0.34, 0.35], step(d, 0.008, 0.005))
eye = mix(eye, [0.45, 0.10, 0.08], step(d, 0.024, 0.052) * (0.45 + 0.5 * step(noise(40, 3), 0.45, 0.6)))
ring = step(d, 0.055, 0.04)
head = head * (1 - ring[..., None]) + eye * ring[..., None]
save(head, 'head')

# The clothes. The checked jacket becomes a plain grey suit: its weave is kept, its pattern blurred away.
body = load('body_color')
r, g, b = body[..., 0], body[..., 1], body[..., 2]
lum = body.mean(-1)
hands = ((yy > 0.83) & ((xx < 0.24) | (xx > 0.76))).astype(np.float32) * ((r > 0.42) & (r > g * 1.12)).astype(np.float32)
hands = soft(hands, 2)
shirt = soft(((r > g * 1.75) & (r - g > 0.05)).astype(np.float32) * (1 - (hands > 0.4)), 1.4)
smooth = np.asarray(Image.fromarray((lum * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(13))).astype(np.float32) / 255
weave = lum - np.asarray(Image.fromarray((lum * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(2))).astype(np.float32) / 255
plain = np.clip(smooth * 0.92 + weave * 0.35, 0, 1)[..., None] * np.array([0.93, 0.95, 1.0])
middle = ((xx > 0.325) & (xx < 0.675) & (yy < 0.91)) | ((yy > 0.42) & (yy < 0.84) & ((xx < 0.285) | (xx > 0.69)))
keep = soft(middle.astype(np.float32), 1)[..., None]
# The seams, lapels and buttons, from the sharp picture's darkest and lightest lines, stay.
edge = step(np.abs(lum - smooth), 0.16, 0.3)[..., None]
suit = plain * (1 - edge * 0.7) + (lum[..., None] * np.array([0.93, 0.95, 1.0])) * edge * 0.7
trousers = lum[..., None] * np.array([0.9, 0.95, 1.05]) * 1.7 + 0.03
shoes = (yy > 0.7) & (((xx > 0.21) & (xx < 0.42)) | ((xx > 0.58) & (xx < 0.79))) & ~((xx > 0.355) & (xx < 0.645))
low = soft(((yy < 0.46) & ((xx < 0.31) | (xx > 0.69))).astype(np.float32), 1)[..., None]
body = suit * keep + (trousers * low + body * (1 - low)) * (1 - keep)
# The shirt: from dark red to a white gone grey, its folds kept.
fold = np.clip((r / 0.36) ** 0.8, 0.25, 1.25)[..., None]
body = body * (1 - shirt[..., None]) + np.array([0.70, 0.69, 0.64]) * fold * shirt[..., None]
# A dark tie with a small knot, down the open front of the jacket.
t = np.clip((yy - 0.500) / 0.125, 0, 1)
half = np.where(yy < 0.513, 0.0115 - (yy - 0.499) * 0.22, 0.0072 + t * 0.0085)
tie = step(np.abs(xx - 0.4995) - half, 0.0012, -0.0012) * ((yy > 0.499) & (yy < 0.632)) * step(shirt, 0.15, 0.5)
stripe = 0.8 + 0.35 * (np.sin((xx * 1.0 + yy * 1.35) * 520) > 0.72)
body = body * (1 - tie[..., None]) + np.array([0.125, 0.05, 0.065]) * stripe[..., None] * tie[..., None]
body = mix(body, [0.03, 0.02, 0.02], (np.abs(yy - 0.5145) < 0.0011) * tie * 0.8)
body = body * (1 - hands[..., None]) + dead(load('body_color'), np.ones((SIZE, SIZE), np.float32)) * hands[..., None]
body *= (1 - step(noise(6, 5), 0.5, 0.75) * 0.22)[..., None]                       # a week in the same suit
save(body, 'body')

for part in ('head', 'body'):
    save(load(f'{part}_normal'), f'{part}_n', 512)
hair = load('opacity_color', 'RGBA')
hair[..., :3] *= 0.85
save(hair, 'opacity', 512)
