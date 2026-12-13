import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { useGame } from '../../game/store';
import { live } from '../../story/live';
import { box, Instances, signTexture, useSurface, worldUv } from '../kit';
import { seeded, stage } from '../shared';
import { Kai } from './Kai';

/*
 * Kai's relay station, at the near end of the bridge (level 9): the block house with a mast on its roof that Camp Ardent
 * looked down on. One room: the desk with the radio set and the tape deck under the window that faces the tower, the
 * shelves of tapes on the back wall, the list on the wall by the desk. The sun comes in through the side window.
 */

/** The walls: x from left to right, z from the river side to the back. The door and a window are on the right, toward the road. */
export const RELAY = { left: -21.2, right: -14.6, front: 5.6, back: 11, high: 2.8 };
const { left, right, front, back, high } = RELAY;
const MID = { x: (left + right) / 2, z: (front + back) / 2 };
const DOOR = { z: 9.4, w: 1, h: 2.1 };
const VIEW = { x: -18.2, w: 2, y: 0.95, h: 1 };       // the window that faces the tower
const ROAD = { z: 6.9, w: 1.1, y: 1, h: 0.85 };       // the window that faces the road
export const DESK = { z: front + 0.55, y: 0.78 };

const SHELF = { x: -17.6, z: back - 0.36 };
const SHELVES = [0.35, 0.85, 1.35, 1.85];

type Part = 'wall' | 'plain' | 'inside';

