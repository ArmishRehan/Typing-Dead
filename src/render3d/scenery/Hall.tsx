import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { useGame, type Quality } from '../../game/store';
import { box, Instances, signTexture, useSurface, worldUv } from '../kit';
import { live } from '../../story/live';
import { seeded, stage } from '../shared';

/*
 * Level 5's boss fight: the school hall, where the play was. Rook stands just inside its doors, the fence across the
 * aisle; the field runs down the hall to the audience's seats, and the stage is beyond them, where the Choir sings
 * (render3d/Boss.tsx). Built in the field's own coordinates, so the hallway is simply swapped for it (School.tsx).
 * The power is out here too: a stage light left on a battery glows on the curtain, so the Choir stand out against it
 * as dark shapes, and the flashlight does the rest. Boxes merged by material: a handful of draw calls.
 */

export const HALL = {
  /** The side walls: the field stays inside ±9. */
  wall: 12.5,
  high: 7,
  /** The wall with the doors Rook came through, behind the fence. */
  doors: 4.2,
  /** The front edge of the stage, its top, and the back wall. */
  stageFront: -19.6,
  stageTop: 0.9,
  back: -26.5,
  /** The audience's rows of seats, front row first. Mom sits in the front row. */
  rows: [-16.3, -17.2, -18.1, -19] as const,
};

type Part = 'wall' | 'wood' | 'trim' | 'metal';

