import { useFrame, useThree } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { useGame, type Quality } from '../../game/store';
import { box, Ground, Instances, Patch, Props, signTexture, Trees, useSurface, worldUv, type Spot } from '../kit';
import { applyMaterials } from '../cheap';
import { atDesk, bake, hipsOf, PEOPLE_FILES } from '../people';
import { seeded, SETTINGS, stage, START_Z, warmUp } from '../shared';
import { softDot } from '../textures';

/*
 * Level 8: Camp Ardent, on the hill above Ardent Yard. Rook holds the sandbags in front of the command building; the
 * field is the parade ground, running down to the main gate at the far end, with rows of tents and parked trucks on
 * either side. Behind Rook is the command building, with the radio room inside (the after scene). Far beyond the gate,
 * across the river, the bridge's lamps and Halvorsen's tower with its red light.
 * Built from boxes merged by material, repeats instanced. The floodlights are not lights: glowing lamp heads, a halo, a
 * faint cone and a pool on the ground. Two lamps light the field (see FieldLights).
 */

export const GATE_Z = -24;          // the main gate, across the far end of the parade ground
const SIDE = 26;                    // the perimeter fence on each side
const BACK = 18;                    // and behind the command building
/** The command building: its front wall, facing the field, and its back. */
export const HQ = { front: 5.5, back: 13, left: -7.5, right: 7.5, high: 3.4 };
/** The radio room, in the building's right-hand end: its walls, the desk along the far wall, the operator's chair. */
export const RADIO = { left: 1.2, right: HQ.right - 0.2, front: HQ.front + 0.2, back: HQ.back - 0.2, desk: 6.55, chair: [5.75, 9.4] as const };
/** Across the river, far beyond the gate: the bridge, and Halvorsen's tower. */
export const TOWER = [-38, -95] as const;
const TOWER_HIGH = 52;

const flat = (x: number, z: number) => (Math.abs(x) < SIDE + 2 && z > GATE_Z - 6 && z < BACK + 2 ? 1 : 0);
// The camp itself, and a gap in the woods from the left guard tower out to the bridge and Halvorsen's tower, to see them by.
const view = (x: number, z: number) => { const out = GATE_Z - z; return out > -2 && x < -8.2 - out * 0.15 + 4 && x > -8.2 - out * 0.95 - 4; };
const keepOut = (x: number, z: number) => (Math.abs(x) < SIDE + 1.5 && z > GATE_Z - 9 && z < BACK + 1.5) || view(x, z);

type Part = 'concrete' | 'steel' | 'dark' | 'wood' | 'paint';