function useRelay() {
  return useMemo(() => {
    const p: Record<Part, THREE.BufferGeometry[]> = { wall: [], plain: [], inside: [] };
    const at = new THREE.Matrix4(), wide = right - left, deep = back - front, t = 0.28;
    /** A wall of boxes round its gaps. along: which way it runs; gaps: where each is and how big. */
    const wall = (along: 'x' | 'z', fixed: number, from: number, to: number, gaps: { at: number; w: number; y: number; h: number }[]) => {
      const put = (a: number, b: number, y0: number, y1: number) => {
        if (b - a < 0.01 || y1 - y0 < 0.01) return;
        if (along === 'x') box(p.wall, at, '#c4c8c6', b - a, y1 - y0, t, (a + b) / 2, (y0 + y1) / 2, fixed);
        else box(p.wall, at, '#c4c8c6', t, y1 - y0, b - a, fixed, (y0 + y1) / 2, (a + b) / 2);
      };
      let a = from;
      for (const g of [...gaps].sort((m, n) => m.at - n.at)) {
        put(a, g.at - g.w / 2, 0, high);
        put(g.at - g.w / 2, g.at + g.w / 2, 0, g.y);
        put(g.at - g.w / 2, g.at + g.w / 2, g.y + g.h, high);
        a = g.at + g.w / 2;
      }
      put(a, to, 0, high);
    };
    wall('x', front, left, right, [{ at: VIEW.x, w: VIEW.w, y: VIEW.y, h: VIEW.h }]);
    wall('x', back, left, right, []);
    wall('z', left, front, back, []);
    wall('z', right, front, back, [{ at: DOOR.z, w: DOOR.w, y: 0, h: DOOR.h }, { at: ROAD.z, w: ROAD.w, y: ROAD.y, h: ROAD.h }]);

    // The roof and its edge, the step, window frames, a generator box and a meter.
    const frame = '#3a403f';
    box(p.plain, at, '#565b5a', wide + 0.9, 0.22, deep + 0.9, MID.x, high + 0.11, MID.z);
    box(p.plain, at, '#3f4443', wide + 1, 0.1, deep + 1, MID.x, high + 0.02, MID.z);
    box(p.wall, at, '#aeb2b0', 1.2, 0.14, 1.5, right + 0.7, 0.07, DOOR.z);
    for (const y of [VIEW.y, VIEW.y + VIEW.h]) box(p.plain, at, frame, VIEW.w + 0.1, 0.07, 0.36, VIEW.x, y, front);
    for (const s of [-0.5, 0, 0.5]) box(p.plain, at, frame, 0.06, VIEW.h, 0.1, VIEW.x + s * VIEW.w, VIEW.y + VIEW.h / 2, front);
    for (const y of [ROAD.y, ROAD.y + ROAD.h]) box(p.plain, at, frame, 0.36, 0.07, ROAD.w + 0.1, right, y, ROAD.z);
    for (const s of [-0.5, 0, 0.5]) box(p.plain, at, frame, 0.1, ROAD.h, 0.06, right, ROAD.y + ROAD.h / 2, ROAD.z + s * ROAD.w);
    for (const s of [-0.5, 0.5]) box(p.plain, at, frame, 0.34, DOOR.h, 0.07, right, DOOR.h / 2, DOOR.z + s * DOOR.w);
    box(p.plain, at, frame, 0.34, 0.08, DOOR.w, right, DOOR.h, DOOR.z);
    box(p.plain, at, '#6d7472', 0.9, 1.1, 1.5, left - 0.7, 0.55, 9.4);
    box(p.plain, at, '#7c8280', 0.2, 0.7, 0.5, right + 0.2, 1.5, 8.2);
    // The mast on the roof: three legs, rungs, the aerials.
    const mx = left + 1.6, mz = 9.6;
    for (const [dx, dz] of [[0, 0], [0.6, 0], [0.3, 0.52]] as const) box(p.plain, at, '#8a3a31', 0.07, 11, 0.07, mx + dx, high + 5.5, mz + dz);
    for (let y = high + 0.7; y < high + 11; y += 0.9) {
      box(p.plain, at, '#9a9d99', 0.62, 0.04, 0.04, mx + 0.3, y, mz);
      box(p.plain, at, '#9a9d99', 0.04, 0.04, 0.55, mx + 0.45, y + 0.4, mz + 0.26);
    }
    for (const [y, w] of [[6, 2.2], [8, 1.8], [10, 1.4]] as const) box(p.plain, at, '#777d7c', w, 0.05, 0.05, mx + 0.3, high + y, mz);

    // Inside. Everything here is painted darker than it is: the sky's light does not stop at a roof by itself.
    const wood = '#7a6248', steel = '#4a5250', plaster = '#837f72';
    box(p.inside, at, '#6a645a', wide - t, 0.04, deep - t, MID.x, 0.03, MID.z);
    box(p.inside, at, '#5a5852', wide - t, 0.04, deep - t, MID.x, high - 0.03, MID.z);
    const inFront = front + t / 2 + 0.012, a = VIEW.x - VIEW.w / 2, b = VIEW.x + VIEW.w / 2, top = VIEW.y + VIEW.h;
    box(p.inside, at, plaster, a - left, high, 0.02, (left + a) / 2, high / 2, inFront);
    box(p.inside, at, plaster, right - b, high, 0.02, (right + b) / 2, high / 2, inFront);
    box(p.inside, at, plaster, VIEW.w, VIEW.y, 0.02, VIEW.x, VIEW.y / 2, inFront);
    box(p.inside, at, plaster, VIEW.w, high - top, 0.02, VIEW.x, (high + top) / 2, inFront);
    box(p.inside, at, '#7b776a', wide, high, 0.02, MID.x, high / 2, back - t / 2 - 0.012);
    box(p.inside, at, '#807c6f', 0.02, high, deep, left + t / 2 + 0.012, high / 2, MID.z);
    // The desk under the window, along that wall.
    box(p.inside, at, wood, 4.4, 0.06, 0.8, VIEW.x, DESK.y, DESK.z);
    for (const x of [-2.1, 0.6, 2.1]) box(p.inside, at, steel, 0.06, DESK.y, 0.7, VIEW.x + x, DESK.y / 2, DESK.z);
    // The set; the speaker with its switch; a microphone on its stand; a mug.
    box(p.inside, at, '#39443f', 1.1, 0.46, 0.4, VIEW.x - 1.5, DESK.y + 0.26, DESK.z - 0.1);
    box(p.inside, at, '#4a3b2b', 0.42, 0.5, 0.32, VIEW.x + 1.9, DESK.y + 0.28, DESK.z - 0.14);
    box(p.inside, at, '#1d1a16', 0.34, 0.34, 0.02, VIEW.x + 1.9, DESK.y + 0.32, DESK.z + 0.03);
    box(p.inside, at, '#b3241b', 0.05, 0.05, 0.03, VIEW.x + 1.9, DESK.y + 0.09, DESK.z + 0.04);
    box(p.inside, at, '#1b1d1c', 0.14, 0.03, 0.14, VIEW.x - 0.55, DESK.y + 0.04, DESK.z + 0.1);
    box(p.inside, at, '#2a2d2b', 0.03, 0.24, 0.03, VIEW.x - 0.55, DESK.y + 0.16, DESK.z + 0.1);
    box(p.inside, at, '#3c403e', 0.07, 0.12, 0.07, VIEW.x - 0.55, DESK.y + 0.32, DESK.z + 0.12);
    box(p.inside, at, '#8a8f8c', 0.09, 0.1, 0.09, VIEW.x - 0.2, DESK.y + 0.08, DESK.z + 0.22);
    // Empty tins at the desk's end; a notebook.
    for (const [dx, y] of [[0, 0], [0.11, 0], [0.055, 0.12]] as const) box(p.inside, at, '#b07a3a', 0.09, 0.11, 0.09, VIEW.x - 2.05 + dx, DESK.y + 0.09 + y, DESK.z + 0.25);
    box(p.inside, at, '#cfc7b0', 0.24, 0.02, 0.32, VIEW.x + 0.1, DESK.y + 0.04, DESK.z + 0.2);
    // The chair, pushed back; a bed roll by the far wall; shelves for the tapes.
    const cx = VIEW.x - 0.2, cz = front + 2;
    box(p.inside, at, '#2f3331', 0.46, 0.05, 0.46, cx, 0.47, cz);
    box(p.inside, at, '#2f3331', 0.44, 0.5, 0.05, cx, 0.78, cz + 0.23);
    for (const dx of [-0.2, 0.2]) for (const dz of [-0.2, 0.2]) box(p.inside, at, '#232625', 0.04, 0.46, 0.04, cx + dx, 0.23, cz + dz);
    box(p.inside, at, '#4d5a4a', 0.8, 0.12, 1.9, left + 0.75, 0.1, 9.4);
    box(p.inside, at, '#6b6a5c', 0.6, 0.14, 0.36, left + 0.75, 0.2, 10.2);
    for (const y of SHELVES) box(p.inside, at, wood, 4.2, 0.04, 0.36, SHELF.x, y, SHELF.z);
    for (const s of [-1, 0, 1]) box(p.inside, at, steel, 0.04, 2.1, 0.34, SHELF.x + s * 2.08, 1.05, SHELF.z);

    const made = {} as Record<Part, THREE.BufferGeometry>;
    for (const k of Object.keys(p) as Part[]) { made[k] = worldUv(mergeGeometries(p[k])!); for (const g of p[k]) g.dispose(); }
    return made;
  }, []);
}

