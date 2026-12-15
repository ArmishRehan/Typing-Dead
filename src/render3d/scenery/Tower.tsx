import { useFrame, useThree } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { inMenus, useGame, type Quality } from '../../game/store';
import { live } from '../../story/live';
import { box, Instances, signTexture, useSurface, worldUv } from '../kit';
import { seeded, stage } from '../shared';
import { ControlRoom } from './ControlRoom';
import { TowerYard } from './TowerYard';

/*
 * Level 10: Halvorsen's tower. Three places, one shown at a time:
 *   the yard (TowerYard.tsx), outside at the foot of the mast, only in story scenes;
 *   the transmitter hall (here), where the waves are fought: Rook stands just inside the front doors, which are open
 *     behind him (what comes from behind comes in through them), between two rows of humming transmitter cabinets;
 *   the control room (ControlRoom.tsx), with the studio behind its glass, where the Announcer is.
 * All three share one set of lamps (Rig): how many lights there are never changes, so no shader is ever built again when
 * one place gives way to another. Boxes and tubes merged by material, as in the subway.
 */

const WALL = 11;          // the side walls; the zombies' field stays inside ±9
const HIGH = 7;           // the ceiling
const FAR = -25;          // the wall with the studio's doors
const FRONT = 5.2;        // the wall with the front doors, behind Rook
const RISE = 5.6;         // where the copper feeders go up through the roof
const DOOR = { half: 2.7, high: 3.1 };

export type TowerPlace = 'hall' | 'room' | 'yard';

/** Which of the three is on screen: the control room once the boss is up, or wherever a story shot is set. */
export function towerPlace(): TowerPlace {
  const { engine, phase } = useGame.getState();
  if (phase === 'scene') return live.room === 'boss' ? 'room' : live.room === 'yard' ? 'yard' : 'hall';
  return engine.boss && !inMenus(phase) ? 'room' : 'hall';
}

/** A round pipe between two points along one axis, coloured like `box`. */
export function tube(out: THREE.BufferGeometry[], color: string, r: number, length: number, x: number, y: number, z: number, along: 'x' | 'y' | 'z', sides = 10) {
  const g = new THREE.CylinderGeometry(r, r, length, sides, 1);
  if (along === 'x') g.rotateZ(Math.PI / 2); else if (along === 'z') g.rotateX(Math.PI / 2);
  g.translate(x, y, z);
  const c = new THREE.Color(color), n = g.attributes.position!.count, list = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(list, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(list, 3));
  out.push(g);
}

export function mergeParts<K extends string>(p: Record<K, THREE.BufferGeometry[]>): Record<K, THREE.BufferGeometry> {
  return Object.fromEntries(Object.entries(p).map(([k, list]) => {
    const parts = list as THREE.BufferGeometry[], g = mergeGeometries(parts)!;
    for (const x of parts) x.dispose();
    return [k, worldUv(g)];
  })) as Record<K, THREE.BufferGeometry>;
}

