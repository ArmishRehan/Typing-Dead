import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Quality } from '../../game/store';
import { Ground, Instances, Patch, Plants, Props, signTexture, Trees, useModelParts, useSurface, type Spot } from '../kit';
import { SETTINGS, stage } from '../shared';

/*
 * Level 4: Main Street, Harrow Creek. Houses on the right, shops on the left, the general store halfway down,
 * and the school across the far end. Every building is built from boxes and merged by material,
 * so the whole street costs a handful of draw calls.
 */

const STREET = 5;          // half width of the asphalt
const WALK = 9.5;          // the sidewalk runs out to here; shop fronts stand on its edge
const SCHOOL_Z = -40;      // the school's front wall, across the end of the street
const GATE_Z = -36;

const flat = (x: number) => 1 - (Math.abs(x) - 21) / 6;
const keepOut = (x: number, z: number) => Math.abs(x) < 22 && z > -54;

/* ----- building boxes ----- */

type Part = 'wall' | 'roof' | 'trim' | 'glass' | 'shutter';
type Parts = Record<Part, THREE.BufferGeometry[]>;
const tint = new THREE.Color();
const euler = new THREE.Euler(), quat = new THREE.Quaternion(), pos = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), matrix = new THREE.Matrix4();

/** A box at a spot in a building's own space (x: out toward the street, z: along it), tinted by vertex colour. */
function box(out: THREE.BufferGeometry[], at: THREE.Matrix4, color: string, w: number, h: number, d: number, x: number, y: number, z: number, rx = 0, rz = 0) {
  const g = new THREE.BoxGeometry(w, h, d);
  g.applyMatrix4(matrix.compose(pos.set(x, y, z), quat.setFromEuler(euler.set(rx, 0, rz)), one));
  g.applyMatrix4(at);
  tint.set(color);
  const c = new Float32Array(g.attributes.position!.count * 3);
  for (let i = 0; i < c.length; i += 3) { c[i] = tint.r; c[i + 1] = tint.g; c[i + 2] = tint.b; }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  out.push(g);
}

/** Texture coordinates in metres, taken from whichever way each face points, so planks stay the same size on every wall. */
function worldUv(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const p = g.attributes.position!, n = g.attributes.normal!, uv = g.attributes.uv!;
  for (let i = 0; i < p.count; i++) {
    const nx = Math.abs(n.getX(i)), ny = Math.abs(n.getY(i)), nz = Math.abs(n.getZ(i));
    if (nx >= ny && nx >= nz) uv.setXY(i, p.getZ(i), p.getY(i));
    else if (ny >= nz) uv.setXY(i, p.getX(i), p.getZ(i));
    else uv.setXY(i, p.getX(i), p.getY(i));
  }
  return g;
}

/** The building's own space: x out toward the street, along z, standing on the ground. side -1: left of the street. */
function frame(side: number, front: number, z: number): THREE.Matrix4 {
  // The left side is the right side turned round, so fronts always face the street.
  return new THREE.Matrix4().compose(new THREE.Vector3(side * front, 0, z), quat.setFromEuler(euler.set(0, side > 0 ? Math.PI : 0, 0)).clone(), one);
}

function windows(p: Parts, at: THREE.Matrix4, y: number, along: number[], w = 1.1, h = 1.3, boarded: number[] = []) {
  for (const [i, z] of along.entries()) {
    box(p.trim, at, '#2b241e', 0.1, h + 0.16, w + 0.16, 0.02, y, z);
    if (boarded.includes(i)) {
      for (const k of [-0.32, 0.05, 0.36]) box(p.wall, at, '#8a7a66', 0.06, 0.2, w + 0.3, 0.12, y + k * h, z, 0.12 * Math.sign(k + 0.01));
    } else box(p.glass, at, '#10161b', 0.06, h, w, 0.06, y, z);
  }
}