/** Boxes of tape on the shelves, spines out, a label on each. Instanced. */
function Tapes() {
  const { shape, matrices, material } = useMemo(() => {
    const r = seeded(8), matrices: THREE.Matrix4[] = [], o = new THREE.Object3D();
    for (const y of SHELVES) for (let x = -1.95; x < 1.95; x += 0.075) {
      if (r() < 0.1) continue;
      o.position.set(SHELF.x + x, y + 0.155, SHELF.z - 0.05 - r() * 0.03); o.rotation.set(0, 0, r() < 0.06 ? 0.18 : 0); o.updateMatrix();
      matrices.push(o.matrix.clone());
    }
    const c = document.createElement('canvas'); c.width = 32; c.height = 128;
    const g = c.getContext('2d')!;
    g.fillStyle = '#8a8272'; g.fillRect(0, 0, 32, 128);
    g.fillStyle = '#b9b19b'; g.fillRect(6, 16, 20, 66);
    g.strokeStyle = '#2d2a24'; g.lineWidth = 2;
    for (const y of [28, 40, 52, 64]) { g.beginPath(); g.moveTo(10, y); g.lineTo(22, y + 2); g.stroke(); }
    const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace;
    return { shape: new THREE.BoxGeometry(0.06, 0.27, 0.26), matrices, material: new THREE.MeshStandardMaterial({ map, color: '#c9c3b4', roughness: 0.9 }) };
  }, []);
  return <Instances geometry={shape} matrices={matrices} material={material} />;
}

