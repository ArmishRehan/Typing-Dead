"""Paints Theo in his own clothes (level 10's endings) from Microsoft Rocketbox's Male_Child_01 (MIT): a plain blue jumper
and jeans, the print on the jumper painted out, and his hair as dark as his brother Kai's.
usage: python tools/theo.py <folder with the cm001 .tga textures> <output folder>
"""
import sys
import numpy as np
from PIL import Image, ImageFilter

SRC, OUT = sys.argv[1], sys.argv[2]
SIZE = 1024
yy, xx = np.mgrid[0:SIZE, 0:SIZE] / SIZE


def load(name):
    return np.asarray(Image.open(f'{SRC}/cm001_{name}.tga').convert('RGB').resize((SIZE, SIZE), Image.LANCZOS)).astype(np.float32) / 255


def save(a, name, size=SIZE):
    Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)).resize((size, size), Image.LANCZOS).save(f'{OUT}/theo_{name}.png')


def soft(a, r):
    return np.asarray(Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r))).astype(np.float32) / 255


def step(a, lo, hi):
    t = np.clip((a - lo) / (hi - lo), 0, 1)
    return t * t * (3 - 2 * t)


body = load('body_color')
# The print: the knit above it and below it, run together over it, with a little grain.
x0, x1, y0, y1 = int(.435 * SIZE), int(.565 * SIZE), int(.535 * SIZE), int(.70 * SIZE)
k = np.linspace(0, 1, y1 - y0)[:, None, None]
plain = lambda y: np.asarray(Image.fromarray((body[y - 6:y + 6, x0:x1].mean(0, keepdims=True) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur((12, 0)))).astype(np.float32) / 255
patch = plain(y0 - 8) * (1 - k) + plain(y1 + 8) * k
grain = np.random.default_rng(4).normal(0, 0.012, (y1 - y0, x1 - x0, 1))
clean = body.copy()
clean[y0:y1, x0:x1] = patch + grain
inside = np.zeros((SIZE, SIZE), np.float32)
inside[y0 + 10:y1 - 10, x0 + 10:x1 - 10] = 1
inside = soft(inside, 4)[..., None]
body = body * (1 - inside) + clean * inside
# A jumper washed many times: a deeper, duller blue. The jeans a little darker, the white of the shoes off-white.
r, g, b = body[..., 0], body[..., 1], body[..., 2]
wool = soft(step(b - r, 0.16, 0.3), 1)[..., None]
lum = body.mean(-1, keepdims=True)
body = body * (1 - wool) + (body * 0.62 + lum * np.array([0.28, 0.33, 0.42])) * 0.86 * wool
white = step(body.min(-1), 0.7, 0.85)[..., None]
body = body * (1 - white * 0.22)
save(body, 'body')

head = load('head_color')
lum = head.mean(-1)
hair = soft(step(0.30 - lum, 0.0, 0.10) * (yy < 0.5), 2)[..., None]
head = head * (1 - hair) + head * np.array([0.56, 0.54, 0.6]) * hair
# A child's cheeks: a little pink.
for cx in (0.405, 0.59):
    m = np.exp(-(((xx - cx) / 0.04) ** 2 + ((yy - 0.365) / 0.03) ** 2))[..., None] * 0.16
    head = head * (1 - m) + np.array([0.86, 0.45, 0.38]) * m
save(head, 'head')
for part in ('head', 'body'):
    save(load(f'{part}_normal'), f'{part}_n', 512)