/** Everything that stands still and is not repeated: the gate, the towers, the command building and the radio room. */
function useCamp() {
  return useMemo(() => {
    const p: Record<Part, THREE.BufferGeometry[]> = { concrete: [], steel: [], dark: [], wood: [], paint: [] };
    const at = new THREE.Matrix4();

    // The main gate: two tall posts, a crossbar for the sign, the boom raised, a guard hut.
    for (const s of [-1, 1]) box(p.concrete, at, '#8b8a83', 0.7, 5, 0.7, s * 4.3, 2.5, GATE_Z);
    box(p.steel, at, '#3e423f', 9.3, 0.35, 0.35, 0, 4.75, GATE_Z);
    const boom = new THREE.Matrix4().makeTranslation(-3.6, 1.1, GATE_Z + 0.5).multiply(new THREE.Matrix4().makeRotationZ(1.22));
    for (let i = 0; i < 7; i++) box(p.paint, boom, i % 2 ? '#e8e4da' : '#a3241b', 0.85, 0.14, 0.14, 0.45 + i * 0.85, 0, 0);
    box(p.paint, at, '#e8e4da', 0.5, 1.1, 0.5, -3.6, 0.55, GATE_Z + 0.5);
    box(p.concrete, at, '#7e7d76', 2.4, 2.5, 2.2, 6.3, 1.25, GATE_Z + 2.2);
    box(p.dark, at, '#14181a', 1.6, 0.7, 0.05, 6.3, 1.6, GATE_Z + 3.31);
    box(p.steel, at, '#3b3f3c', 2.8, 0.15, 2.6, 6.3, 2.58, GATE_Z + 2.2);

    // Guard towers either side of the gate: four legs, a hut on top with dark windows, a flat roof.
    for (const s of [-1, 1]) {
      const x = s * 8.2, z = GATE_Z - 0.6;
      for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) box(p.steel, at, '#2f3331', 0.16, 5.4, 0.16, x + dx * 1.05, 2.7, z + dz * 1.05);
      for (const y of [1.6, 3.4]) for (const dz of [-1.05, 1.05]) box(p.steel, at, '#2f3331', 2.1, 0.08, 0.08, x, y, z + dz);
      box(p.wood, at, '#5b5144', 2.6, 0.15, 2.6, x, 5.4, z);
      box(p.wood, at, '#6a5e4f', 2.5, 1.1, 2.5, x, 6.05, z);
      box(p.dark, at, '#101315', 2.1, 0.55, 2.52, x, 6.3, z);
      box(p.steel, at, '#353937', 3, 0.14, 3, x, 6.95, z);
    }

    // The command building: one storey of prefab concrete, a flat roof with a parapet, the door open, windows.
    const { front, back, left, right, high } = HQ, mid = (front + back) / 2, depth = back - front;
    box(p.concrete, at, '#8a8880', right - left, 0.2, depth, 0, high, mid);                        // the roof
    for (const x of [left, right]) box(p.concrete, at, '#8a8880', 0.25, high, depth, x, high / 2, mid);
    box(p.concrete, at, '#8a8880', right - left, high, 0.25, 0, high / 2, back);
    // The front wall, round the door (x -0.7 to 0.7) and four windows.
    const wins = [-5.6, -3, 3.2, 5.6];
    box(p.concrete, at, '#8f8d85', right - left, 0.9, 0.25, 0, 0.45, front);
    box(p.concrete, at, '#8f8d85', right - left, high - 2.2, 0.25, 0, 2.2 + (high - 2.2) / 2, front);
    const edges = [left, ...wins.flatMap(x => [x - 0.75, x + 0.75]), right].sort((a, b) => a - b);
    for (let i = 0; i + 1 < edges.length; i += 2) {
      const a = edges[i]!, b = edges[i + 1]!;
      // Between the windows the wall runs from the floor; the door's gap is left open.
      for (const [from, to] of a < 0 && b > 0 ? [[a, -0.7], [0.7, b]] : [[a, b]]) box(p.concrete, at, '#8f8d85', to! - from!, 1.3, 0.25, (from! + to!) / 2, 1.55, front);
    }
    for (const x of [left - 0.1, right + 0.1]) box(p.concrete, at, '#7a7870', 0.12, 0.5, depth + 0.4, x, high + 0.2, mid);
    for (const z of [front - 0.1, back + 0.1]) box(p.concrete, at, '#7a7870', right - left + 0.3, 0.5, 0.12, 0, high + 0.2, z);
    // Each window's frame: a cross of dark bars, so the lit glass reads as a window and not a panel.
    for (const x of wins) { box(p.dark, at, '#1a1d1c', 0.07, 1.3, 0.07, x, 1.55, front - 0.02); box(p.dark, at, '#1a1d1c', 1.5, 0.07, 0.07, x, 1.78, front - 0.02); }
    box(p.concrete, at, '#6e6c66', 3.4, 0.2, 1.3, 0, 0.1, front - 0.6);                           // the step
    box(p.concrete, at, '#7c7a73', 2.6, 0.12, 1.5, 0, 2.55, front - 0.7);                         // the canopy over it
    box(p.wood, at, '#3b3a33', 0.08, 2.1, 0.95, 0.68, 1.05, front - 0.45, 0, 0);                  // the door, swung open
    // Inside: the floor, and the radio room's wall with its doorway.
    box(p.concrete, at, '#5d5b55', right - left - 0.3, 0.04, depth - 0.3, 0, 0.02, mid);
    box(p.concrete, at, '#9a978d', 0.15, high, RADIO.back - 8.9, RADIO.left, high / 2, (RADIO.back + 8.9) / 2);
    box(p.concrete, at, '#9a978d', 0.15, high, 7.6 - RADIO.front, RADIO.left, high / 2, (RADIO.front + 7.6) / 2);
    box(p.concrete, at, '#9a978d', 0.15, high - 2.15, 1.3, RADIO.left, 2.15 + (high - 2.15) / 2, 8.25);

    // The radio room: the desk along the far wall, the rack of sets over it, the teletype, a chair, a filing cabinet.
    const d = RADIO.desk;
    box(p.wood, at, '#4f463b', 0.9, 0.06, 3.6, d, 0.76, 9.6);
    for (const z of [7.9, 11.3]) box(p.steel, at, '#3a3d3b', 0.8, 0.74, 0.05, d, 0.37, z);
    box(p.steel, at, '#3f4542', 0.5, 1.2, 3.4, RADIO.right - 0.25, 1.62, 9.6);                   // the rack
    box(p.steel, at, '#2a2e2c', 0.6, 0.06, 3.5, RADIO.right - 0.3, 2.25, 9.6);
    box(p.paint, at, '#8a8573', 0.5, 0.32, 0.55, d - 0.05, 0.95, 11.55);                         // the teletype
    box(p.paint, at, '#ece7da', 0.02, 0.4, 0.3, d - 0.1, 1.25, 11.55);                           // its paper
    box(p.steel, at, '#2b2f2d', 0.45, 0.05, 0.45, RADIO.chair[0], 0.47, RADIO.chair[1]);         // the chair
    box(p.steel, at, '#2b2f2d', 0.05, 0.5, 0.42, RADIO.chair[0] - 0.24, 0.75, RADIO.chair[1]);
    for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) box(p.steel, at, '#222624', 0.04, 0.45, 0.04, RADIO.chair[0] + dx * 0.19, 0.22, RADIO.chair[1] + dz * 0.19);
    box(p.steel, at, '#4c524e', 0.6, 1.3, 0.5, 2.0, 0.65, RADIO.back - 0.3);                     // filing cabinet
    box(p.paint, at, '#2c3a2c', 0.4, 0.3, 0.3, d - 0.1, 0.95, 8.1);                              // a field telephone

    // Crates stacked by the trucks and the towers.
    for (const [x, z, n] of [[-11.6, -5.2, 3], [-12.4, -4.1, 2], [12.6, -9.2, 3], [-6.4, GATE_Z + 2.4, 2]] as const) {
      for (let k = 0; k < n; k++) box(p.wood, at, k % 2 ? '#6c5a40' : '#5d4e38', 1, 0.8, 1, x + (k % 2) * 0.15, 0.4 + k * 0.8, z, 0, (k % 2) * 0.12);
    }
    // The floodlight masts: a steel pole each, a crossbar for the lamps.
    for (const [x, z] of MASTS) {
      box(p.steel, at, '#3b3e3c', 0.22, MAST_HIGH, 0.22, x, MAST_HIGH / 2, z);
      box(p.steel, at, '#3b3e3c', 1.6, 0.12, 0.12, x, MAST_HIGH - 0.2, z);
    }
    // The command building's radio mast, on its roof.
    for (const [dx, dz] of [[0, 0], [0.5, 0], [0.25, 0.43]] as const) box(p.steel, at, '#454947', 0.06, 9, 0.06, 5 + dx, high + 4.5, 11 + dz);
    for (let y = high + 0.8; y < high + 9; y += 1.1) box(p.steel, at, '#454947', 0.6, 0.04, 0.5, 5.25, y, 11.2);

    const out = {} as Record<Part, THREE.BufferGeometry>;
    for (const k of Object.keys(p) as Part[]) out[k] = worldUv(mergeGeometries(p[k])!);
    for (const list of Object.values(p)) for (const g of list) g.dispose();
    return out;
  }, []);
}

/* ----- the perimeter ----- */

/** Chain-link mesh, painted once: diamonds of wire, see-through between them. */
function chainLink(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  g.strokeStyle = '#b8bcb8'; g.lineWidth = 3;
  g.beginPath(); g.moveTo(0, 0); g.lineTo(64, 64); g.moveTo(64, 0); g.lineTo(0, 64); g.stroke();
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** The fence round the camp: posts, the mesh between them, wire along the top. Three draws in all. */
function Perimeter() {
  const { posts, mesh } = useMemo(() => {
    const posts: THREE.Matrix4[] = [], panels: THREE.BufferGeometry[] = [];
    const run = (x1: number, z1: number, x2: number, z2: number) => {
      const length = Math.hypot(x2 - x1, z2 - z1), n = Math.ceil(length / 3), angle = Math.atan2(x2 - x1, z2 - z1);
      for (let i = 0; i <= n; i++) posts.push(new THREE.Matrix4().makeTranslation(x1 + ((x2 - x1) * i) / n, 1.4, z1 + ((z2 - z1) * i) / n));
      const g = new THREE.PlaneGeometry(length, 2.6).rotateY(angle - Math.PI / 2).translate((x1 + x2) / 2, 1.35, (z1 + z2) / 2);
      const uv = g.attributes.uv!;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * length * 4, uv.getY(i) * 2.6 * 4);
      panels.push(g);
    };
    run(-SIDE, GATE_Z, -4.7, GATE_Z); run(4.7, GATE_Z, SIDE, GATE_Z);
    run(-SIDE, GATE_Z, -SIDE, BACK); run(SIDE, GATE_Z, SIDE, BACK); run(-SIDE, BACK, SIDE, BACK);
    const mesh = mergeGeometries(panels)!;
    for (const g of panels) g.dispose();
    return { posts, mesh };
  }, []);
  const post = useMemo(() => new THREE.BoxGeometry(0.09, 2.8, 0.09), []);
  const wire = useMemo(() => {
    const t = chainLink();
    return new THREE.MeshStandardMaterial({ map: t, alphaMap: t, alphaTest: 0.35, color: '#9aa09c', roughness: 0.6, metalness: 0.5, side: THREE.DoubleSide });
  }, []);
  return (
    <>
      <Instances geometry={post} matrices={posts}><meshStandardMaterial color="#4a4e4b" roughness={0.6} metalness={0.5} /></Instances>
      <mesh geometry={mesh} material={wire} />
    </>
  );
}