/** A clapboard house set back behind a porch: door, windows, a gable roof running along the street. */
function house(p: Parts, side: number, z: number, color: string, width = 7.5, boarded: number[] = []) {
  const at = frame(side, 12.2, z), depth = 7, wallH = 3.3;
  box(p.wall, at, color, depth, wallH, width, -depth / 2, wallH / 2, 0);
  // Roof: two slopes and the triangle ends.
  const slope = Math.atan2(1.7, depth / 2), run = Math.hypot(1.7, depth / 2) + 0.4;
  for (const s of [-1, 1]) box(p.roof, at, '#5d5650', run, 0.14, width + 0.6, -depth / 2 + s * (run / 2 - 0.2) * Math.cos(slope), wallH + 0.85, 0, 0, -s * slope);
  for (const s of [-1, 1]) {
    for (let k = 0; k < 4; k++) box(p.wall, at, color, depth * (1 - (k + 0.5) / 4.2), 0.43, 0.1, -depth / 2, wallH + 0.2 + k * 0.43, s * (width / 2 - 0.05));
  }
  // Porch.
  box(p.trim, at, '#4c4036', 1.9, 0.25, width - 1, 0.95, 0.12, 0);
  box(p.roof, at, '#4a4540', 2.2, 0.1, width - 0.6, 1, 2.7, 0, 0, -0.12);
  for (const zz of [-(width - 1.4) / 2, 0, (width - 1.4) / 2]) box(p.trim, at, '#d8d0c0', 0.14, 2.55, 0.14, 1.75, 1.4, zz);
  box(p.trim, at, '#d8d0c0', 0.08, 0.08, width - 1.2, 1.75, 0.9, 0);
  box(p.trim, at, '#3a2c22', 0.08, 2.1, 1, 0.03, 1.05, -0.8);
  windows(p, at, 1.75, [1.35, 2.65], 1, 1.3, boarded);
}

/** A shop with a tall false front, a striped awning and a wide window. Returns where its sign board goes. */
function shop(p: Parts, side: number, z: number, color: string, width: number, awning: string, shutters = false): THREE.Matrix4 {
  const at = frame(side, WALK + 0.1, z), depth = 9, h = 4.4;
  box(p.wall, at, color, depth, h, width, -depth / 2, h / 2, 0);
  box(p.wall, at, color, 0.3, 1.6, width, -0.15, h + 0.8, 0);           // the false front
  box(p.trim, at, '#2b2622', 0.4, 0.14, width + 0.2, -0.1, h + 1.65, 0);
  box(p.roof, at, '#3d3934', depth, 0.2, width, -depth / 2 - 0.2, h + 0.1, 0);
  // Awning: a sloping canvas over the sidewalk.
  for (let i = 0; i < Math.round(width / 0.9); i++) {
    const zz = -width / 2 + (i + 0.5) * (width / Math.round(width / 0.9));
    box(p.trim, at, i % 2 ? '#ddd3bf' : awning, 1.9, 0.06, width / Math.round(width / 0.9), 0.9, 3.05, zz, 0, -0.32);
  }
  if (shutters) box(p.shutter, at, '#a8aca8', 0.06, 2.6, width * 0.6, 0.04, 1.3, -width * 0.12);
  else windows(p, at, 1.6, [-width * 0.22], width * 0.4, 1.9);
  box(p.trim, at, '#2e2620', 0.08, 2.2, 1.1, 0.03, 1.1, width * 0.3);
  // Where the sign hangs: on the false front, facing the street.
  return at.clone().multiply(new THREE.Matrix4().makeTranslation(0.2, h + 0.85, 0)).multiply(new THREE.Matrix4().makeRotationY(Math.PI / 2));
}