/** Something painted on a canvas. */
export function painted(w: number, h: number, fill: (g: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  fill(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/* ----- the transmitter hall ----- */

/** Each transmitter cabinet: how wide, high and deep, and where its front is. */
const CAB = { w: 1.62, h: 2.75, d: 1.15, front: WALL - 1.2 };
const cabs = () => {
  const out: [side: number, z: number][] = [];
  for (const s of [-1, 1]) for (let z = 1.6; z > FAR + 1.4; z -= 1.74) out.push([s, z]);
  return out;
};

function useHall() {
  return useMemo(() => {
    const p: Record<'wall' | 'cabinet' | 'steel' | 'copper' | 'wood', THREE.BufferGeometry[]> = { wall: [], cabinet: [], steel: [], copper: [], wood: [] };
    const at = new THREE.Matrix4(), length = FRONT - FAR, mid = (FRONT + FAR) / 2;
    const low = '#3f4a43', plaster = '#8f8c7a', edge = '#2c332e';
    // The side walls, painted green to shoulder height, and the far wall round the studio's doors.
    for (const s of [-1, 1]) {
      box(p.wall, at, low, 0.2, 1.5, length, s * (WALL + 0.1), 0.75, mid);
      box(p.wall, at, plaster, 0.2, HIGH - 1.5, length, s * (WALL + 0.1), 1.5 + (HIGH - 1.5) / 2, mid);
      for (let z = FRONT - 2.6; z > FAR; z -= 5.2) box(p.wall, at, '#7c7968', 0.5, HIGH, 0.7, s * (WALL - 0.05), HIGH / 2, z);
    }
    box(p.wall, at, low, WALL * 2, 1.5, 0.2, 0, 0.75, FAR - 0.1);
    box(p.wall, at, plaster, WALL * 2, HIGH - 1.5, 0.2, 0, 1.5 + (HIGH - 1.5) / 2, FAR - 0.1);
    box(p.wall, at, '#4d4c44', WALL * 2 + 0.4, 0.2, length, 0, HIGH + 0.1, mid);
    // The front wall, with the doors Rook came in by standing open.
    for (const s of [-1, 1]) {
      const w = WALL - DOOR.half;
      box(p.wall, at, low, w, 1.5, 0.3, s * (DOOR.half + w / 2), 0.75, FRONT + 0.15);
      box(p.wall, at, plaster, w, HIGH - 1.5, 0.3, s * (DOOR.half + w / 2), 1.5 + (HIGH - 1.5) / 2, FRONT + 0.15);
      box(p.steel, at, '#59625e', 0.16, DOOR.high, 0.4, s * (DOOR.half - 0.08), DOOR.high / 2, FRONT + 0.1);
      // Each leaf folded back outside.
      const leaf = new THREE.Matrix4().makeRotationY(s * 1.35).premultiply(new THREE.Matrix4().makeTranslation(s * (DOOR.half - 0.1), 0, FRONT + 0.3));
      for (const y of [0.1, 1.05, DOOR.high - 0.12]) box(p.steel, leaf, '#59625e', 2.3, 0.16, 0.06, -s * 1.15, y, 0);
      for (const x of [0.06, 2.24]) box(p.steel, leaf, '#59625e', 0.12, DOOR.high, 0.06, -s * x, DOOR.high / 2, 0);
    }
    box(p.wall, at, plaster, DOOR.half * 2, HIGH - DOOR.high, 0.3, 0, (HIGH + DOOR.high) / 2, FRONT + 0.15);
    box(p.steel, at, '#59625e', DOOR.half * 2, 0.16, 0.4, 0, DOOR.high, FRONT + 0.1);

    // The cabinets: a plinth, the body, a vented top, and a pipe from each up to the line overhead.
    for (const [s, z] of cabs()) {
      const x = s * (CAB.front + CAB.d / 2);
      box(p.steel, at, '#1d2321', CAB.d - 0.1, 0.14, CAB.w, x, 0.07, z);
      box(p.cabinet, at, '#5c7a70', CAB.d, CAB.h - 0.14, CAB.w, x, 0.14 + (CAB.h - 0.14) / 2, z);
      box(p.cabinet, at, '#4a655c', CAB.d - 0.25, 0.22, CAB.w - 0.3, x, CAB.h + 0.11, z);
      tube(p.copper, '#b4703c', 0.055, 0.95, x - s * 0.1, CAB.h + 0.6, z, 'y', 8);
    }
    // Over them, the feeder lines down the whole hall to the mast: copper pipes, on brackets, and a tray of cables.
    for (const s of [-1, 1]) {
      const x = s * (CAB.front + CAB.d / 2);
      tube(p.copper, '#c07a42', 0.13, length - 1, x - s * 0.1, CAB.h + 1.08, mid, 'z', 14);
      tube(p.copper, '#a5652f', 0.075, length - 1, x + s * 0.28, CAB.h + 1.3, mid, 'z', 10);
      box(p.steel, at, '#2b322f', 0.55, 0.08, length - 1, x - s * 0.1, CAB.h + 1.75, mid);
      for (let z = FRONT - 1.8; z > FAR + 0.5; z -= 2.6) box(p.steel, at, '#39423f', 1, 0.06, 0.08, x + s * 0.1, CAB.h + 0.92, z);
    }
    // The two lines meet over the studio's doors and go up through the roof.
    for (const s of [-1, 1]) {
      tube(p.copper, '#c07a42', 0.13, CAB.front + 0.3 - RISE, s * (RISE + (CAB.front + 0.3 - RISE) / 2), CAB.h + 1.08, FAR + 0.6, 'x', 14);
      tube(p.copper, '#c07a42', 0.13, HIGH - CAB.h - 1.08, s * RISE, (HIGH + CAB.h + 1.08) / 2, FAR + 0.6, 'y', 14);
      for (const y of [4.6, 5.6]) tube(p.wall, '#cfd2c4', 0.24, 0.12, s * RISE, y, FAR + 0.6, 'y', 14);
    }
    // Roof trusses.
    for (let z = FRONT - 2.4; z > FAR + 1; z -= 4.6) {
      for (const y of [HIGH - 0.12, HIGH - 0.95]) box(p.steel, at, edge, WALL * 2, 0.12, 0.14, 0, y, z);
      for (let x = -WALL + 0.9; x < WALL - 0.5; x += 1.8) for (const k of [-1, 1]) box(p.steel, at, edge, 0.08, 1.2, 0.08, x + k * 0.45, HIGH - 0.53, z, 0, k * 0.78);
    }
    // The studio's doors: two steel leaves with a round window each.
    box(p.steel, at, '#2d3633', 3.5, 2.95, 0.22, 0, 1.47, FAR + 0.02);
    for (const s of [-1, 1]) {
      box(p.cabinet, at, '#6b3a31', 1.55, 2.7, 0.1, s * 0.79, 1.36, FAR + 0.13);
      box(p.steel, at, '#8f9790', 0.08, 0.7, 0.07, s * 0.14, 1.2, FAR + 0.22);
      box(p.steel, at, '#8f9790', 1.4, 0.28, 0.02, s * 0.79, 0.2, FAR + 0.19);
      tube(p.steel, '#8f9790', 0.27, 0.04, s * 0.79, 1.95, FAR + 0.18, 'z', 24);
    }
    // The front desk, to Rook's right, and what is on it.
    box(p.wood, at, '#6d4f36', 3.4, 1.02, 0.12, 7, 0.51, 1.15);
    box(p.wood, at, '#6d4f36', 0.12, 1.02, 1.1, 5.36, 0.51, 1.7);
    box(p.wood, at, '#8a6848', 3.7, 0.06, 0.95, 7, 1.05, 1.5);
    box(p.steel, at, '#171a19', 0.28, 0.08, 0.24, 8.1, 1.12, 1.35);   // a telephone, off the hook
    box(p.steel, at, '#171a19', 0.24, 0.05, 0.07, 7.72, 1.1, 1.62);
    box(p.steel, at, '#2a302d', 0.34, 0.02, 0.22, 6.45, 1.09, 1.72);   // the holder the notice stands in
    for (const [x, z] of [[4.6, 3.9], [3.9, 4.1]] as const) {          // chairs for people waiting
      box(p.wood, at, '#59402c', 0.5, 0.06, 0.5, x, 0.46, z);
      box(p.wood, at, '#59402c', 0.5, 0.5, 0.05, x, 0.76, z + 0.24);
      for (const dx of [-0.2, 0.2]) for (const dz of [-0.2, 0.2]) box(p.steel, at, '#1f2422', 0.04, 0.45, 0.04, x + dx, 0.22, z + dz);
    }
    // Outside the front doors: the step, the porch roof on two posts, the path to the gate.
    box(p.wall, at, '#5a5850', 9, 0.1, 5, 0, -0.04, FRONT + 2.8);
    box(p.wall, at, '#3d3c37', 7, 0.06, 12, 0, -0.04, FRONT + 11);
    box(p.wall, at, '#57554c', 8, 0.25, 3.4, 0, 3.5, FRONT + 2);
    for (const s of [-1, 1]) box(p.steel, at, '#3a423f', 0.18, 3.4, 0.18, s * 3.5, 1.7, FRONT + 3.4);
    return mergeParts(p);
  }, []);
}

/**
 * The front of a transmitter cabinet, painted: two meters, a row of lamps, a name plate, and the window its valves glow
 * in. `lit` is the same picture with only what gives off light.
 */
function cabinetFront(seed: number, lit: boolean): THREE.CanvasTexture {
  return painted(256, 440, g => {
    const r = seeded(seed);
    g.fillStyle = lit ? '#000' : '#5c7a70'; g.fillRect(0, 0, 256, 440);
    if (!lit) {
      g.strokeStyle = '#33463f'; g.lineWidth = 4; g.strokeRect(5, 5, 246, 430);
      g.strokeRect(14, 150, 228, 152);
      g.fillStyle = '#46605660'; for (let y = 330; y < 420; y += 12) { g.fillStyle = '#31433c'; g.fillRect(40, y, 176, 5); }
      for (let i = 0; i < 70; i++) { g.fillStyle = `rgba(20,26,22,${r() * 0.16})`; g.fillRect(r() * 256, r() * 440, 2 + r() * 14, 1 + r() * 3); }
      g.fillStyle = '#c8c4ac'; g.fillRect(88, 20, 80, 14); g.fillStyle = '#2b2c26'; g.font = '700 11px Arial'; g.textAlign = 'center'; g.fillText(`TX ${10 + Math.floor(r() * 80)}`, 128, 31);
    }
    // Meters.
    for (const x of [72, 184]) {
      g.fillStyle = lit ? '#4a3a1a' : '#e2d7b2'; g.beginPath(); g.roundRect(x - 40, 46, 80, 56, 6); g.fill();
      if (!lit) {
        g.strokeStyle = '#23241f'; g.lineWidth = 5; g.stroke();
        g.lineWidth = 2; g.beginPath(); g.arc(x, 104, 40, Math.PI * 1.22, Math.PI * 1.78); g.stroke();
        const a = Math.PI * (1.3 + r() * 0.4); g.strokeStyle = '#a3271c'; g.lineWidth = 3; g.beginPath(); g.moveTo(x, 100); g.lineTo(x + Math.cos(a) * 42, 100 + Math.sin(a) * 42); g.stroke();
      }
    }
    // Lamps: mostly green, some amber, one red.
    for (let i = 0; i < 9; i++) {
      const c = r(), on = r() < 0.8, color = c < 0.62 ? '#62e07a' : c < 0.9 ? '#ffb43a' : '#ff4a32';
      g.fillStyle = on ? color : lit ? '#000' : '#26322d';
      g.beginPath(); g.arc(32 + i * 24, 126, 6, 0, 7); g.fill();
    }
    // The valves behind their window.
    g.fillStyle = lit ? '#1c0c04' : '#140d09'; g.fillRect(24, 160, 208, 132);
    for (let i = 0; i < 3; i++) {
      const x = 62 + i * 66, k = 0.75 + r() * 0.25;
      const glow = g.createRadialGradient(x, 232, 3, x, 232, 46);
      glow.addColorStop(0, `rgba(255,${150 * k | 0},60,${k})`); glow.addColorStop(0.45, `rgba(226,86,22,${0.55 * k})`); glow.addColorStop(1, 'rgba(80,20,4,0)');
      g.fillStyle = glow; g.fillRect(x - 46, 170, 92, 120);
      g.strokeStyle = lit ? 'rgba(255,170,90,.35)' : 'rgba(210,190,170,.4)'; g.lineWidth = 2;
      g.beginPath(); g.roundRect(x - 17, 178, 34, 92, 15); g.stroke();
      g.fillStyle = lit ? '#ffcf8a' : '#ffdba6'; g.fillRect(x - 2, 206, 4, 48);
    }
    if (!lit) { g.fillStyle = 'rgba(190,210,205,.07)'; g.beginPath(); g.moveTo(40, 160); g.lineTo(96, 160); g.lineTo(60, 292); g.lineTo(24, 292); g.fill(); }
  });
}

/** Every cabinet's front, in two kinds. Their valves breathe with what they send. */
function Fronts() {
  const { shape, sets } = useMemo(() => {
    const shape = new THREE.PlaneGeometry(CAB.w - 0.08, CAB.h - 0.2);
    const sets = [7, 23].map((seed, k) => ({
      matrices: cabs().filter((_, i) => i % 2 === k).map(([s, z]) => new THREE.Matrix4().makeRotationY(-s * Math.PI / 2).setPosition(s * (CAB.front - 0.012), 0.14 + (CAB.h - 0.14) / 2, z)),
      material: new THREE.MeshStandardMaterial({ map: cabinetFront(seed, false), emissiveMap: cabinetFront(seed, true), emissive: '#ffffff', emissiveIntensity: 1.4, roughness: 0.6 }),
    }));
    return { shape, sets };
  }, []);
  useFrame(() => {
    const quiet = live.control === 'dead' || live.control === 'kai' ? 0.25 : 1;
    sets.forEach((s, i) => { s.material.emissiveIntensity = (1.45 + Math.sin(stage.time * 2.2 + i * 2) * 0.2) * quiet; });
  });
  return <>{sets.map((s, i) => <Instances key={i} geometry={shape} matrices={s.matrices} material={s.material} />)}</>;
}

/** Lamps on rods from the roof, in two rows. A few are dead. */
function HangingLamps() {
  const { on, off } = useMemo(() => {
    const on: THREE.Matrix4[] = [], off: THREE.Matrix4[] = [], r = seeded(5);
    for (let z = FRONT - 2.4; z > FAR + 1; z -= 4.6) for (const x of [-5, 5]) (r() < 0.3 ? off : on).push(new THREE.Matrix4().makeTranslation(x, HIGH - 1.75, z));
    return { on, off };
  }, []);
  const shade = useMemo(() => new THREE.ConeGeometry(0.42, 0.34, 20, 1, true), []);
  const rod = useMemo(() => new THREE.CylinderGeometry(0.02, 0.02, 1.4, 6).translate(0, 0.85, 0), []);
  const bulb = useMemo(() => new THREE.CircleGeometry(0.34, 20).rotateX(Math.PI / 2).translate(0, -0.13, 0), []);
  const all = useMemo(() => [...on, ...off], [on, off]);
  return (
    <>
      <Instances geometry={shade} matrices={all}><meshStandardMaterial color="#2e4a40" roughness={0.5} side={THREE.DoubleSide} /></Instances>
      <Instances geometry={rod} matrices={all}><meshStandardMaterial color="#1c211f" roughness={0.8} /></Instances>
      <Instances geometry={bulb} matrices={on}><meshBasicMaterial color={[2.1, 1.65, 1.05]} toneMapped={false} /></Instances>
    </>
  );
}

/** A flat painted thing that can be read: lit a little from within. */
export function Plate({ map, at, size, turn = 0, tilt = 0, glow = 0.2 }: { map: THREE.Texture; at: [number, number, number]; size: [number, number]; turn?: number; tilt?: number; glow?: number }) {
  const material = useMemo(() => new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: '#ffffff', emissiveIntensity: glow, roughness: 0.85 }), [map, glow]);
  return <mesh position={at} rotation={[tilt, turn, 0, 'YXZ']} material={material}><planeGeometry args={size} /></mesh>;
}

/** The "ON AIR" sign: dark until nine. One over the studio's doors, one in the control room. */
export const onAir = new THREE.MeshBasicMaterial({ toneMapped: false });
export function OnAir({ at, size }: { at: [number, number, number]; size: [number, number] }) {
  useMemo(() => { onAir.map ??= signTexture([{ text: 'ON AIR', size: 120, color: '#ffffff' }], 512, 170, '#a51710'); }, []);
  return (
    <>
      <mesh position={[at[0], at[1], at[2] - 0.07]}><boxGeometry args={[size[0] + 0.14, size[1] + 0.14, 0.12]} /><meshStandardMaterial color="#191c1b" roughness={0.6} /></mesh>
      <mesh position={at} material={onAir}><planeGeometry args={size} /></mesh>
    </>
  );
}

/** What stands on the front desk: the Office's notice, and a calendar with the day of the broadcast ringed. */
export const DESK = { notice: [6.45, 1.36, 1.74] as [number, number, number], calendar: [7.25, 1.24, 1.66] as [number, number, number] };
function DeskPapers() {
  const { notice, calendar } = useMemo(() => ({
    notice: painted(640, 800, g => {
      g.fillStyle = '#e9e3d0'; g.fillRect(0, 0, 640, 800);
      g.strokeStyle = '#2a2d33'; g.lineWidth = 6; g.strokeRect(24, 24, 592, 752);
      g.textAlign = 'center'; g.fillStyle = '#22252b';
      g.font = '700 38px Arial'; g.fillText('STATE CONTINUITY OFFICE', 320, 104);
      g.fillRect(90, 128, 460, 4);
      g.font = '700 92px Arial'; g.fillText('KEEP HIM', 320, 270); g.fillText('ON AIR', 320, 380);
      g.fillStyle = '#9c2318'; g.font = '700 58px Arial'; g.fillText('DAY AND NIGHT', 320, 500); g.fillText('DO NOT INTERRUPT', 320, 572);
      g.fillStyle = '#22252b'; g.font = '30px Arial'; g.fillText('Please keep the studio doors closed.', 320, 690);
    }),
    calendar: painted(420, 360, g => {
      g.fillStyle = '#efeada'; g.fillRect(0, 0, 420, 360);
      g.fillStyle = '#4b6a60'; g.fillRect(0, 0, 420, 62);
      g.fillStyle = '#f2eee0'; g.font = '700 34px Arial'; g.textAlign = 'center'; g.fillText('HALVORSEN SIGNAL', 210, 43);
      g.fillStyle = '#2a2c2a'; g.font = '700 22px Arial';
      'SMTWTFS'.split('').forEach((d, i) => g.fillText(d, 42 + i * 56, 96));
      g.font = '26px Arial';
      for (let i = 0; i < 30; i++) g.fillText(String(i + 1), 42 + (i % 7) * 56, 140 + Math.floor(i / 7) * 46);
      g.strokeStyle = '#b3241b'; g.lineWidth = 5;
      for (const row of [1]) { g.beginPath(); g.ellipse(42, 131 + row * 46, 24, 20, -0.15, 0, 7); g.stroke(); }
      g.beginPath(); g.moveTo(22, 197); g.lineTo(62, 158); g.stroke();   // last Sunday, crossed off
    }),
  }), []);
  return (
    <>
      <Plate map={notice} at={DESK.notice} size={[0.42, 0.525]} tilt={-0.12} glow={0.22} />
      <Plate map={calendar} at={DESK.calendar} size={[0.36, 0.31]} tilt={-0.2} turn={-0.12} glow={0.22} />
    </>
  );
}

/** The night through the front doors, behind Rook: the gate, the pines, a lamp over the road. Painted. */
function Outside() {
  const map = useMemo(() => painted(512, 256, g => {
    const sky = g.createLinearGradient(0, 0, 0, 170);
    sky.addColorStop(0, '#0a1220'); sky.addColorStop(1, '#22344a');
    g.fillStyle = sky; g.fillRect(0, 0, 512, 256);
    g.fillStyle = '#070b0d';
    const r = seeded(3);
    for (let x = -8; x < 520; x += 13) { const h = 46 + r() * 50; g.beginPath(); g.moveTo(x - 13, 176); g.lineTo(x, 176 - h); g.lineTo(x + 13, 176); g.fill(); }
    const ground = g.createLinearGradient(0, 170, 0, 256); ground.addColorStop(0, '#171d20'); ground.addColorStop(1, '#2b2e2d');
    g.fillStyle = ground; g.fillRect(0, 170, 512, 86);
    const pool = g.createRadialGradient(256, 190, 4, 256, 190, 120); pool.addColorStop(0, 'rgba(255,196,120,.4)'); pool.addColorStop(1, 'rgba(255,180,90,0)');
    g.fillStyle = pool; g.fillRect(100, 100, 312, 150);
    g.fillStyle = '#05080a'; for (let x = 40; x < 480; x += 9) if (x < 205 || x > 307) g.fillRect(x, 146, 2, 42);
    g.fillRect(40, 146, 165, 3); g.fillRect(307, 146, 168, 3); g.fillRect(200, 132, 8, 58); g.fillRect(304, 132, 8, 58);
  }), []);
  return <mesh position={[0, 4, FRONT + 17]} rotation-y={Math.PI}><planeGeometry args={[34, 14]} /><meshBasicMaterial map={map} fog={false} color={[0.8, 0.8, 0.8]} /></mesh>;
}

function TransmitterHall() {
  const parts = useHall();
  const concrete = useSurface('dirty_concrete', 0.3, 0.3), floor = useSurface('dirty_concrete', 7, 10);
  const name = useMemo(() => signTexture([{ text: 'HALVORSEN SIGNAL COMPANY', size: 84, color: '#d9d2b8' }, { text: 'THE VOICE OF THE COUNTY', size: 40, color: '#a9a48e' }], 1400, 190, '#2b342f'), []);
  const studio = useMemo(() => signTexture([{ text: 'CONTROL ROOM · STUDIO', size: 70, color: '#e6e0cb' }], 1024, 130, '#232a27'), []);
  return (
    <>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0, (FRONT + FAR) / 2]} receiveShadow>
        <planeGeometry args={[WALL * 2, FRONT - FAR]} />
        <meshStandardMaterial {...floor} color="#8b8f86" roughness={0.5} envMapIntensity={0.35} />
      </mesh>
      {[-1, 1].map(s => <mesh key={s} rotation-x={-Math.PI / 2} position={[s * 9.25, 0.006, (FRONT + FAR) / 2]}><planeGeometry args={[0.12, FRONT - FAR]} /><meshStandardMaterial color="#b08a2a" roughness={0.8} /></mesh>)}
      <mesh geometry={parts.wall} receiveShadow><meshStandardMaterial {...concrete} vertexColors roughness={0.95} /></mesh>
      <mesh geometry={parts.cabinet} castShadow receiveShadow><meshStandardMaterial vertexColors roughness={0.5} metalness={0.25} /></mesh>
      <mesh geometry={parts.steel} receiveShadow><meshStandardMaterial vertexColors roughness={0.6} metalness={0.3} /></mesh>
      <mesh geometry={parts.copper}><meshStandardMaterial vertexColors roughness={0.35} metalness={0.65} /></mesh>
      <mesh geometry={parts.wood} receiveShadow><meshStandardMaterial vertexColors roughness={0.7} /></mesh>
      <Fronts />
      <HangingLamps />
      <Plate map={name} at={[0, 5.95, FAR + 0.03]} size={[8.6, 1.17]} glow={0.35} />
      <Plate map={studio} at={[0, 3.2, FAR + 0.16]} size={[2.9, 0.37]} glow={0.4} />
      <OnAir at={[0, 3.95, FAR + 0.2]} size={[1.9, 0.63]} />
      <DeskPapers />
      <Outside />
    </>
  );
}

