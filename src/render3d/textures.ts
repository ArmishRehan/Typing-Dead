import * as THREE from 'three';
import { seeded } from './shared';

/** Textures drawn in code, so they cost nothing to download. */
function canvas(size: number, draw: (c: CanvasRenderingContext2D, size: number) => void): THREE.CanvasTexture {
  const el = document.createElement('canvas');
  el.width = el.height = size;
  draw(el.getContext('2d')!, size);
  const t = new THREE.CanvasTexture(el);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export const softDot = () => canvas(64, (c, s) => {
  const g = c.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.4, 'rgba(255,255,255,.45)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g; c.fillRect(0, 0, s, s);
});

/** A blood splat: a ragged centre, thrown droplets and thin streaks. */
export function drawSplat(c: CanvasRenderingContext2D, s: number, seed: number, streaks: boolean): void {
  const r = seeded(seed * 7919 + 13);
  const blob = (x: number, y: number, rad: number) => { c.beginPath(); c.arc(x, y, rad, 0, 7); c.fill(); };
  const m = s / 2;
  c.fillStyle = 'rgba(66,5,4,.95)';
  for (let i = 0; i < 46; i++) {
    const a = r() * 6.283, d = r() ** 1.6 * s * 0.2;
    blob(m + Math.cos(a) * d, m + Math.sin(a) * d, s * (0.02 + r() * 0.055));
  }
  for (let i = 0; i < 26; i++) {
    const a = r() * 6.283, far = s * (0.2 + r() * 0.27);
    const x = m + Math.cos(a) * far, y = m + Math.sin(a) * far, rad = s * (0.003 + r() * 0.013);
    blob(x, y, rad);
    if (streaks && r() > 0.45) {
      c.strokeStyle = 'rgba(58,4,3,.85)'; c.lineWidth = rad; c.lineCap = 'round';
      c.beginPath(); c.moveTo(m + Math.cos(a) * far * 0.45, m + Math.sin(a) * far * 0.45); c.lineTo(x, y); c.stroke();
    }
  }
  c.globalCompositeOperation = 'source-atop';
  for (let i = 0; i < 30; i++) {
    c.fillStyle = r() > 0.5 ? 'rgba(110,9,7,.5)' : 'rgba(22,1,1,.45)';
    blob(m + (r() - 0.5) * s * 0.45, m + (r() - 0.5) * s * 0.45, s * (0.01 + r() * 0.05));
  }
  c.globalCompositeOperation = 'source-over';
}
export const splat = (seed: number) => canvas(256, (c, s) => drawSplat(c, s, seed, true));

/** What a spitter leaves: a splat in sick green, darker at the edges. */
export const greenSplat = (seed: number) => canvas(256, (c, s) => {
  drawSplat(c, s, seed, false);
  c.globalCompositeOperation = 'source-in';
  const g = c.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  g.addColorStop(0, 'rgba(150,190,40,.92)'); g.addColorStop(0.6, 'rgba(96,128,22,.85)'); g.addColorStop(1, 'rgba(48,66,12,.8)');
  c.fillStyle = g; c.fillRect(0, 0, s, s);
  c.globalCompositeOperation = 'source-over';
});

/** A pool: one smooth dark shape with a slightly ragged edge. */
export const pool = () => canvas(256, (c, s) => {
  const r = seeded(91);
  c.filter = 'blur(3px)';
  c.fillStyle = 'rgba(46,4,4,.96)';
  for (let i = 0; i < 26; i++) {
    const a = r() * 6.283, d = r() * s * 0.2;
    c.beginPath(); c.ellipse(s / 2 + Math.cos(a) * d, s / 2 + Math.sin(a) * d, s * (0.07 + r() * 0.1), s * (0.06 + r() * 0.09), r() * 3, 0, 7); c.fill();
  }
});

export const droplet = () => canvas(32, (c, s) => {
  c.fillStyle = '#fff'; c.beginPath(); c.arc(s / 2, s / 2, s * 0.3, 0, 7); c.fill();
});

export const muzzleFlash = () => canvas(128, (c, s) => {
  const m = s / 2;
  const g = c.createRadialGradient(m, m, 0, m, m, m);
  g.addColorStop(0, 'rgba(255,250,225,1)'); g.addColorStop(0.18, 'rgba(255,205,110,.95)'); g.addColorStop(0.5, 'rgba(255,110,30,.35)'); g.addColorStop(1, 'rgba(255,80,10,0)');
  c.fillStyle = g;
  c.beginPath();
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * 6.283, d = i % 2 ? m * 0.34 : m * (0.75 + (i % 4) * 0.08);
    c.lineTo(m + Math.cos(a) * d, m + Math.sin(a) * d);
  }
  c.fill();
});