/* ----- tents and trucks ----- */

/** Olive canvas, weathered, painted once. */
let canvasCloth: THREE.CanvasTexture | null = null;
function cloth(): THREE.CanvasTexture {
  if (canvasCloth) return canvasCloth;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!, r = seeded(41);
  g.fillStyle = '#7d7f63'; g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 900; i++) {
    const k = r();
    g.fillStyle = k < 0.5 ? 'rgba(40,44,28,.18)' : 'rgba(170,170,140,.12)';
    g.fillRect(r() * 128, r() * 128, 1 + r() * 3, 1);
  }
  for (let i = 0; i < 14; i++) {   // rain stains
    g.fillStyle = 'rgba(30,32,22,.16)';
    g.fillRect(r() * 128, 0, 2 + r() * 6, 60 + r() * 68);
  }
  canvasCloth = new THREE.CanvasTexture(c);
  canvasCloth.colorSpace = THREE.SRGBColorSpace;
  canvasCloth.wrapS = canvasCloth.wrapT = THREE.RepeatWrapping;
  return canvasCloth;
}

/** Paints every vertex of a shape one colour, so differently coloured parts can share one mesh. */
function paint(g: THREE.BufferGeometry, color: string): THREE.BufferGeometry {
  const c = new THREE.Color(color), n = g.getAttribute('position').count, list = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(list, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(list, 3));
  return g;
}

/** A ridge tent, its ridge along z, door flap at the +z end. Origin on the ground at its middle. */
function tentShape(): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(-2.1, 0); s.lineTo(2.1, 0); s.lineTo(2.1, 1.25); s.lineTo(0, 2.75); s.lineTo(-2.1, 1.25); s.closePath();
  const body = new THREE.ExtrudeGeometry(s, { depth: 5.6, bevelEnabled: false }).translate(0, 0, -2.8).toNonIndexed();
  // Canvas texture coordinates in metres, whichever way a face points.
  body.computeVertexNormals();
  const p = body.attributes.position!, n = body.attributes.normal!, uv = body.attributes.uv!;
  for (let i = 0; i < p.count; i++) {
    if (Math.abs(n.getZ(i)) > 0.5) uv.setXY(i, p.getX(i) * 0.5, p.getY(i) * 0.5);
    else uv.setXY(i, p.getZ(i) * 0.5, (p.getY(i) + Math.abs(p.getX(i))) * 0.5);
  }
  const flap = new THREE.PlaneGeometry(1.1, 1.7).translate(0, 0.85, 2.81).toNonIndexed();
  const parts = [paint(body, '#ffffff'), paint(flap, '#3a3c30')];
  const g = mergeGeometries(parts)!;
  for (const x of parts) x.dispose();
  return g;
}

// [x, z, turn]: two rows on each side of the parade ground, door flaps toward the field.
const TENTS: Spot[] = [
  ...[-4, -11, -18].map(z => [-15.5, z, Math.PI / 2] as Spot), ...[-4, -11, -18].map(z => [-21.5, z, Math.PI / 2] as Spot),
  ...[-12, -19].map(z => [16, z, -Math.PI / 2] as Spot), ...[-5, -12, -19].map(z => [22, z, -Math.PI / 2] as Spot),
];

function Tents() {
  const shape = useMemo(tentShape, []);
  const matrices = useMemo(() => TENTS.map(([x, z, turn]) => new THREE.Matrix4().compose(
    new THREE.Vector3(x, 0, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, turn, 0)), new THREE.Vector3(1, 1, 1))), []);
  return <Instances geometry={shape} matrices={matrices} shadow><meshStandardMaterial map={cloth()} vertexColors roughness={1} /></Instances>;
}

/** An army truck: cab, bonnet, a flatbed under a canvas cover, six wheels. Origin on the ground, the cab toward +z. */
function truckShape(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const add = (g: THREE.BufferGeometry, color: string) => parts.push(paint(g.toNonIndexed(), color));
  add(new THREE.BoxGeometry(2.3, 0.35, 6.6).translate(0, 0.85, 0), '#2e3326');                 // chassis
  add(new THREE.BoxGeometry(2.3, 1.4, 1.7).translate(0, 1.75, 2.2), '#4a5236');                // cab
  add(new THREE.BoxGeometry(2.1, 0.9, 1.1).translate(0, 1.45, 3.4), '#4a5236');                // bonnet
  add(new THREE.BoxGeometry(2.0, 0.55, 0.05).translate(0, 2.05, 3.06), '#141819');             // windscreen
  add(new THREE.BoxGeometry(2.4, 0.5, 4.3).translate(0, 1.25, -1.1), '#454c33');              // the bed's sides
  const cover = new THREE.CylinderGeometry(1.2, 1.2, 4.3, 12, 1, false, -Math.PI / 2, Math.PI).rotateX(Math.PI / 2).rotateZ(0).translate(0, 1.5, -1.1);
  add(cover, '#5d6146');
  for (const z of [2.3, -0.9, -2.3]) for (const s of [-1, 1]) {
    add(new THREE.CylinderGeometry(0.48, 0.48, 0.38, 14).rotateZ(Math.PI / 2).translate(s * 1.05, 0.48, z), '#161616');
  }
  const g = mergeGeometries(parts)!;
  for (const x of parts) x.dispose();
  g.computeVertexNormals();
  return g;
}

const TRUCKS: Spot[] = [[10.2, -4.2, -0.25], [-11.2, -9.6, 0.35], [12.8, GATE_Z + 3.5, -1.2]];

function Trucks() {
  const shape = useMemo(truckShape, []);
  const matrices = useMemo(() => TRUCKS.map(([x, z, turn]) => new THREE.Matrix4().compose(
    new THREE.Vector3(x, 0, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, turn, 0)), new THREE.Vector3(1, 1, 1))), []);
  return <Instances geometry={shape} matrices={matrices} shadow><meshStandardMaterial vertexColors roughness={0.85} metalness={0.15} /></Instances>;
}

