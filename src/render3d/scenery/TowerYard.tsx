import { useFrame } from '@react-three/fiber';
import { useMemo } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Quality } from '../../game/store';
import { box, Instances, Patch, Props, signTexture, useSurface, type Spot } from '../kit';
import { seeded, stage } from '../shared';
import { softDot } from '../textures';
import { mergeParts, painted, Plate } from './Tower';

/*
 * Outside, at the foot of Halvorsen's tower, at night (level 10): the forecourt, the station's long low building with
 * its doors open, and the mast going up behind it. Only story scenes are set here. The forecourt is where the field is,
 * so the infected can stand in it.
 */

const FACE = -24;                                  // the front of the building
const MAST = { x: 5, z: -44, high: 78, wide: 6 };   // the mast, and how far out its feet stand
const PORCH = { half: 2.7, high: 3.1 };

const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const UP = v3(0, 1, 0), SIDE = v3(1, 0, 0);
function beam(out: THREE.BufferGeometry[], color: string, thick: number, a: THREE.Vector3, b: THREE.Vector3) {
  const len = a.distanceTo(b), steep = Math.abs(b.y - a.y) / len > 0.95;
  box(out, new THREE.Matrix4().lookAt(a, b, steep ? SIDE : UP).setPosition(a.clone().add(b).multiplyScalar(0.5)), color, thick, thick, len, 0, 0, 0);
}

/** The hall as it is seen from outside through the open doors: painted, with its lamps, its cabinets and the doors at the far end. */
function Inside() {
  const map = useMemo(() => painted(512, 296, g => {
    const X = 256, Y = 152, far = 0.17;   // where everything runs to, and how small the far wall is
    g.fillStyle = '#15110c'; g.fillRect(0, 0, 512, 296);
    const floor = g.createLinearGradient(0, Y, 0, 296); floor.addColorStop(0, '#3a2c1c'); floor.addColorStop(1, '#7b6140');
    g.fillStyle = floor; g.beginPath(); g.moveTo(X - 256 * far, Y + 26); g.lineTo(X + 256 * far, Y + 26); g.lineTo(512, 296); g.lineTo(0, 296); g.fill();
    g.fillStyle = '#54492f'; g.fillRect(X - 256 * far, Y - 24, 512 * far, 50);
    g.fillStyle = '#6b3a31'; g.fillRect(X - 13, Y - 8, 26, 34); g.fillStyle = '#2d1712'; g.fillRect(X - 1, Y - 8, 2, 34);
    // The cabinets down both sides, nearest last.
    for (let i = 9; i >= 0; i--) {
      const k = 1 / (1 + i * 0.5), n = 1 / (1 + (i + 1) * 0.5), a = far + (1 - far) * k, b = far + (1 - far) * n, light = 0.55 + 0.45 * k;
      for (const s of [-1, 1]) {
        const quad = (h0: number, h1: number, p: number, q: number) => {
          const xa = X + s * 250 * (a + (b - a) * p), xb = X + s * 250 * (a + (b - a) * q), ya = a + (b - a) * p, yb = a + (b - a) * q;
          g.beginPath(); g.moveTo(xa, Y + 144 * ya - h0 * ya); g.lineTo(xb, Y + 144 * yb - h0 * yb); g.lineTo(xb, Y + 144 * yb - h1 * yb); g.lineTo(xa, Y + 144 * ya - h1 * ya); g.fill();
        };
        g.fillStyle = `rgb(${62 * light | 0},${86 * light | 0},${76 * light | 0})`; quad(0, 208, 0.03, 0.97);
        g.fillStyle = '#1c0f08'; quad(72, 132, 0.12, 0.88);
        g.fillStyle = `rgba(255,${130 + 30 * k | 0},60,${0.6 + 0.4 * k})`; for (const w of [0.24, 0.48, 0.72]) quad(80, 124, w - 0.05, w + 0.05);
        g.fillStyle = '#d8d0aa'; quad(160, 186, 0.15, 0.42); quad(160, 186, 0.55, 0.82);
      }
    }
    for (let i = 5; i >= 0; i--) { const k = far + (1 - far) / (1 + i * 0.7); g.fillStyle = '#ffe2b0'; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(X + s * 96 * k, Y - 128 * k, 26 * k, 6 * k, 0, 0, 7); g.fill(); } }
  }), []);
  return <mesh position={[0, PORCH.high / 2, FACE - 0.25]}><planeGeometry args={[PORCH.half * 2, PORCH.high]} /><meshBasicMaterial map={map} toneMapped={false} /></mesh>;
}