/* ----- the lamps ----- */

type Lamp = [x: number, y: number, z: number, color: string, power: number, reach: number, decay: number];
/** The same six lamps wherever Rook is: moved, coloured and turned up or down, never added or taken away. */
const RIG: Record<TowerPlace, Lamp[]> = {
  hall: [
    [-4, 4.9, -2.5, '#ffd9a0', 30, 17, 1.35],
    [4.5, 4.9, -8.8, '#ffd9a0', 34, 18, 1.35],
    [-4, 4.9, -15.6, '#ffd9a0', 32, 17, 1.35],
    [0, 4.6, FAR + 3.6, '#ffcfa0', 22, 13, 1.35],
    [7.2, 2.5, 2.3, '#ffe0b0', 5, 5, 1.5],
    [0, 3.1, FRONT + 4, '#a9c6e6', 9, 13, 1.2],
  ],
  room: [
    [1.3, 5.75, -17.75, '#ffe6c2', 15, 9, 1.2],       // the studio, behind the glass: the brightest thing in the room
    [0, 5.6, -15, '#ffd2a0', 5, 8, 1.4],             // its light, falling on those below
    [-6, 5.9, -8.5, '#b5d6cf', 34, 18, 1.35],
    [6, 5.9, -8.5, '#b5d6cf', 34, 18, 1.35],
    [6.6, 2.5, 1.5, '#ffd9a4', 8, 6, 1.5],       // over the desk
    [-8, 4.7, -14.6, '#ff5a3c', 4, 6, 1.5],        // the county board
  ],
  yard: [
    [0, 5.2, -15.5, '#ffd29a', 60, 24, 1.3],       // the porch
    [-11.5, 6.6, -9, '#ffc98a', 70, 26, 1.35],     // the lamps in the yard
    [12.5, 6.6, -5, '#ffc98a', 70, 26, 1.35],
    [2, 9, -34, '#ff3a26', 36, 26, 1.25],          // the mast's red light on the roof
    [-18, 24, 16, '#8fb0d8', 0.55, 0, 0],          // the moon
    [0, 3, -27, '#ffe0b0', 12, 9, 1.4],
  ],
};