function useRoom() {
  return useMemo(() => {
    const p: Record<Part, THREE.BufferGeometry[]> = { wall: [], wood: [], trim: [], metal: [] };
    const glow: THREE.BufferGeometry[] = [];
    const at = new THREE.Matrix4(), r = seeded(53);
    const { wall: W, high: H, doors: D, stageFront: S, stageTop: T, back: B } = HALL;
    const length = D - B, mid = (D + B) / 2;
    // Walls: dark wood panelling below, plaster above. Ceiling. The end walls.
    for (const s of [-1, 1]) {
      box(p.wood, at, '#3b2a1e', 0.2, 1.6, length, s * (W + 0.1), 0.8, mid);
      box(p.wall, at, '#7d7462', 0.2, H - 1.6, length, s * (W + 0.1), 1.6 + (H - 1.6) / 2, mid);
      box(p.trim, at, '#2a1e15', 0.08, 0.1, length, s * W, 1.62, mid);
      // Pilasters between the tall windows.
      for (let z = D - 3; z > S; z -= 4.6) box(p.wall, at, '#6e6655', 0.35, H, 0.6, s * (W - 0.1), H / 2, z);
    }
    box(p.wall, at, '#4a453c', W * 2 + 0.4, 0.2, length, 0, H + 0.1, mid);
    for (let z = D - 1.5; z > B; z -= 5) box(p.trim, at, '#3a352d', W * 2, 0.4, 0.35, 0, H - 0.2, z);
    box(p.wood, at, '#3b2a1e', W * 2, 1.6, 0.2, 0, 0.8, D + 0.1);
    box(p.wall, at, '#7d7462', W * 2, H - 1.6, 0.2, 0, 1.6 + (H - 1.6) / 2, D + 0.1);
    // The doors Rook came through, one open.
    box(p.trim, at, '#22180f', 4.2, 3.2, 0.14, 0, 1.6, D - 0.05);
    box(p.wood, at, '#5e4330', 1.75, 2.9, 0.08, -0.9, 1.45, D - 0.12);
    const open = new THREE.Matrix4().makeRotationY(-1.1).premultiply(new THREE.Matrix4().makeTranslation(1.78, 0, D - 0.12));
    box(p.wood, open, '#5e4330', 1.75, 2.9, 0.08, -0.875, 1.45, 0);

    // The stage: a raised platform across the end of the hall, with steps down the middle, under a proscenium.
    box(p.wood, at, '#4a3322', W * 2, T, B - S, 0, T / 2, (S + B) / 2);
    box(p.trim, at, '#24170e', W * 2, T - 0.05, 0.06, 0, T / 2, S + 0.02);
    for (let i = 0; i < 3; i++) box(p.wood, at, '#553b27', 2.4, (T / 3) * (i + 1), 0.32, 0, (T / 6) * (i + 1), S + 0.32 * (3 - i) - 0.16);
    for (const s of [-1, 1]) box(p.wall, at, '#5d564a', W - 9.2, H, 0.5, s * (W + 9.2) / 2, H / 2, S - 0.3);
    box(p.wall, at, '#5d564a', 18.4, H - 5.4, 0.5, 0, 5.4 + (H - 5.4) / 2, S - 0.3);
    // The curtain behind the Choir, drawn back at the sides, lit by the stage light: the brightest thing in the hall.
    box(glow, at, '#6a2a14', 17.6, 5.2, 0.06, 0, T + 2.6, B + 0.4);
    for (let x = -8.6; x <= 8.6; x += 0.55) box(glow, at, r() < 0.5 ? '#561f0e' : '#77321a', 0.16, 5.2, 0.12, x, T + 2.6, B + 0.48);
    for (const s of [-1, 1]) box(p.trim, at, '#3a1209', 1.6, 5.3, 0.5, s * 8.4, T + 2.65, S - 0.9, 0, s * 0.03);
    // Microphones on stands at the front of the stage, where the parent choir sang into them.
    for (const x of [-2.6, -0.9, 0.9, 2.6]) {
      box(p.metal, at, '#1a1a1a', 0.035, 1.5, 0.035, x, T + 0.75, S - 0.7);
      box(p.metal, at, '#1a1a1a', 0.4, 0.03, 0.4, x, T + 0.015, S - 0.7);
      box(p.metal, at, '#2b2b2b', 0.06, 0.16, 0.06, x, T + 1.55, S - 0.62, 0.5);
    }
    // The new speakers from the Halvorsen Signal Company, either side of the stage. Each has one small red light.
    for (const s of [-1, 1]) {
      const x = s * 6.6, z = S - 0.6;
      box(p.metal, at, '#151515', 0.08, 1.4, 0.08, x, T + 0.7, z);
      box(p.metal, at, '#1d1f22', 1.1, 1.8, 0.8, x, T + 2.3, z);
      box(p.trim, at, '#0b0b0b', 0.86, 0.86, 0.03, x, T + 2.6, z + 0.41);
      box(p.trim, at, '#0b0b0b', 0.5, 0.5, 0.03, x, T + 1.8, z + 0.41);
      box(glow, at, '#ff2a1a', 0.06, 0.06, 0.02, x + 0.4, T + 3.1, z + 0.42);
    }

    // The audience's folding chairs, in rows before the stage, an aisle down the middle. Some knocked over.
    const chair = (x: number, z: number, turn: number, fallen: boolean) => {
      const m = new THREE.Matrix4().makeRotationY(turn);
      if (fallen) m.premultiply(new THREE.Matrix4().makeRotationX(1.35));
      m.premultiply(new THREE.Matrix4().makeTranslation(x, fallen ? 0.2 : 0, z));
      box(p.metal, m, '#1c1d1c', 0.44, 0.04, 0.42, 0, 0.46, 0);
      box(p.metal, m, '#1c1d1c', 0.44, 0.34, 0.04, 0, 0.78, 0.2);
      for (const [lx, lz] of [[-0.2, -0.18], [0.2, -0.18], [-0.2, 0.18], [0.2, 0.18]] as const) box(p.metal, m, '#191a19', 0.025, 0.46, 0.025, lx, 0.23, lz);
    };
    for (const z of HALL.rows) for (let x = -9.4; x <= 9.4; x += 0.62) {
      if (Math.abs(x) < 0.8) continue;
      // The seats face the stage, away from Rook. A few fell when the audience stood up.
      chair(x + (r() - 0.5) * 0.06, z + (r() - 0.5) * 0.1, (r() - 0.5) * 0.2, r() < 0.12);
    }
    // More chairs, stacked and scattered against the walls, out of the field.
    for (const [x, z, a, f] of [[-10.6, -3, 0.4, 1], [10.4, -6, 2.2, 0], [-11, -9.5, 1.2, 0], [10.8, -12, 0.9, 1], [-10.4, 1.5, 2.8, 0], [10.9, 2, 0.2, 0]] as const) chair(x, z, a, !!f);
    // A long runner down the aisle, from the doors to the steps.
    box(p.trim, at, '#4a1712', 1.4, 0.01, D - S - 0.4, 0, 0.006, (D + S) / 2);

    const merged = Object.fromEntries(Object.entries(p).map(([k, list]) => {
      const g = mergeGeometries(list)!;
      for (const x of list) x.dispose();
      return [k, worldUv(g)];
    })) as Record<Part, THREE.BufferGeometry>;
    const lit = mergeGeometries(glow)!;
    for (const x of glow) x.dispose();
    return { ...merged, glow: lit };
  }, []);
}