/** The school: a long brick hall across the end of the street, with a bell tower. */
function school(p: Parts) {
  const at = new THREE.Matrix4().makeRotationY(-Math.PI / 2).premultiply(new THREE.Matrix4().makeTranslation(0, 0, SCHOOL_Z));
  const brick = '#7a4c3e', width = 28, depth = 12, h = 6.2;
  box(p.wall, at, brick, depth, h, width, -depth / 2, h / 2, 0);
  const slope = Math.atan2(2.6, depth / 2), run = Math.hypot(2.6, depth / 2) + 0.5;
  for (const s of [-1, 1]) box(p.roof, at, '#4a4644', run, 0.18, width + 0.8, -depth / 2 + s * (run / 2 - 0.25) * Math.cos(slope), h + 1.3, 0, 0, -s * slope);
  // Bell tower over the doors.
  box(p.wall, at, '#d8d2c4', 2.6, 3.2, 2.6, -1.6, h + 3, 0);
  box(p.trim, at, '#1a1a1c', 0.06, 1.3, 1.2, -0.28, h + 3.2, 0);
  box(p.roof, at, '#3d3a38', 3.1, 0.2, 3.1, -1.6, h + 4.7, 0);
  // Steps, doors, tall windows.
  box(p.trim, at, '#8f8a82', 1.6, 0.3, 5, 0.8, 0.15, 0);
  box(p.trim, at, '#8f8a82', 0.8, 0.3, 4, 0.4, 0.45, 0);
  box(p.trim, at, '#d8d2c4', 0.2, 3.4, 3.4, 0.02, 2.1, 0);
  box(p.trim, at, '#2a1f19', 0.12, 2.9, 1.25, 0.1, 2, -0.66);
  box(p.trim, at, '#2a1f19', 0.12, 2.9, 1.25, 0.1, 2, 0.66);
  windows(p, at, 2.9, [-11, -8, -5, 5, 8, 11], 1.4, 2.6);
}

function useStreet() {
  return useMemo(() => {
    const p: Parts = { wall: [], roof: [], trim: [], glass: [], shutter: [] };
    // Right side: houses. Left side: shops, the general store halfway down.
    house(p, 1, 11, '#8b9196');
    house(p, 1, 1.5, '#a39478', 7.5, [1]);
    house(p, 1, -8.5, '#7f8c86');
    house(p, 1, -18.5, '#a08670', 7.5, [0, 1]);
    house(p, 1, -28.5, '#8e8f9c');
    const signs = {
      diner: shop(p, -1, 9, '#7d6a5a', 9, '#8e3b30'),
      barber: shop(p, -1, -0.5, '#6f7a72', 7, '#2f5a7a', true),
      store: shop(p, -1, -12, '#87806a', 13, '#3d6a45'),
      pharmacy: shop(p, -1, -23.5, '#7a7470', 8, '#7a2f3a', true),
    };
    // The far corners, so the street does not end in empty fog.
    house(p, -1, -31.5, '#857a70', 6);
    school(p);
    const merged = Object.fromEntries(Object.entries(p).map(([k, list]) => {
      const g = mergeGeometries(list)!;
      for (const x of list) x.dispose();
      return [k, worldUv(g)];
    })) as Record<Part, THREE.BufferGeometry>;
    return { merged, signs };
  }, []);
}

/* ----- signs and the school gates ----- */

function Sign({ at, lines, width, height, background }: { at: THREE.Matrix4; lines: Parameters<typeof signTexture>[0]; width: number; height: number; background: string }) {
  const material = useMemo(() => {
    const map = signTexture(lines, 1024, Math.round(1024 * height / width), background);
    // No power in town: the sign only shows where light falls on it, with a little help so it can be read.
    return new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: '#ffffff', emissiveIntensity: 0.22, roughness: 0.85 });
  }, [lines, width, height, background]);
  const { position, quaternion } = useMemo(() => {
    const position = new THREE.Vector3(), quaternion = new THREE.Quaternion();
    at.decompose(position, quaternion, new THREE.Vector3());
    return { position, quaternion };
  }, [at]);
  return <mesh position={position} quaternion={quaternion} material={material}><planeGeometry args={[width, height]} /></mesh>;
}