/** The reel tape deck on the desk: two reels that turn while a scene plays it, the tape's loose end flapping round. */
function Deck() {
  const reels = useRef<(THREE.Group | null)[]>([]);
  const { body, reel, full, tail, dark, film, metal } = useMemo(() => {
    const parts: THREE.BufferGeometry[] = [], at = new THREE.Matrix4();
    box(parts, at, '#8f9390', 0.72, 0.5, 0.2, 0, 0.25, 0);
    box(parts, at, '#2a2c2b', 0.66, 0.1, 0.02, 0, 0.07, 0.105);
    for (let i = 0; i < 5; i++) box(parts, at, i === 2 ? '#b3241b' : '#c9c9c2', 0.07, 0.04, 0.03, -0.2 + i * 0.1, 0.07, 0.12);
    const rim = new THREE.TorusGeometry(0.135, 0.008, 6, 28), hub = new THREE.CylinderGeometry(0.04, 0.04, 0.02, 14).rotateX(Math.PI / 2);
    const spokes = [0, 1, 2].map(k => new THREE.BoxGeometry(0.03, 0.12, 0.008).translate(0, 0.075, 0).rotateZ((k / 3) * Math.PI * 2));
    return {
      body: mergeGeometries(parts)!,
      reel: mergeGeometries([rim, hub, ...spokes].map(g => g.toNonIndexed()))!,
      full: new THREE.CylinderGeometry(0.115, 0.115, 0.014, 28).rotateX(Math.PI / 2),
      tail: new THREE.BoxGeometry(0.012, 0.1, 0.012).translate(0.118, 0.04, 0),
      dark: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.2 }),
      film: new THREE.MeshStandardMaterial({ color: '#2b1c14', roughness: 0.35 }),
      metal: new THREE.MeshStandardMaterial({ color: '#a5a9a6', roughness: 0.4, metalness: 0.4 }),
    };
  }, []);
  useFrame((_, dt) => { if (live.tape) for (const r of reels.current) if (r) r.rotation.z -= Math.min(dt, 0.05) * 4.2; });
  return (
    <group position={[VIEW.x + 0.75, DESK.y + 0.03, DESK.z - 0.06]}>
      <mesh geometry={body} material={dark} />
      {[-0.17, 0.17].map((x, i) => (
        <group key={x} ref={g => { reels.current[i] = g; }} position={[x, 0.31, 0.12]}>
          <mesh geometry={reel} material={metal} />
          {i === 1 && <mesh geometry={full} material={film} position={[0, 0, -0.008]} />}
          {i === 1 && <mesh geometry={tail} material={film} />}
        </group>
      ))}
    </group>
  );
}

/** The set's dials, lit; the list on the wall, every line ticked; the box with a name on it. */
function Papers() {
  const { dials, list, label } = useMemo(() => {
    const draw = (w: number, h: number, fill: (g: CanvasRenderingContext2D) => void) => {
      const c = document.createElement('canvas'); c.width = w; c.height = h; fill(c.getContext('2d')!);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
      return t;
    };
    const dials = draw(512, 200, g => {
      g.fillStyle = '#26302b'; g.fillRect(0, 0, 512, 200);
      g.fillStyle = '#dcb765'; g.fillRect(24, 22, 290, 66);
      g.strokeStyle = '#3a2a10'; g.lineWidth = 2;
      for (let k = 0; k < 28; k++) { g.beginPath(); g.moveTo(34 + k * 10, 30); g.lineTo(34 + k * 10, k % 4 ? 40 : 50); g.stroke(); }
      g.fillStyle = '#3a2a10'; g.font = '700 20px Arial'; g.fillText('9', 168, 76);
      g.strokeStyle = '#b3241b'; g.lineWidth = 4; g.beginPath(); g.moveTo(174, 24); g.lineTo(174, 86); g.stroke();
      for (const [x, y, r] of [[60, 142, 24], [140, 142, 24], [220, 142, 24], [420, 100, 44]] as const) {
        g.fillStyle = '#101312'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
        g.strokeStyle = '#c9c9c2'; g.lineWidth = 3; g.beginPath(); g.moveTo(x, y); g.lineTo(x + r * 0.6, y - r * 0.6); g.stroke();
      }
      g.fillStyle = '#5cff6a'; g.beginPath(); g.arc(300, 142, 8, 0, 7); g.fill();
    });
    const list = draw(512, 680, g => {
      const r = seeded(3), time = (n: number) => `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`;
      g.fillStyle = '#d9d2bd'; g.fillRect(0, 0, 512, 680);
      g.strokeStyle = 'rgba(70,90,130,.35)'; g.lineWidth = 2;
      for (let y = 96; y < 680; y += 34) { g.beginPath(); g.moveTo(0, y); g.lineTo(512, y); g.stroke(); }
      g.fillStyle = '#23262e'; g.font = '700 38px "Courier New", monospace'; g.fillText('4 SECONDS AT A TIME', 28, 62);
      g.font = '700 27px "Courier New", monospace';
      for (let i = 0; i < 34; i++) {
        const x = i < 17 ? 30 : 282, y = 122 + (i % 17) * 32 + r() * 4;
        g.fillStyle = '#23262e'; g.fillText(`${time(i * 4)}-${time(i * 4 + 4)}`, x, y);
        g.strokeStyle = '#9c2a20'; g.lineWidth = 5; g.beginPath(); g.moveTo(x + 164, y - 10); g.lineTo(x + 174, y); g.lineTo(x + 194, y - 24 - r() * 6); g.stroke();
      }
    });
    const name = signTexture([
      { text: 'FOR ROOK', size: 84, color: '#1d2028' },
      { text: "It's the tower.", size: 36, color: '#23366b' },
      { text: "Whatever you do now, it's all right.", size: 28, color: '#23366b' },
    ], 512, 256, '#d9d2bd');
    const m = (map: THREE.Texture, glow: number) =>
      new THREE.MeshStandardMaterial({ map, roughness: 0.9, color: '#b8b4aa', emissive: '#ffffff', emissiveMap: map, emissiveIntensity: glow });
    return { dials: m(dials, 0.5), list: m(list, 0.05), label: m(name, 0.1) };
  }, []);
  // Lit until Rook turns the set off: inside (the door open), it is on while the tape runs.
  useFrame(() => {
    const off = useGame.getState().phase === 'scene' && live.open && !live.tape;
    dials.emissiveIntensity = off ? 0 : 0.5;
    dials.color.set(off ? '#57564f' : '#b8b4aa');
  });
  return (
    <>
      <mesh position={[VIEW.x - 1.5, DESK.y + 0.26, DESK.z + 0.105]} material={dials}><planeGeometry args={[1.06, 0.42]} /></mesh>
      <mesh position={[left + 0.18, 1.55, 7.3]} rotation-y={Math.PI / 2} material={list}><planeGeometry args={[0.72, 0.96]} /></mesh>
      <group position={[VIEW.x + 1.3, DESK.y + 0.06, DESK.z + 0.2]} rotation-y={-0.2}>
        <mesh><boxGeometry args={[0.3, 0.06, 0.3]} /><meshStandardMaterial color="#6d6556" roughness={0.9} /></mesh>
        <mesh position={[0, 0.032, 0.02]} rotation-x={-Math.PI / 2} material={label}><planeGeometry args={[0.27, 0.135]} /></mesh>
      </group>
    </>
  );
}