/** People who never got up: dark shapes slumped in the back rows. They do not move, and they have no words. */
function useStill() {
  return useMemo(() => {
    const r = seeded(91), parts: THREE.BufferGeometry[] = [], at = new THREE.Matrix4();
    for (const [x, row] of [[-6.6, 2], [-3.5, 3], [2.9, 2], [5.4, 3], [8, 2], [-8.3, 3]] as const) {
      const z = HALL.rows[row], lean = (r() - 0.5) * 0.5;
      box(parts, at, '#14100c', 0.42, 0.6, 0.28, x, 0.82, z - 0.02, -0.15, lean * 0.4);
      const head = new THREE.SphereGeometry(0.12, 10, 8).translate(x + lean * 0.35, 1.24 - Math.abs(lean) * 0.2, z + 0.03);
      const c = new Float32Array(head.attributes.position!.count * 3).fill(0.06);
      head.setAttribute('color', new THREE.BufferAttribute(c, 3));
      parts.push(head.toNonIndexed());
    }
    const merged = mergeGeometries(parts.map(g => g.index ? g.toNonIndexed() : g))!;
    for (const x of parts) x.dispose();
    return merged;
  }, []);
}

/**
 * After the fight, in the closing scene: a still shape in the front row, seated, in a red scarf. Mom stayed in her seat.
 * Shown only in story shots, never in the fight, where Mom is one of the infected coming from that row.
 */
export const SCARF_SEAT: [number, number] = [3.75, HALL.rows[0]];
function useScarf() {
  return useMemo(() => {
    const [x, z] = SCARF_SEAT, parts: THREE.BufferGeometry[] = [], at = new THREE.Matrix4();
    const paint = (g: THREE.BufferGeometry, color: string) => {
      const c = new Float32Array(g.attributes.position!.count * 3), k = new THREE.Color(color);
      for (let i = 0; i < c.length; i += 3) k.toArray(c, i);
      g.setAttribute('color', new THREE.BufferAttribute(c, 3));
      parts.push(g.index ? g.toNonIndexed() : g);
    };
    // Seated facing the stage, head bowed a little: from Rook's side, her back, and the scarf.
    box(parts, at, '#14100c', 0.42, 0.6, 0.28, x, 0.82, z - 0.02, -0.12, 0.05);
    paint(new THREE.SphereGeometry(0.12, 10, 8).translate(x + 0.02, 1.22, z - 0.04), '#100c0a');
    paint(new THREE.TorusGeometry(0.11, 0.045, 6, 14).rotateX(Math.PI / 2).translate(x, 1.09, z - 0.01), '#b3261e');
    box(parts, at, '#a8231b', 0.09, 0.4, 0.03, x + 0.05, 0.9, z + 0.13, 0.12, 0.06);
    const merged = mergeGeometries(parts.map(g => g.index ? g.toNonIndexed() : g))!;
    for (const g of parts) g.dispose();
    return merged;
  }, []);
}