/* ----- sandbags ----- */

function useSandbags() {
  return useMemo(() => {
    const out: THREE.Matrix4[] = [], r = seeded(19);
    const wall = (x1: number, x2: number, z: number, rows: number) => {
      for (let row = 0; row < rows; row++) {
        for (let x = x1 + (row % 2) * 0.3; x < x2; x += 0.62) {
          out.push(new THREE.Matrix4().compose(new THREE.Vector3(x, 0.12 + row * 0.22, z + (r() - 0.5) * 0.05),
            new THREE.Quaternion().setFromEuler(new THREE.Euler(0, (r() - 0.5) * 0.15, 0)), new THREE.Vector3(1, 1, 1)));
        }
      }
    };
    // Either end of the barricade, round the command building's door, at the foot of the gate.
    wall(-11.4, -8.4, -2.05, 4); wall(8.5, 11.4, -2.05, 4);
    wall(-3.6, -1.6, HQ.front - 1.6, 3); wall(1.6, 3.6, HQ.front - 1.6, 3);
    wall(-6, -4.8, GATE_Z + 0.8, 3); wall(4.8, 6, GATE_Z + 0.8, 3);
    return out;
  }, []);
}

function Sandbags() {
  const shape = useMemo(() => new THREE.SphereGeometry(0.5, 10, 6).scale(0.62, 0.25, 0.36), []);
  const matrices = useSandbags();
  return <Instances geometry={shape} matrices={matrices} shadow><meshStandardMaterial color="#8c7f5f" roughness={1} map={cloth()} /></Instances>;
}

/* ----- floodlights ----- */

const MAST_HIGH = 8.5;
/** How high above the ground the beams have faded out. */
const BEAM_END = 2.6;
/** The floodlight masts: two by the gate, two near the barricade, all aimed at the parade ground. */
const MASTS: [number, number][] = [[-11.5, GATE_Z + 3], [11.5, GATE_Z + 3], [-13, -1.5], [13, -1.5]];
/** Each mast's two lamp heads, and the spot on the ground each one lights. */
const HEADS = MASTS.flatMap(([x, z]) => [-0.5, 0.5].map(dx => ({
  at: new THREE.Vector3(x + dx, MAST_HIGH - 0.05, z),
  spot: new THREE.Vector3(x * 0.35 + dx * 2, 0, z < -10 ? z + 9 : z - 6),
})));

/**
 * The floodlights, faked: glowing lamp heads, a halo round each (one draw for all), a faint beam down through the rain
 * and a pool of light on the ground under each. No light of their own: FieldLights lights the field.
 */
function Floodlights({ quality }: { quality: Quality }) {
  const { heads, beams, pools, halos } = useMemo(() => {
    const look = new THREE.Object3D(), heads: THREE.Matrix4[] = [], beamParts: THREE.BufferGeometry[] = [], poolParts: THREE.BufferGeometry[] = [];
    const halo: number[] = [];
    for (const { at, spot } of HEADS) {
      look.position.copy(at); look.lookAt(spot); look.updateMatrix();
      heads.push(look.matrix.clone());
      halo.push(at.x, at.y, at.z);
      poolParts.push(new THREE.PlaneGeometry(7, 7).rotateX(-Math.PI / 2).translate(spot.x, 0.03, spot.z));
      // The beam: an open cone from the lamp to its spot, bright at the lamp and fading out (vertex colours, added on).
      // Only the masts by the gate: the near ones are nearly overhead, where a beam would wash over the edges of the picture.
      if (at.z > -10) continue;
      // It stops before it comes down to head height: the light must not wash over the infected.
      const part = 1 - BEAM_END / MAST_HIGH, length = at.distanceTo(spot) * part;
      const cone = new THREE.ConeGeometry(1.9 * part, length, 20, 4, true).translate(0, -length / 2, 0).rotateX(Math.PI / 2).toNonIndexed();
      const p = cone.attributes.position!, c = new Float32Array(p.count * 3);
      for (let i = 0; i < p.count; i++) { const k = Math.max(0, 1 + p.getZ(i) / length) ** 2 * 0.05; c[i * 3] = k; c[i * 3 + 1] = k * 0.98; c[i * 3 + 2] = k * 0.9; }
      cone.setAttribute('color', new THREE.BufferAttribute(c, 3));
      // The cone opens toward -z in its own space, and lookAt points +z away from the spot: so it opens toward it.
      cone.applyMatrix4(new THREE.Matrix4().lookAt(at, spot, new THREE.Vector3(0, 1, 0)).setPosition(at));
      beamParts.push(cone);
    }
    const halos = new THREE.BufferGeometry();
    halos.setAttribute('position', new THREE.Float32BufferAttribute(halo, 3));
    const beams = mergeGeometries(beamParts)!, pools = mergeGeometries(poolParts)!;
    for (const g of [...beamParts, ...poolParts]) g.dispose();
    return { heads, beams, pools, halos };
  }, []);
  const dot = useMemo(softDot, []);
  const lamp = useMemo(() => new THREE.BoxGeometry(0.7, 0.5, 0.3), []);
  const low = quality === 'low';
  return (
    <>
      <Instances geometry={lamp} matrices={heads}><meshBasicMaterial color={[7, 6.8, 6]} toneMapped={false} fog={false} /></Instances>
      <points geometry={halos}>
        <pointsMaterial map={dot} size={4.2} sizeAttenuation transparent opacity={0.55} depthWrite={false} blending={THREE.AdditiveBlending} color="#fff2d6" fog={false} />
      </points>
      {!low && (
        <mesh geometry={beams} renderOrder={3}>
          <meshBasicMaterial vertexColors transparent depthWrite={false} blending={THREE.AdditiveBlending} side={THREE.DoubleSide} fog={false} />
        </mesh>
      )}
      <mesh geometry={pools} renderOrder={2}>
        <meshBasicMaterial map={dot} color="#4a4636" transparent depthWrite={false} blending={THREE.AdditiveBlending} polygonOffset polygonOffsetFactor={-4} />
      </mesh>
    </>
  );
}

/**
 * Ground haze at the gate end, lit by the floodlights: a pale band just behind where the infected come on, so they stand
 * dark against it, head and shoulders too. One draw, and it is never in front of them. Only in play: the story's
 * cameras look from other sides, where a flat sheet would show.
 */