const STORE = [{ text: 'HARROW CREEK', size: 64, color: '#e6dcc4' }, { text: 'GENERAL STORE', size: 96, color: '#f2e8d2' }];
const DINER = [{ text: 'CREEK DINER', size: 110, color: '#f0d9b0' }];
const BARBER = [{ text: 'BARBER', size: 120, color: '#e4e8ea' }];
const PHARMACY = [{ text: 'PHARMACY', size: 120, color: '#e9efe6' }];
const SCHOOL = [{ text: 'HARROW CREEK SCHOOL', size: 92, color: '#ece4d2' }];
const BANNER = [{ text: 'SCHOOL PLAY', size: 100, color: '#2a2218' }, { text: 'SUNDAY 9 PM · IN THE HALL · ALL WELCOME', size: 46, color: '#7a2f20' }];

/** Iron railings across the end of the street, the gates left open. */
function Gates() {
  const bars = useMemo(() => {
    const spots: THREE.Matrix4[] = [];
    for (const s of [-1, 1]) for (let x = 2.6; x < 14; x += 0.24) spots.push(new THREE.Matrix4().makeTranslation(s * x, 1.05, GATE_Z));
    // The two gates, swung open into the yard.
    for (const s of [-1, 1]) for (let k = 0; k < 9; k++) {
      const a = s * 1.15, d = 0.12 + k * 0.24;
      spots.push(new THREE.Matrix4().makeTranslation(s * 2.25 - s * Math.cos(a) * d * -1, 1.05, GATE_Z - Math.abs(Math.sin(a)) * d));
    }
    return spots;
  }, []);
  const bar = useMemo(() => new THREE.BoxGeometry(0.04, 2.1, 0.04), []);
  const banner = useMemo(() => {
    const map = signTexture(BANNER, 1024, 256, '#e8dfcb');
    return new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: '#ffffff', emissiveIntensity: 0.18, roughness: 0.95, side: THREE.DoubleSide });
  }, []);
  const iron = <meshStandardMaterial color="#1d1f21" roughness={0.6} metalness={0.5} />;
  return (
    <>
      <Instances geometry={bar} matrices={bars}>{iron}</Instances>
      {[-1, 1].map(s => (
        <group key={s}>
          {[0.25, 1.95].map(y => <mesh key={y} position={[s * 8.3, y, GATE_Z]}><boxGeometry args={[11.4, 0.06, 0.06]} />{iron}</mesh>)}
          <mesh position={[s * 2.3, 1.25, GATE_Z]} castShadow><boxGeometry args={[0.55, 2.5, 0.55]} /><meshStandardMaterial color="#6e4438" roughness={0.9} /></mesh>
        </group>
      ))}
      <mesh position={[-7.5, 1.25, GATE_Z + 0.06]} rotation-z={0.03} material={banner}><planeGeometry args={[4.4, 1.1]} /></mesh>
    </>
  );
}

/* ----- wrecked cars ----- */

// [x, z, turn, tilt]: some left on two wheels against the kerb, one rolled.
const WRECKS: [number, number, number, number][] = [
  [6.9, -3.6, 0.35, 0], [3.9, 6.6, -0.5, 0], [-6.8, 5.6, 2.75, 0.05], [-7.4, -22.5, 0.45, 0.22],
  [2.4, -25.5, 2.2, 0], [7.4, -30.5, -0.3, 0.1], [-3.2, -31.6, 1.35, 0],
];

function Wrecks() {
  const parts = useModelParts('/models/car.glb');
  const matrices = useMemo(() => WRECKS.map(([x, z, turn, tilt]) =>
    new THREE.Matrix4().compose(new THREE.Vector3(x, tilt * 1.6, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, turn, tilt, 'YXZ')), one)), []);
  useEffect(() => { for (const p of parts) p.material.color.set('#6c7276'); }, [parts]);
  return <>{parts.map((p, i) => <Instances key={i} geometry={p.geometry} material={p.material} matrices={matrices} shadow />)}</>;
}