/** The door, shut until a scene opens it (Shot.open), then standing wide. */
function Door() {
  const hinge = useRef<THREE.Group>(null);
  const shape = useMemo(() => {
    const p: THREE.BufferGeometry[] = [], at = new THREE.Matrix4();
    box(p, at, '#4e6660', 0.07, DOOR.h, DOOR.w, 0, DOOR.h / 2, -DOOR.w / 2);
    for (const y of [0.55, 1.5]) box(p, at, '#435852', 0.09, 0.7, DOOR.w * 0.72, 0, y, -DOOR.w / 2);
    for (const s of [-1, 1]) box(p, at, '#a9a791', 0.05, 0.05, 0.14, s * 0.07, 1.02, -DOOR.w + 0.14);
    return mergeGeometries(p)!;
  }, []);
  useFrame(() => { hinge.current!.rotation.y = useGame.getState().phase === 'scene' && live.open ? -1.75 : 0; });
  return (
    <group ref={hinge} position={[right, 0.02, DOOR.z + DOOR.w / 2]}>
      <mesh geometry={shape} castShadow receiveShadow><meshStandardMaterial vertexColors roughness={0.7} /></mesh>
    </group>
  );
}

export function Relay() {
  const parts = useRelay();
  const concrete = useSurface('dirty_concrete', 0.24, 0.24);
  const glass = useMemo(() => new THREE.MeshStandardMaterial({ color: '#8fa4ae', roughness: 0.5, transparent: true, opacity: 0.22, depthWrite: false }), []);
  const lamp = useRef<THREE.PointLight>(null);
  // A desk lamp, left burning into the morning.
  useFrame(() => { lamp.current!.intensity = 3.4 + Math.sin(stage.time * 11) * 0.05; });
  return (
    <>
      <mesh geometry={parts.wall} castShadow receiveShadow><meshStandardMaterial {...concrete} vertexColors roughness={0.95} /></mesh>
      <mesh geometry={parts.plain} castShadow receiveShadow><meshStandardMaterial vertexColors roughness={0.7} metalness={0.1} /></mesh>
      <mesh geometry={parts.inside} receiveShadow><meshStandardMaterial vertexColors roughness={0.9} envMapIntensity={0.4} /></mesh>
      <Tapes />
      <Deck />
      <Papers />
      <Door />
      <Kai />
      <mesh position={[VIEW.x, VIEW.y + VIEW.h / 2, front]} material={glass}><planeGeometry args={[VIEW.w, VIEW.h]} /></mesh>
      <mesh position={[right, ROAD.y + ROAD.h / 2, ROAD.z]} rotation-y={Math.PI / 2} material={glass}><planeGeometry args={[ROAD.w, ROAD.h]} /></mesh>
      <pointLight ref={lamp} position={[VIEW.x + 0.1, 1.75, DESK.z + 0.5]} color="#ffbd7a" distance={5} decay={1.6} />
    </>
  );
}