function Haze() {
  const ref = useRef<THREE.Mesh>(null);
  const geometry = useMemo(() => {
    const wide = 46, high = 4.6, g = new THREE.PlaneGeometry(wide, high, 24, 18).translate(0, high / 2, START_Z - 1.2);
    const p = g.attributes.position!, c = new Float32Array(p.count * 4);
    for (let i = 0; i < p.count; i++) {
      const x = Math.abs(p.getX(i)) / (wide / 2), y = p.getY(i) / high;
      // Rising softly off the ground, full up to head height, then thinning out; gone at the sides. A slow swell along it, so it is not a flat band.
      const up = (1 - THREE.MathUtils.smoothstep(y, 0.35, 1)) * THREE.MathUtils.smoothstep(y, 0, 0.22), side = 1 - THREE.MathUtils.smoothstep(x, 0.45, 1);
      c.set([0.15, 0.17, 0.18, up * side * (0.62 + 0.1 * Math.sin(p.getX(i) * 0.7))], i * 4);
    }
    g.setAttribute('color', new THREE.BufferAttribute(c, 4));
    return g;
  }, []);
  useFrame(() => { ref.current!.visible = useGame.getState().phase !== 'scene'; });
  return <mesh ref={ref} geometry={geometry}><meshBasicMaterial vertexColors transparent depthWrite={false} fog={false} /></mesh>;
}

/** The light the floodlights throw on the field: two broad lamps, high up, warm-white. */
function FieldLights() {
  return (
    <>
      <pointLight position={[-5, 9, -8]} color="#f4ecd6" intensity={22} distance={26} decay={1.1} />
      <pointLight position={[6, 9, -17]} color="#f4ecd6" intensity={20} distance={26} decay={1.1} />
    </>
  );
}

/* ----- far away: the river, the bridge, the tower ----- */

/** Red lights that blink slowly: the command building's mast and Halvorsen's tower, far off. One material for all. */
const blinkMaterial = new THREE.MeshBasicMaterial({ color: '#000', toneMapped: false, fog: false });

/**
 * Across the river, past the end of the woods: a small suspension bridge, its lamps lit, Kai's relay station at its
 * near end, and Halvorsen's tower on the far bank, a tall lattice mast with red lights up it.
 * Nothing here is lit by the scene's lights (that would add lights to every shader): each corner of it is given the
 * colour it would have under its lamps and the moon when it is built, so it costs one draw and no lights.
 */
const BRIDGE_X = -30, DECK = 0.75, NEAR_Z = -56, FAR_Z = -100, TOWERS_Z = [-67, -89] as const, TOP = 13.5;
const RIVER = { near: -63, far: -93, y: -1.4 };
/** Where the view from the gate's guard tower is from: the lamps' reflections stretch towards it. */
const LOOKOUT = new THREE.Vector3(-8.2, 6.2, -25.2);