/** Tall windows down both sides, with the night outside: just enough to show the shape of the room. */
function Windows() {
  const matrices = useMemo(() => {
    const out: THREE.Matrix4[] = [];
    for (const s of [-1, 1]) for (let z = HALL.doors - 5.3; z > HALL.stageFront; z -= 4.6) {
      out.push(new THREE.Matrix4().compose(new THREE.Vector3(s * (HALL.wall - 0.02), 4.1, z),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -s * Math.PI / 2, 0)), new THREE.Vector3(1, 1, 1)));
    }
    return out;
  }, []);
  const shape = useMemo(() => new THREE.PlaneGeometry(2.2, 3.6), []);
  return <Instances geometry={shape} matrices={matrices}><meshBasicMaterial color="#0f1b2a" /></Instances>;
}

const TITLE = [{ text: 'THE ACORN AND THE OAK', size: 92, color: '#e9dcc0' }, { text: 'THE THIRD GRADE · THE PARENT CHOIR', size: 40, color: '#c9a978' }];

/** The play's banner across the top of the stage, lit a little by the stage light. */
function Banner() {
  const material = useMemo(() => {
    const map = signTexture(TITLE, 1024, 192, '#2a160d');
    return new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: '#ffffff', emissiveIntensity: 0.12, roughness: 0.9 });
  }, []);
  return <mesh position={[0, 5.05, HALL.stageFront + 0.02]} material={material}><planeGeometry args={[9, 1.7]} /></mesh>;
}

/** Programs from the play, dropped when everyone stood up. Flat on the floor, so they never get in the way. */
function Programs({ count }: { count: number }) {
  const matrices = useMemo(() => {
    const r = seeded(19), out: THREE.Matrix4[] = [];
    for (let i = 0; i < count; i++) {
      out.push(new THREE.Matrix4().compose(new THREE.Vector3((r() - 0.5) * 22, 0.008 + i * 0.0002, HALL.stageFront + 0.5 + r() * 22),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, r() * 6.28)), new THREE.Vector3(1, 1, 1)));
    }
    return out;
  }, [count]);
  const shape = useMemo(() => new THREE.PlaneGeometry(0.21, 0.28), []);
  return <Instances geometry={shape} matrices={matrices}><meshStandardMaterial color="#e6dfcc" roughness={0.9} /></Instances>;
}

export function Hall({ quality }: { quality: Quality }) {
  const room = useRoom(), still = useStill(), scarf = useScarf();
  const seat = useRef<THREE.Mesh>(null);
  const floor = useSurface('weathered_planks', 3, 5), plaster = useSurface('dirty_concrete', 0.35, 0.35);
  const light = useMemo(() => new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, fog: false }), []);
  useFrame(() => {
    // The battery stage light breathes a little, and dips now and then.
    const k = 0.85 + Math.sin(stage.time * 1.3) * 0.07 + (Math.sin(stage.time * 17) > 0.97 ? -0.25 : 0);
    light.color.setScalar(k);
    // After the fight, in the closing scene: the red scarf in the front row, among the still shapes.
    // Not before it, when she is standing in that row.
    seat.current!.visible = useGame.getState().phase === 'scene' && live.boss !== 'singing';
  });
  const { wall: W, doors: D, back: B } = HALL;
  return (
    <>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0, (D + B) / 2]} receiveShadow>
        <planeGeometry args={[W * 2, D - B]} />
        <meshStandardMaterial {...floor} color="#8a6a4c" roughness={0.6} envMapIntensity={0.4} />
      </mesh>
      <mesh geometry={room.wall} receiveShadow><meshStandardMaterial {...plaster} vertexColors roughness={0.95} /></mesh>
      <mesh geometry={room.wood} receiveShadow><meshStandardMaterial vertexColors roughness={0.75} /></mesh>
      <mesh geometry={room.trim} receiveShadow><meshStandardMaterial vertexColors roughness={0.85} /></mesh>
      <mesh geometry={room.metal} castShadow receiveShadow><meshStandardMaterial vertexColors roughness={0.7} metalness={0.15} /></mesh>
      <mesh geometry={room.glow} material={light} />
      <mesh geometry={still}><meshStandardMaterial vertexColors roughness={1} /></mesh>
      <mesh ref={seat} geometry={scarf}><meshStandardMaterial vertexColors roughness={1} /></mesh>
      <Windows />
      <Banner />
      <Programs count={quality === 'low' ? 30 : 70} />
    </>
  );
}