function useBuilding() {
  return useMemo(() => {
    const p: Record<'wall' | 'steel' | 'lit', THREE.BufferGeometry[]> = { wall: [], steel: [], lit: [] };
    const at = new THREE.Matrix4(), r = seeded(17), W = 17, H = 7.2, D = 12;
    const pale = '#8d8a7d', dark = '#2a302d';
    // The long block, with a gap for the doors, its flat roof, and fins between the windows upstairs.
    for (const s of [-1, 1]) box(p.wall, at, pale, W - PORCH.half, H, D, s * (PORCH.half + (W - PORCH.half) / 2), H / 2, FACE - D / 2);
    box(p.wall, at, pale, PORCH.half * 2, H - PORCH.high, D, 0, (H + PORCH.high) / 2, FACE - D / 2);
    box(p.steel, at, dark, W * 2 + 1.4, 0.35, D + 1.4, 0, H + 0.17, FACE - D / 2);
    for (let x = -W + 1.2; x < W; x += 1.95) {
      box(p.wall, at, '#a09c8c', 0.3, 3, 0.45, x, 5.5, FACE + 0.2);
      if (x + 1.95 < W) box(r() < 0.45 ? p.lit : p.steel, at, '#b07f45', 1.4, 1.5, 0.06, x + 0.98, 5.5, FACE + 0.02);
      if (x + 1.95 < W) { box(p.steel, at, dark, 0.06, 1.5, 0.05, x + 0.98, 5.5, FACE + 0.07); box(p.steel, at, dark, 1.4, 0.06, 0.05, x + 0.98, 5.75, FACE + 0.07); }
    }
    for (const s of [-1, 1]) for (const x of [5.2, 8.4, 11.6, 14.6]) {
      const on = r() < 0.35;
      box(on ? p.lit : p.steel, at, on ? '#9a6c36' : '#171d1b', 2, 1.25, 0.06, s * x, 1.95, FACE + 0.03);
      box(p.steel, at, dark, 2.2, 0.08, 0.14, s * x, 1.28, FACE + 0.06);
    }
    // Through the open doors: the hall's warm light, its floor running in, and the rows of cabinets.
    // The porch, and its doors folded back.
    box(p.wall, at, '#6f6c60', 8.4, 0.3, 4, 0, 3.55, FACE + 2);
    box(p.wall, at, '#5c5a52', 9, 0.14, 4.6, 0, 0.05, FACE + 2.2);
    for (const s of [-1, 1]) {
      box(p.steel, at, '#3c4441', 0.2, 3.4, 0.2, s * 3.8, 1.75, FACE + 3.6);
      box(p.steel, at, '#59625e', 0.07, PORCH.high, 1.9, s * (PORCH.half + 0.1), PORCH.high / 2, FACE + 1);
    }
    // Dishes on the roof, and the pipes that go from it to the mast.
    for (const [x, size, turn] of [[-11, 1.7, 0.4], [-6.6, 1.15, -0.3], [12.5, 1.4, 0.7]] as const) {
      const dish = new THREE.SphereGeometry(size, 20, 8, 0, Math.PI * 2, 0, 0.95).rotateX(-1.9).rotateY(turn).translate(x, H + 1.5 + size * 0.4, FACE - 4);
      const c = new THREE.Color('#b9b8ae'), n = dish.attributes.position!.count, list = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) c.toArray(list, i * 3);
      dish.setAttribute('color', new THREE.BufferAttribute(list, 3));
      p.wall.push(dish);
      box(p.steel, at, dark, 0.18, 1.8, 0.18, x, H + 0.9, FACE - 4);
    }
    // The fence along the road, its gate open, and two lamp posts.
    for (const s of [-1, 1]) {
      for (let x = 4.4; x < 26; x += 2.4) box(p.steel, at, '#4b5350', 0.09, 2.4, 0.09, s * x, 1.2, 15);
      for (const y of [0.4, 1.4, 2.35]) box(p.steel, at, '#4b5350', 22, 0.05, 0.05, s * 15.2, y, 15);
    }
    for (const [x, z, k] of [[-13, -9, 1], [14, -3, -1]] as const) {
      box(p.steel, at, '#39413e', 0.16, 7, 0.16, x, 3.5, z);
      box(p.steel, at, '#39413e', 1.7, 0.1, 0.14, x + k * 0.8, 6.95, z);
      box(p.lit, at, '#ffe0a8', 0.6, 0.07, 0.24, x + k * 1.5, 6.86, z);
    }
    return mergeParts(p);
  }, []);
}