function useBeyond() {
  return useMemo(() => {
    const up = new THREE.Vector3(0, 1, 0), side = new THREE.Vector3(1, 0, 0), m = new THREE.Matrix4();
    const parts: THREE.BufferGeometry[] = [];
    const tint = (g: THREE.BufferGeometry, hex: string) => {
      const c = new THREE.Color(hex), n = g.getAttribute('position').count;
      g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n * 3 }, (_, i) => [c.r, c.g, c.b][i % 3]!), 3));
      parts.push(g);
    };
    const cut = (len: number) => Math.max(1, Math.ceil(len / 1.5));
    /** A box, cut into pieces along its length so the lamps' light can fall on part of it. */
    const block = (hex: string, w: number, h: number, d: number, x: number, y: number, z: number) =>
      tint(new THREE.BoxGeometry(w, h, d, cut(w), cut(h), cut(d)).translate(x, y, z).toNonIndexed(), hex);
    /** A beam from one point to another. */
    const beam = (hex: string, t: number, a: THREE.Vector3, b: THREE.Vector3) => {
      const len = a.distanceTo(b), dir = b.clone().sub(a).normalize();
      m.lookAt(a, b, Math.abs(dir.y) > 0.95 ? side : up).setPosition(a.clone().add(b).multiplyScalar(0.5));
      tint(new THREE.BoxGeometry(t, t, len, 1, 1, cut(len)).applyMatrix4(m).toNonIndexed(), hex);
    };
    const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
    const steel = '#4a5459', concrete = '#5f5d57', asphalt = '#302f2d', dark = '#1c2124';

    // The deck, its edge girders and its railings.
    const length = NEAR_Z - FAR_Z, mid = (NEAR_Z + FAR_Z) / 2, X = BRIDGE_X;
    block(asphalt, 4.4, 0.35, length, X, DECK - 0.18, mid);
    for (const s of [-1, 1]) {
      block(steel, 0.2, 0.7, length, X + s * 2.3, DECK - 0.3, mid);
      block(steel, 0.08, 0.08, length, X + s * 2.25, DECK + 1, mid);
      for (let z = NEAR_Z; z >= FAR_Z; z -= 2) block(steel, 0.06, 1, 0.06, X + s * 2.25, DECK + 0.5, z);
    }
    // The approach on land at each end, and a low wall.
    for (const [z0, z1] of [[NEAR_Z + 6, NEAR_Z], [FAR_Z, FAR_Z - 6]] as const) block(asphalt, 5, 0.9, z0 - z1, X, DECK - 0.5, (z0 + z1) / 2);
    // Two towers on piers in the water: two legs each, cross-braced.
    for (const z of TOWERS_Z) {
      block(concrete, 7.5, 2.4, 3, X, RIVER.y + 0.6, z);
      for (const s of [-1, 1]) block(steel, 0.7, TOP - RIVER.y, 0.9, X + s * 2.75, (TOP + RIVER.y) / 2, z);
      for (const y of [DECK - 0.7, 7.2, TOP - 0.4]) block(steel, 6.2, 0.55, 0.7, X, y, z);
      for (const s of [-1, 1]) beam(steel, 0.18, v(X - 2.6 * s, DECK + 0.2, z), v(X + 2.6 * s, 6.8, z));
    }
    // The main cables, sagging between the towers and down to the ends, and the hangers holding the deck.
    const [ta, tb] = TOWERS_Z, half = (ta - tb) / 2, centre = (ta + tb) / 2, low = DECK + 1.6;
    const cable = (z: number) => {
      if (z <= ta && z >= tb) return low + (TOP - low) * ((z - centre) / half) ** 2;
      const [from, end] = z > ta ? [ta, NEAR_Z] : [tb, FAR_Z], k = (z - from) / (end - from);
      return TOP + (DECK + 0.4 - TOP) * k + 1.4 * Math.sin(Math.PI * k) * -0.6;
    };
    for (const s of [-1, 1]) {
      const x = X + s * 2.55;
      for (let z = NEAR_Z; z > FAR_Z; z -= 1) beam(steel, 0.12, v(x, cable(z), z), v(x, cable(z - 1), z - 1));
      for (let z = NEAR_Z - 2; z > FAR_Z + 1; z -= 2) if (cable(z) > DECK + 1.3) beam(dark, 0.04, v(x, DECK, z), v(x, cable(z), z));
    }
    // The lamp posts down both sides, staggered, each with an arm out over the road.
    const lamps: THREE.Vector3[] = [];
    for (let z = NEAR_Z - 1, k = 0; z > FAR_Z; z -= 4.5, k++) {
      const s = k % 2 ? 1 : -1, x = X + s * 2.05;
      block(dark, 0.1, 3.4, 0.1, x, DECK + 1.7, z);
      block(dark, 0.7, 0.08, 0.1, x - s * 0.3, DECK + 3.4, z);
      lamps.push(v(x - s * 0.6, DECK + 3.3, z));
    }
    // Kai's relay station at the near end: a small block house, a lit window, a mast on the roof.
    const hut = v(X - 6.5, 0, NEAR_Z + 1.5);
    block(concrete, 4.2, 2.8, 3.6, hut.x, 1.4, hut.z);
    block(dark, 4.6, 0.2, 4, hut.x, 2.9, hut.z);
    beam(dark, 0.14, v(hut.x - 1, 3, hut.z), v(hut.x - 1, 11, hut.z));
    for (const y of [5, 7.5, 10]) block(dark, 1.2, 0.06, 0.06, hut.x - 1, y, hut.z);
    const kaiWindow = { at: v(hut.x + 2.13, 1.55, hut.z), w: 1.1, h: 0.75 };
    // Halvorsen's tower: three legs leaning in, cross-braced, the transmitter house high up.
    const [tx, tz] = TOWER;
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2 + 0.4;
      beam(dark, 0.4, v(tx + Math.cos(a) * 4, 0, tz + Math.sin(a) * 4), v(tx + Math.cos(a) * 0.5, TOWER_HIGH, tz + Math.sin(a) * 0.5));
    }
    for (let y = 6; y < TOWER_HIGH; y += 6) block(dark, 8 * (1 - y / TOWER_HIGH) + 1, 0.25, 0.25, tx, y, tz);
    block(dark, 3, 2.5, 3, tx, TOWER_HIGH - 6, tz);
    // The far bank: a low line of pines, black against the sky.
    const r = (k: number) => Math.abs(Math.sin(k * 12.9898) * 43758.5453) % 1;
    for (let k = 0; k < 70; k++) {
      const x = -110 + k * 2.6 + r(k) * 2, z = -97 - r(k + 50) * 14, h = 5 + r(k + 99) * 7;
      if (Math.abs(x - X) < 5) continue;   // the road off the bridge
      tint(new THREE.ConeGeometry(1.2 + h * 0.12, h, 5, 1, true).translate(x, h / 2, z).toNonIndexed(), '#0c100e');
    }

    const solid = mergeGeometries(parts)!;
    for (const g of parts) g.dispose();
    // Light it once: a little sky, the moon from high on the left, and each lamp's warm light, falling off with distance.
    solid.computeVertexNormals();
    const pos = solid.getAttribute('position'), nor = solid.getAttribute('normal'), col = solid.getAttribute('color');
    const moon = v(-0.5, 0.8, 0.35).normalize(), p = v(0, 0, 0), n = v(0, 0, 0), d = v(0, 0, 0);
    for (let i = 0; i < pos.count; i++) {
      p.fromBufferAttribute(pos, i); n.fromBufferAttribute(nor, i);
      const lit = Math.max(0, n.dot(moon));
      let r0 = 0.035 + 0.13 * lit * 0.75, g0 = 0.045 + 0.13 * lit * 0.85, b0 = 0.065 + 0.13 * lit;
      for (const l of [...lamps, kaiWindow.at]) {
        d.subVectors(l, p);
        const dist = d.length();
        if (dist > 11) continue;
        const k = (l === kaiWindow.at ? 2 : 6) / (1 + (dist / 1.7) ** 2) * (0.35 + 0.65 * Math.max(0, n.dot(d.normalize())));
        r0 += k; g0 += k * 0.62; b0 += k * 0.3;
      }
      col.setXYZ(i, col.getX(i) * r0, col.getY(i) * g0, col.getZ(i) * b0);
    }
    solid.deleteAttribute('normal');

    // The water and the banks: the land falls to the river where the ground ends, and rises again on the far side.
    const water = new THREE.PlaneGeometry(260, RIVER.near - RIVER.far, 1, 1).rotateX(-Math.PI / 2).translate(-20, RIVER.y, (RIVER.near + RIVER.far) / 2);
    const nearBank = new THREE.PlaneGeometry(260, 2.6).rotateX(-Math.PI / 2 - 0.55).translate(-20, RIVER.y / 2, RIVER.near + 0.9);
    const farBank = new THREE.PlaneGeometry(260, 60).rotateX(-Math.PI / 2).translate(-20, 0, RIVER.far - 30);
    const farEdge = new THREE.PlaneGeometry(260, 2.6).rotateX(-Math.PI / 2 + 0.55).translate(-20, RIVER.y / 2, RIVER.far - 0.9);
    const shade = (g: THREE.BufferGeometry, rgb: [number, number, number], far?: [number, number, number]) => {
      const q = g.getAttribute('position'), out: number[] = [];
      for (let i = 0; i < q.count; i++) out.push(...(far && q.getZ(i) < -80 ? far : rgb));
      g.setAttribute('color', new THREE.Float32BufferAttribute(out, 3));
      return g.toNonIndexed();
    };
    const river = mergeGeometries([
      shade(water, [0.018, 0.03, 0.04], [0.012, 0.02, 0.028]), shade(nearBank, [0.02, 0.018, 0.015]),
      shade(farBank, [0.008, 0.01, 0.011]), shade(farEdge, [0.014, 0.014, 0.012]),
    ])!;
    for (const g of [water, nearBank, farBank, farEdge]) g.dispose();

    // The lamps' heads, glowing, and their reflections: long streaks across the water towards the lookout, brightest
    // in the middle, fading at both ends. The station's window glows too. One draw for the streaks and the window.
    const heads = new THREE.BufferGeometry().setFromPoints(lamps);
    const glow: number[] = [], glowColor: number[] = [];
    const quad = (corners: THREE.Vector3[], colours: number[][]) => {
      for (const k of [0, 1, 2, 0, 2, 3]) { glow.push(corners[k]!.x, corners[k]!.y, corners[k]!.z); glowColor.push(...colours[k]!); }
    };
    for (const l of lamps) {
      if (l.z > RIVER.near - 1 || l.z < RIVER.far + 1) continue;
      const toward = v(LOOKOUT.x - l.x, 0, LOOKOUT.z - l.z).normalize(), across = v(-toward.z, 0, toward.x).multiplyScalar(0.3);
      const at = (k: number) => v(l.x, RIVER.y + 0.02, l.z).addScaledVector(toward, k);
      const warm = [1.1, 0.62, 0.26], none = [0, 0, 0];
      for (const [a, b, ca, cb] of [[-2, 3, none, warm], [3, 13, warm, none]] as const) {
        quad([at(a).sub(across), at(a).add(across), at(b).add(across), at(b).sub(across)], [ca, ca, cb, cb]);
      }
    }
    const { at, w, h } = kaiWindow, lit = [1.4, 0.85, 0.42];
    quad([v(at.x, at.y - h / 2, at.z + w / 2), v(at.x, at.y - h / 2, at.z - w / 2), v(at.x, at.y + h / 2, at.z - w / 2), v(at.x, at.y + h / 2, at.z + w / 2)], [lit, lit, lit, lit]);
    const streaks = new THREE.BufferGeometry();
    streaks.setAttribute('position', new THREE.Float32BufferAttribute(glow, 3));
    streaks.setAttribute('color', new THREE.Float32BufferAttribute(glowColor, 3));
    return { solid, river, heads, streaks };
  }, []);
}

