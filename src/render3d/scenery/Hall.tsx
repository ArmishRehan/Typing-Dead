import { useFrame, useThree } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { useGame, type Quality } from '../../game/store';
import { box, Instances, signTexture, useSurface, worldUv } from '../kit';
import { live } from '../../story/live';
import { applyMaterials } from '../cheap';
import { bake, hipsOf, lying, PEOPLE_FILES, seated } from '../people';
import { seeded, stage, warmUp } from '../shared';
import { scarfShape } from '../Zombies';

/*
 * Level 5's boss fight: the school hall, where the play was. Rook stands just inside its doors, the fence across the
 * aisle; the field runs down the hall to the audience's seats, and the stage is beyond them, where the Choir sings
 * (render3d/Boss.tsx). Built in the field's own coordinates, so the hallway is simply swapped for it (School.tsx).
 * The power is out here too: a stage light left on a battery glows on the curtain and lights the Choir from the
 * front, and the flashlight does the rest. Boxes merged by material: a handful of draw calls.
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
      chair(x + (r() - 0.5) * 0.06, z + (r() - 0.5) * 0.1, (r() - 0.5) * 0.2, r() < 0.12 && !taken(x, z));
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

/**
 * People who never got up, still in their seats, slumped: real people, posed once and baked (render3d/people.ts).
 * [model, x, row]. Never the woman's model, which is Mom's, and never in the front row, where she was.
 */
const AUDIENCE: [number, number, number][] = [
  [0, -6.62, 1], [3, -3.52, 2], [1, 2.06, 1], [4, 5.16, 2], [0, 7.64, 1], [3, -8.48, 2],
  [1, -4.76, 3], [0, 6.4, 3], [3, -1.66, 1], [4, 3.92, 3],
];
/** A seat taken: its chair stays standing. */
const taken = (x: number, z: number) => AUDIENCE.some(([, sx, row]) => Math.abs(sx - x) < 0.35 && Math.abs(HALL.rows[row]! - z) < 0.3);

function useAudience(models: THREE.Object3D[]) {
  return useMemo(() => {
    const byMaterial = new Map<THREE.Material, THREE.BufferGeometry[]>();
    for (const [type, x, row] of AUDIENCE) {
      // Facing the stage, away from Rook; the hips on the seat (0.46 up), a little in front of the back.
      const yaw = Math.PI, scale = 0.97, hips = hipsOf(models[type]!, yaw, scale, seated);
      const place = new THREE.Matrix4().makeTranslation(x - hips.x, 0.6 - hips.y, HALL.rows[row]! + 0.02 - hips.z);
      for (const { geometry, material } of bake(models[type]!, yaw, scale, seated, place).parts) {
        const list = byMaterial.get(material) ?? [];
        list.push(geometry);
        byMaterial.set(material, list);
      }
    }
    return [...byMaterial].map(([material, list]) => {
      const geometry = mergeGeometries(list)!;
      for (const g of list) g.dispose();
      return { geometry, material };
    });
  }, [models]);
}

/**
 * After the fight, in the closing scene: Mom where she fell, at the front row, on her side as if asleep, in her red
 * scarf. Shown only once the Choir is down (Shot.boss 'fallen'); in the fight she is one of the infected.
 */
export const FELL: [number, number, number] = [3.1, 0.14, -15.55];
function useFallen(models: THREE.Object3D[]) {
  return useMemo(() => {
    const place = new THREE.Matrix4().makeTranslation(...FELL).multiply(new THREE.Matrix4().makeRotationZ(-Math.PI / 2));
    const baked = bake(models[2]!, 0.35, 0.97, lying, place);
    const scarf = scarfShape.clone().applyMatrix4(baked.neck);
    // Lit a little from within, as well as by the lamp the scene brings to her: on the dark floor between the rows she
    // would otherwise be a grey shape, her clothes lost. Only a little, or her clothes would look flat.
    const parts = baked.parts.map(({ geometry, material }) => {
      const c = (material as THREE.MeshStandardMaterial).clone();
      c.emissive.set('#ffe2c4'); c.emissiveMap = c.map; c.emissiveIntensity = 0.14;
      return { geometry, material: c as THREE.Material };
    });
    return { parts, scarf };
  }, [models]);
}
/** Mom's red knitted scarf, as she wears it in the fight, a touch brighter: the thing Rook sees first. */
const scarfMaterial = new THREE.MeshStandardMaterial({ color: '#b3201a', emissive: '#5a0a06', emissiveIntensity: 0.3, roughness: 0.95 });

function People({ quality }: { quality: Quality }) {
  const files = useGLTF(PEOPLE_FILES, false, true);
  // Baking is slow: only once, not on every render.
  const models = useMemo(() => files.map(m => m.scene), files.map(m => m.scene));   // eslint-disable-line react-hooks/exhaustive-deps
  const audience = useAudience(models), fallen = useFallen(models);
  const mom = useRef<THREE.Group>(null), group = useRef<THREE.Group>(null);
  useEffect(() => { applyMaterials(group.current!, quality === 'low'); }, [quality, audience, fallen]);
  // Ready to draw before the hall is shown, once the level is under way with its own lights.
  const { gl, camera, scene } = useThree(), playing = useGame(s => s.phase === 'playing');
  useEffect(() => { if (playing) warmUp(gl, group.current!, camera, scene); }, [playing, quality, audience, fallen, gl, camera, scene]);
  useFrame(() => { mom.current!.visible = useGame.getState().phase === 'scene' && live.boss === 'fallen'; });
  return (
    <group ref={group}>
      {audience.map((p, i) => <mesh key={i} geometry={p.geometry} material={p.material} />)}
      <group ref={mom} visible={false}>
        {fallen.parts.map((p, i) => <mesh key={i} geometry={p.geometry} material={p.material} />)}
        <mesh geometry={fallen.scarf} material={scarfMaterial} />
      </group>
    </group>
  );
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
  const room = useRoom();
  const floor = useSurface('weathered_planks', 3, 5), plaster = useSurface('dirty_concrete', 0.35, 0.35);
  const light = useMemo(() => new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, fog: false }), []);
  useFrame(() => {
    // The battery stage light breathes a little, and dips now and then.
    const k = 0.85 + Math.sin(stage.time * 1.3) * 0.07 + (Math.sin(stage.time * 17) > 0.97 ? -0.25 : 0);
    light.color.setScalar(k);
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
      <People quality={quality} />
      <Windows />
      <Banner />
      <Programs count={quality === 'low' ? 30 : 70} />
    </>
  );
}