const LAMPS: Spot[] = [[-9.3, 3.5, Math.PI / 2], [9.3, -5, -Math.PI / 2], [-9.3, -17, Math.PI / 2], [9.3, -24.5, -Math.PI / 2], [-9.3, -33, Math.PI / 2]];
const BARRIERS: Spot[] = [[-4.7, 1.1, 0.08], [4.4, 1.6, -0.1], [-1.4, -33.4, 0.3], [1.6, -33.8, -0.25]];
const TYRES: Spot[] = [[8.2, -2.2, 0.4], [-8.1, 3.8, 1.2], [4.1, -24.1, 0.9], [-6.2, -25.6, 2.1]];

/** One window still lit by a candle: somebody is hiding in there. */
function Candle() {
  const material = useMemo(() => new THREE.MeshBasicMaterial({ color: '#000', toneMapped: false }), []);
  useFrame(() => {
    const k = 1.5 + Math.sin(stage.time * 7.3) * 0.15 + Math.sin(stage.time * 17.1) * 0.1;
    material.color.setRGB(k, k * 0.55, k * 0.2);
  });
  // The first window of the third house on the right (houses on the right are turned round, so it is at z - 1.35).
  return <mesh position={[12.13, 1.75, -8.5 - 1.35]} rotation-y={-Math.PI / 2} material={material}><planeGeometry args={[0.9, 1.2]} /></mesh>;
}

export function Town({ quality }: { quality: Quality }) {
  const q = SETTINGS[quality];
  const { merged, signs } = useStreet();
  const planks = useSurface('weathered_planks', 0.45, 0.45), roof = useSurface('rusty_corrugated_iron', 0.35, 0.35), shutter = useSurface('painted_metal_shutter', 0.4, 0.4);
  return (
    <>
      <Ground flat={flat} />
      <Patch surface="asphalt_02" x={0} z={-9} width={STREET * 2} depth={54} repeat={[2.2, 12]} color="#7c7c79" />
      {[-1, 1].map(s => <Patch key={s} surface="dirty_concrete" x={s * (STREET + WALK) / 2} z={-9} width={WALK - STREET} depth={54} repeat={[1, 12]} color="#85827c" y={0.03} />)}
      <Patch surface="dirty_concrete" x={0} z={-44} width={44} depth={16} repeat={[9, 3.4]} color="#77746f" />
      <mesh geometry={merged.wall} castShadow receiveShadow><meshStandardMaterial {...planks} vertexColors roughness={0.95} /></mesh>
      <mesh geometry={merged.roof} castShadow receiveShadow><meshStandardMaterial {...roof} vertexColors roughness={0.8} /></mesh>
      <mesh geometry={merged.trim} castShadow receiveShadow><meshStandardMaterial vertexColors roughness={0.85} /></mesh>
      <mesh geometry={merged.glass}><meshStandardMaterial vertexColors roughness={0.35} metalness={0.2} envMapIntensity={0.25} /></mesh>
      <mesh geometry={merged.shutter} receiveShadow><meshStandardMaterial {...shutter} vertexColors roughness={0.7} /></mesh>
      <Sign at={signs.store} lines={STORE} width={9} height={1.4} background="#2c3b30" />
      <Sign at={signs.diner} lines={DINER} width={6} height={1.1} background="#3a2620" />
      <Sign at={signs.barber} lines={BARBER} width={4.4} height={1} background="#1e2a33" />
      <Sign at={signs.pharmacy} lines={PHARMACY} width={5.4} height={1} background="#203027" />
      <Sign at={new THREE.Matrix4().makeTranslation(0, 4.25, SCHOOL_Z + 0.14)} lines={SCHOOL} width={9} height={0.9} background="#2a2624" />
      <Candle />
      <Gates />
      <Wrecks />
      <Trees count={Math.round(q.trees * 0.6)} keepOut={keepOut} />
      <Plants ferns={Math.round(q.ferns * 0.3)} grass={Math.round(q.grass * 0.5)} keepOut={(x, z) => Math.abs(x) < WALK + 0.5 && z > -38} />
      <Props file="/models/streetlamp.glb" spots={LAMPS} />
      <Props file="/models/barrier.glb" spots={BARRIERS} />
      <Props file="/models/tyre.glb" spots={TYRES} />
    </>
  );
}