function Beyond() {
  const { solid, river, heads, streaks } = useBeyond();
  const dot = useMemo(softDot, []);
  const [tx, tz] = TOWER;
  return (
    <>
      <mesh geometry={river}><meshBasicMaterial vertexColors fog={false} /></mesh>
      <mesh geometry={solid}><meshBasicMaterial vertexColors fog={false} /></mesh>
      <mesh geometry={streaks}>
        <meshBasicMaterial vertexColors transparent depthWrite={false} blending={THREE.AdditiveBlending} side={THREE.DoubleSide} toneMapped={false} fog={false} />
      </mesh>
      <points geometry={heads}>
        <pointsMaterial map={dot} size={1.5} sizeAttenuation transparent depthWrite={false} blending={THREE.AdditiveBlending} color="#ffc98a" fog={false} />
      </points>
      {[[tx, TOWER_HIGH + 1, tz, 0.75], [tx, TOWER_HIGH * 0.66, tz, 0.55], [tx, TOWER_HIGH * 0.33, tz, 0.55], [5.25, HQ.high + 9.1, 11.2, 0.12]].map(([x, y, z, r], i) => (
        <mesh key={i} position={[x!, y!, z!]} material={blinkMaterial}><sphereGeometry args={[r!, 10, 8]} /></mesh>
      ))}
    </>
  );
}

function Blink() {
  useFrame(() => {
    // A slow beacon: on for most of two seconds, dark for the rest.
    const on = (stage.time % 2) < 1.3 ? 1 : 0.08;
    blinkMaterial.color.setRGB(7 * on, 0.4 * on, 0.25 * on);
  });
  return null;
}

/* ----- signs ----- */

const CAMP_SIGN = [{ text: 'CAMP ARDENT', size: 110, color: '#f2f2ea' }, { text: 'MILITARY AREA · NO ENTRY', size: 54, color: '#f0c54a' }];
const COMMAND = [{ text: 'COMMAND', size: 110, color: '#f2f2ea' }, { text: 'CAMP ARDENT', size: 54, color: '#c9d1bd' }];
const ORDER = [
  { text: 'PRIORITY · ALL UNITS', size: 40, color: '#5a1a14' },
  { text: 'DO NOT INTERRUPT', size: 74, color: '#151515' },
  { text: 'THE SIGNAL', size: 74, color: '#151515' },
  { text: 'TEST TO RUN TO COMPLETION', size: 38, color: '#333' },
  { text: 'STATE CONTINUITY OFFICE', size: 40, color: '#5a1a14' },
];

/** A sign, lit a little from within so it can be read. Both faces when `both`, still one draw. */
function Sign({ lines, at, turn = 0, size, background, glow = 0.15, both = false }: {
  lines: Parameters<typeof signTexture>[0]; at: [number, number, number]; turn?: number; size: [number, number]; background: string; glow?: number; both?: boolean;
}) {
  const { geometry, material } = useMemo(() => {
    const map = signTexture(lines, 1024, Math.round((1024 * size[1]) / size[0]), background);
    const material = new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: '#ffffff', emissiveIntensity: glow, roughness: 0.8 });
    const face = new THREE.PlaneGeometry(...size);
    const geometry = both ? mergeGeometries([face.clone().translate(0, 0, 0.02), face.clone().rotateY(Math.PI).translate(0, 0, -0.02)])! : face;
    return { geometry, material };
  }, [lines, size, background, glow, both]);
  return <mesh position={at} rotation-y={turn} geometry={geometry} material={material} />;
}

/** The radio sets on the rack, their dials still lit: the generator still runs them. */
function Dials() {
  const material = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 160;
    const g = c.getContext('2d')!, r = seeded(5);
    g.fillStyle = '#222724'; g.fillRect(0, 0, 512, 160);
    for (let i = 0; i < 4; i++) {
      const x = 8 + i * 126;
      g.fillStyle = '#2e3430'; g.fillRect(x, 8, 118, 144);
      g.fillStyle = '#d9b66a'; g.fillRect(x + 10, 20, 98, 34);                                   // the tuning window
      g.strokeStyle = '#3a2a10'; g.lineWidth = 1;
      for (let k = 0; k < 12; k++) { g.beginPath(); g.moveTo(x + 14 + k * 8, 26); g.lineTo(x + 14 + k * 8, 34); g.stroke(); }
      g.strokeStyle = '#b3241b'; g.lineWidth = 3;
      const n = x + 20 + r() * 78;
      g.beginPath(); g.moveTo(n, 22); g.lineTo(n, 52); g.stroke();                               // the needle
      for (const k of [0, 1, 2]) { g.fillStyle = '#111'; g.beginPath(); g.arc(x + 24 + k * 36, 100, 12, 0, 7); g.fill(); }
      g.fillStyle = i === 1 ? '#5cff6a' : '#3a5a3c'; g.beginPath(); g.arc(x + 100, 136, 5, 0, 7); g.fill();
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: '#ffffff', emissiveIntensity: 0.55, roughness: 0.6 });
  }, []);
  return (
    <mesh position={[RADIO.right - 0.51, 1.62, 9.6]} rotation-y={-Math.PI / 2} material={material}>
      <planeGeometry args={[3.3, 1.03]} />
    </mesh>
  );
}