/** How thick the air is: the yard is seen from far off. */
const AIR: Record<TowerPlace, number> = { hall: 0.026, room: 0.02, yard: 0.011 };

function Rig() {
  const { scene } = useThree();
  const lamps = useRef<(THREE.PointLight | null)[]>([]), now = useRef<TowerPlace | null>(null);
  useFrame(() => {
    const place = towerPlace(), t = stage.time, fog = scene.fog as THREE.FogExp2 | null;
    if (fog) fog.density = AIR[place];
    if (now.current !== place) {
      now.current = place;
      RIG[place].forEach(([x, y, z, color, power, reach, decay], i) => {
        const l = lamps.current[i]!;
        l.position.set(x, y, z); l.color.set(color); l.intensity = power; l.distance = reach; l.decay = decay;
      });
    }
    // One lamp in the hall is on its way out, the board's glow goes with the board, and the mast's light blinks.
    if (place === 'hall') lamps.current[1]!.intensity = Math.sin(t * 31) > 0.6 && Math.sin(t * 1.3) > 0.8 ? 14 : 34;
    if (place === 'yard') lamps.current[3]!.intensity = t % 2.4 < 1.3 ? 36 : 3;
    if (place === 'room') {
      const c = live.control, dark = useGame.getState().phase === 'scene' && c === 'dead';
      lamps.current[5]!.intensity = dark ? 0.2 : c === 'kai' ? 6 : 4;
      lamps.current[5]!.color.set(c === 'kai' ? '#fff0d8' : '#ff5a3c');
    }
  });
  return <>{RIG.hall.map((_, i) => <pointLight key={i} ref={l => { lamps.current[i] = l; }} intensity={1} distance={10} decay={1.4} />)}</>;
}

export function Tower({ quality }: { quality: Quality }) {
  const hall = useRef<THREE.Group>(null), room = useRef<THREE.Group>(null), yard = useRef<THREE.Group>(null);
  useFrame(() => {
    const { engine, phase, ready } = useGame.getState(), place = towerPlace();
    // He has been on the air all week, until Rook stops him.
    const on = phase === 'scene' ? live.control !== 'dead' : !engine.bossDown;
    onAir.color.setScalar(on ? 2.3 + Math.sin(stage.time * 9) * 0.05 : 0.16);
    // All of it is drawn while the game loads, so every material is ready before it is needed.
    if (!ready) return;
    hall.current!.visible = place === 'hall';
    room.current!.visible = place === 'room';
    yard.current!.visible = place === 'yard';
  });
  return (
    <>
      <Rig />
      <group ref={hall}><TransmitterHall /></group>
      <group ref={room}><ControlRoom quality={quality} /></group>
      <group ref={yard}><TowerYard quality={quality} /></group>
    </>
  );
}