/** The red lights up the mast. All blink together, slowly. */
const red = new THREE.MeshBasicMaterial({ toneMapped: false, fog: false });

/**
 * The mast: three legs braced all the way up, in dull red and white, the transmitter house near the top, and the wires that
 * hold it. Coloured when it is built as its own lamps would light it, so it needs no lights and the night's haze does not
 * hide it: bright at the foot, dark above, red round each lamp.
 */
function Mast() {
  const { geometry, wires, lamps } = useMemo(() => {
    const out: THREE.BufferGeometry[] = [], wire: THREE.BufferGeometry[] = [], { x, z, high, wide } = MAST, steps = 16;
    const leg = (k: number, y: number) => {
      const a = (k / 3) * Math.PI * 2 + 0.5, w = wide + (0.6 - wide) * Math.pow(y / high, 0.8);
      return v3(x + Math.cos(a) * w, y, z + Math.sin(a) * w);
    };
    for (let i = 0; i < steps; i++) {
      const y0 = (i / steps) * high, y1 = ((i + 1) / steps) * high, color = i % 2 ? '#b4b2a8' : '#8a3126';
      for (let k = 0; k < 3; k++) {
        beam(out, color, 0.42, leg(k, y0), leg(k, y1));
        beam(out, color, 0.16, leg(k, y0), leg((k + 1) % 3, y1));
        beam(out, color, 0.16, leg((k + 1) % 3, y0), leg(k, y1));
        beam(out, color, 0.18, leg(k, y1), leg((k + 1) % 3, y1));
      }
      box(out, new THREE.Matrix4(), '#3f4744', 0.34, high / steps, 0.12, x, (y0 + y1) / 2, z);   // the feeder lines and ladder, up the middle
    }
    const at = new THREE.Matrix4();
    box(out, at, '#59625f', 4.2, 3, 4.2, x, high - 9, z);
    box(out, at, '#3b4341', 5.4, 0.3, 5.4, x, high - 10.6, z);
    for (const [y, w] of [[high - 18, 3.2], [high - 26, 3.8]] as const) for (const s of [-1, 1]) box(out, at, '#8d8f88', 0.5, 2.6, 0.5, x + s * w * 0.6, y, z + 1);
    box(out, at, '#a7a9a2', 0.2, 9, 0.2, x, high + 4.5, z);
    const lamps = [v3(x, high + 9.1, z), ...[0.32, 0.62, 0.9].flatMap(f => [0, 1, 2].map(k => leg(k, f * high)))];
    const g = mergeGeometries(out)!;
    for (const q of out) q.dispose();
    const pos = g.getAttribute('position'), col = g.getAttribute('color'), p = v3(0, 0, 0);
    for (let i = 0; i < pos.count; i++) {
      p.fromBufferAttribute(pos, i);
      // The yard's lamps on its foot, then only the sky.
      const low = 0.05 + 0.34 * Math.exp(-p.y / 11), glow = lamps.reduce((s, l) => s + 0.9 / (1 + (l.distanceToSquared(p)) / 2.2), 0);
      col.setXYZ(i, col.getX(i) * low * 1.1 + glow * 0.5, col.getY(i) * low * 1.0 + glow * 0.05, col.getZ(i) * low * 0.95 + 0.012 + glow * 0.03);
    }
    g.deleteAttribute('normal');
    for (const [dx, dz] of [[-34, 10], [30, 6], [4, -34]] as const) for (const f of [0.55, 0.9]) beam(wire, '#1d2426', 0.07, v3(x, f * high, z), v3(x + dx, 0, z + dz));
    return { geometry: g, wires: mergeGeometries(wire)!, lamps };
  }, []);
  const dot = useMemo(() => new THREE.SphereGeometry(0.34, 12, 8), []);
  const at = useMemo(() => lamps.map(l => new THREE.Matrix4().makeTranslation(l.x, l.y, l.z)), [lamps]);
  // A soft glow round each lamp. The yard is always seen from the front, so they need not turn to the camera.
  const halo = useMemo(() => lamps.map((l, i) => new THREE.Matrix4().makeScale(i ? 5 : 9, i ? 5 : 9, 1).setPosition(l.x, l.y, l.z + 1)), [lamps]);
  const glow = useMemo(() => new THREE.MeshBasicMaterial({ map: softDot(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, toneMapped: false }), []);
  const square = useMemo(() => new THREE.PlaneGeometry(1, 1), []);
  useFrame(() => {
    const k = stage.time % 2.4 < 1.3 ? 1 : 0.12;
    red.color.setRGB(7 * k, 0.5 * k, 0.3 * k);
    glow.color.setRGB(0.5 * k, 0.05 * k, 0.03 * k);
  });
  return (
    <>
      <mesh geometry={geometry}><meshBasicMaterial vertexColors fog={false} /></mesh>
      <mesh geometry={wires}><meshBasicMaterial vertexColors fog={false} /></mesh>
      <Instances geometry={dot} matrices={at} material={red} />
      <Instances geometry={square} matrices={halo} material={glow} />
    </>
  );
}

/** Pines all round, black against the sky. */
function Pines({ count }: { count: number }) {
  const matrices = useMemo(() => {
    const r = seeded(41), out: THREE.Matrix4[] = [];
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + r() * 0.1, d = 34 + r() * 22, x = Math.cos(a) * d * 1.05, z = -18 + Math.sin(a) * d, h = 8 + r() * 8;
      if (z > 10 && Math.abs(x) < 7) continue;
      out.push(new THREE.Matrix4().makeScale(h * 0.3, h, h * 0.3).setPosition(x, 0, z));
    }
    return out;
  }, [count]);
  const pine = useMemo(() => mergeGeometries([0, 1, 2].map(k => new THREE.ConeGeometry(0.62 - k * 0.16, 0.5, 8, 1, true).translate(0, 0.32 + k * 0.23, 0)))!, []);
  return <Instances geometry={pine} matrices={matrices}><meshBasicMaterial color="#05090a" fog={false} /></Instances>;
}