/** Light from the doorway and the windows: the generator still runs the lamps inside. One draw. */
function Windows() {
  const geometry = useMemo(() => {
    // Facing the field (-z), just in front of the wall's window gaps.
    // Set back in the wall's gaps, warm under the ceiling and dimmer lower down, as a room lit from above looks.
    const list = [-5.6, -3, 3.2, 5.6].map(x => new THREE.PlaneGeometry(1.5, 1.3).rotateY(Math.PI).translate(x, 1.55, HQ.front + 0.08));
    list.push(new THREE.PlaneGeometry(1.4, 2.15).rotateY(Math.PI).translate(0, 1.08, HQ.front + 0.4));
    for (const x of list) {
      const pos = x.getAttribute('position'), c: number[] = [];
      let top = -Infinity, low = Infinity;
      for (let i = 0; i < pos.count; i++) { top = Math.max(top, pos.getY(i)); low = Math.min(low, pos.getY(i)); }
      for (let i = 0; i < pos.count; i++) { const k = (pos.getY(i) - low) / (top - low); c.push(0.2 + 0.3 * k, 0.13 + 0.22 * k, 0.06 + 0.1 * k); }
      x.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
    }
    const g = mergeGeometries(list)!;
    for (const x of list) x.dispose();
    return g;
  }, []);
  return <mesh geometry={geometry}><meshBasicMaterial vertexColors toneMapped={false} /></mesh>;
}

/* ----- the radio operator ----- */

/**
 * The radio operator, still at the desk: a real person, posed once and baked (render3d/people.ts), slumped forward onto
 * the desk, a headset on. Lit a little from within so he reads as a person; the after scene puts its lamp by him too.
 */
function Operator({ quality }: { quality: Quality }) {
  const files = useGLTF(PEOPLE_FILES, false, true);
  const model = files[0]!.scene;
  const parts = useMemo(() => {
    const yaw = Math.PI / 2, scale = 0.97, [cx, cz] = RADIO.chair;
    const hips = hipsOf(model, yaw, scale, atDesk);
    const place = new THREE.Matrix4().makeTranslation(cx - hips.x, 0.58 - hips.y, cz - hips.z);
    const baked = bake(model, yaw, scale, atDesk, place);
    const out = baked.parts.map(({ geometry, material }) => {
      const lit = (material as THREE.MeshStandardMaterial).clone();
      lit.emissive.set('#ffd9b0'); lit.emissiveMap = lit.map; lit.emissiveIntensity = 0.16;
      return { geometry, material: lit as THREE.Material };
    });
    // The headset: a band over the head and a cup at each ear, worn where the head is.
    const band = new THREE.TorusGeometry(0.105, 0.012, 6, 16, Math.PI).translate(0, 0.08, 0);
    const cups = [-1, 1].map(s => new THREE.CylinderGeometry(0.045, 0.045, 0.03, 12).rotateZ(Math.PI / 2).translate(s * 0.1, 0.07, 0));
    const set = mergeGeometries([band.toNonIndexed(), ...cups.map(c => c.toNonIndexed())])!;
    set.applyMatrix4(baked.head);
    out.push({ geometry: set, material: new THREE.MeshStandardMaterial({ color: '#1b1d1c', roughness: 0.5 }) });
    return out;
  }, [model]);
  const group = useRef<THREE.Group>(null);
  useEffect(() => { applyMaterials(group.current!, quality === 'low'); }, [quality, parts]);
  const { gl, camera, scene } = useThree(), playing = useGame(s => s.phase === 'playing');
  useEffect(() => { if (playing) warmUp(gl, group.current!, camera, scene); }, [playing, quality, parts, gl, camera, scene]);
  return <group ref={group}>{parts.map((p, i) => <mesh key={i} geometry={p.geometry} material={p.material} />)}</group>;
}

/* ----- the place ----- */

const BARRIERS: Spot[] = [[-2.2, GATE_Z - 3.5, 0.1], [2.4, GATE_Z - 3.8, -0.15], [-6.8, GATE_Z + 4, 1.4]];
const DRUMS: Spot[] = [[9.2, -1, 0], [9.8, -0.4, 1], [-12.6, -7.4, 0.5], [13.6, -11, 0.2], [-7.4, GATE_Z + 3.4, 0]];
const TYRES: Spot[] = [[-9.6, 0.4, 0.4], [11.4, -6.9, 1.2], [-13, -12.6, 2]];
const JEEPS: Spot[] = [[-9.8, -3.2, 0.3], [14.6, -15.5, 1.5]];

export function Camp({ quality }: { quality: Quality }) {
  const q = SETTINGS[quality];
  const camp = useCamp();
  const concrete = useSurface('dirty_concrete', 0.35, 0.35), metal = useSurface('painted_metal_shutter', 0.6, 0.6), planks = useSurface('weathered_planks', 0.5, 0.5);
  return (
    <>
      <Ground flat={flat} />
      <Patch surface="asphalt_02" x={0} z={-9} width={24} depth={36} repeat={[5, 7.5]} color="#6f6f6b" />
      <Patch surface="dirty_concrete" x={0} z={GATE_Z - 10} width={9} depth={20} repeat={[2, 4]} color="#77746f" y={0.02} />
      <mesh geometry={camp.concrete} castShadow receiveShadow><meshStandardMaterial {...concrete} vertexColors roughness={0.95} /></mesh>
      <mesh geometry={camp.steel} castShadow><meshStandardMaterial {...metal} vertexColors roughness={0.55} metalness={0.45} /></mesh>
      <mesh geometry={camp.dark}><meshStandardMaterial vertexColors roughness={0.4} metalness={0.2} /></mesh>
      <mesh geometry={camp.wood} castShadow receiveShadow><meshStandardMaterial {...planks} vertexColors roughness={0.95} /></mesh>
      <mesh geometry={camp.paint} castShadow><meshStandardMaterial vertexColors roughness={0.6} /></mesh>
      <Sign lines={CAMP_SIGN} at={[0, 4.15, GATE_Z]} size={[5.2, 1.3]} background="#2d3a2a" glow={0.4} both />
      <Sign lines={COMMAND} at={[0, 3.05, HQ.front - 0.15]} turn={Math.PI} size={[2.4, 0.6]} background="#2d3a2a" glow={0.35} />
      <Sign lines={ORDER} at={[RADIO.right - 0.12, 2.75, 9.6]} turn={-Math.PI / 2} size={[1.1, 0.62]} background="#ece6d3" glow={0.25} />
      <Dials />
      <Windows />
      <Operator quality={quality} />
      <Perimeter />
      <Tents />
      <Trucks />
      <Sandbags />
      <Floodlights quality={quality} />
      <FieldLights />
      <Haze />
      <Beyond />
      <Blink />
      <Trees count={Math.round(q.trees * 0.5)} keepOut={keepOut} />
      <Props file="/models/car.glb" spots={JEEPS} tint="#4a5038" />
      <Props file="/models/barrier.glb" spots={BARRIERS} />
      <Props file="/models/barrel.glb" spots={DRUMS} />
      <Props file="/models/tyre.glb" spots={TYRES} />
    </>
  );
}