// Left by the night shift, and by the people from the Office.
const CARS: Spot[] = [[-12.6, -13.5, 0.2], [-9.2, -14.2, 0.15], [12.8, -13, -0.3]];

export function TowerYard({ quality }: { quality: Quality }) {
  const parts = useBuilding();
  const concrete = useSurface('dirty_concrete', 0.22, 0.22);
  const lit = useMemo(() => new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, color: new THREE.Color(1.25, 1.2, 1.1) }), []);
  const name = useMemo(() => signTexture([{ text: 'HALVORSEN SIGNAL COMPANY', size: 100, color: '#fff1d0' }], 1600, 140, '#23302b'), []);
  return (
    <>
      <mesh rotation-x={-Math.PI / 2} position={[0, -0.03, -20]}><planeGeometry args={[130, 110]} /><meshStandardMaterial color="#171d17" roughness={1} /></mesh>
      <Patch surface="asphalt_02" x={0} z={-2} width={34} depth={44} repeat={[7, 9]} color="#8b8c88" />
      <mesh geometry={parts.wall} receiveShadow><meshStandardMaterial {...concrete} vertexColors roughness={0.95} /></mesh>
      <mesh geometry={parts.steel}><meshStandardMaterial vertexColors roughness={0.6} metalness={0.25} /></mesh>
      <mesh geometry={parts.lit} material={lit} />
      <Plate map={name} at={[0, 4.12, FACE + 4.02]} size={[7.6, 0.66]} glow={1.1} />
      <Inside />
      <Mast />
      <Pines count={quality === 'low' ? 90 : 170} />
      <Props file="/models/car.glb" spots={CARS} />
    </>
  );
}
