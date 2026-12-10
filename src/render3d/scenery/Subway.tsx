import { useFrame, useThree } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { useGame, type Quality } from '../../game/store';
import { box, Instances, signTexture, useSurface, worldUv } from '../kit';
import { applyMaterials } from '../cheap';
import { bake, hipsOf, PEOPLE_FILES, seated } from '../people';
import { seeded, stage, warmUp } from '../shared';

/*
 * Level 7: Kessler Avenue, a station on the city's underground line, with the power off. Rook stands on the middle of
 * three tracks, behind a low barricade. The field runs down the tracks toward the tunnels at the far end. The platform
 * is on the left, past the field; on the right, past a row of columns, the evacuation train for Camp Ardent stands where
 * it stopped on Sunday night. Behind Rook is the tunnel Rook came down: what comes from behind comes out of it.
 * Far down the middle tunnel is the end of the line: the rail yard, and Camp Ardent on its hill (the after scene).
 * Built from boxes merged by material, like the hospital: a handful of draw calls. Lit by a few lamps that still work.
 */

const HIGH = 4.8;           // the ceiling
const FRONT = 5;            // the wall behind Rook, with the tunnel Rook came down
const FAR = -25;            // the wall at the far end, with the tunnels on
const LEFT = -14.5;         // the platform's back wall
const EDGE = -9.6;          // the platform's edge; the zombies' field stays inside ±9
const RIGHT = 13.9;         // the wall behind the train
const PLATFORM = 1.05;      // the platform's height
/** The tracks in the field, and the train's. */
const TRACKS = [-5.5, 0, 5.5];
export const TRAIN_X = 11.6;
/** The train's three cars, from the far end: car 1 (the driver's cab at its far end), car 2, and car 3 nearest Rook. */
export const CARS = [{ from: -23.4, to: -14.8 }, { from: -14.3, to: -5.7 }, { from: -5.2, to: 3.4 }];
/** The tunnel behind Rook: what comes from behind walks out of it. */
export const BACK_TUNNEL = { from: FRONT, to: 20, half: 2.5 };
/** The far end of the middle tunnel, where it comes out into the rail yard, and the camp on its hill beyond. */
export const EXIT = -46;
export const CAMP = -78;
const TUNNEL = 2.6, TUNNEL_HIGH = 4.4;

type Part = 'tile' | 'concrete' | 'steel' | 'dark' | 'train' | 'wood' | 'paint';

function useStation() {
  return useMemo(() => {
    const p: Record<Part, THREE.BufferGeometry[]> = { tile: [], concrete: [], steel: [], dark: [], train: [], wood: [], paint: [] };
    const at = new THREE.Matrix4(), r = seeded(31);
    const length = FRONT - FAR, mid = (FRONT + FAR) / 2;

    // The platform on the left: a slab, its yellow edge line, and the tiled back wall with a green band.
    box(p.concrete, at, '#7c7a74', LEFT - EDGE, PLATFORM, length, (LEFT + EDGE) / 2, PLATFORM / 2, mid);
    box(p.paint, at, '#c9a227', 0.3, 0.02, length, EDGE - 0.2, PLATFORM + 0.01, mid);
    box(p.concrete, at, '#5d5b56', 0.12, 0.08, length, EDGE + 0.02, PLATFORM - 0.04, mid);
    box(p.tile, at, '#cfd2c8', 0.2, HIGH, length, LEFT - 0.1, HIGH / 2, mid);
    box(p.tile, at, '#2f6b55', 0.22, 0.3, length, LEFT - 0.1, 2.35, mid);
    box(p.tile, at, '#2f6b55', 0.22, 0.08, length, LEFT - 0.1, 1.9, mid);
    // The wall behind the train, and the ceiling, with steel beams across it.
    box(p.concrete, at, '#56554f', 0.2, HIGH, length, RIGHT + 0.1, HIGH / 2, mid);
    box(p.concrete, at, '#4a4945', RIGHT - LEFT, 0.2, length, (LEFT + RIGHT) / 2, HIGH + 0.1, mid);
    for (let z = FRONT - 1.2; z > FAR; z -= 2.5) box(p.steel, at, '#3a3c3d', RIGHT - LEFT, 0.3, 0.16, (LEFT + RIGHT) / 2, HIGH - 0.15, z);

    // Columns down the platform edge and between the field and the train.
    for (let z = 2.5; z > FAR + 1; z -= 5) {
      box(p.steel, at, '#4b5a5e', 0.36, HIGH, 0.36, EDGE - 1, HIGH / 2, z);
      box(p.steel, at, '#4b5a5e', 0.36, HIGH, 0.36, 9.55, HIGH / 2, z);
      box(p.paint, at, '#c9a227', 0.38, 0.5, 0.38, 9.55, 0.25, z);   // a yellow foot, so nothing walks into it
    }
    // Benches and a ticket machine on the platform.
    for (const z of [-4.5, -14.5]) {
      box(p.wood, at, '#6b4f36', 0.5, 0.06, 2.2, LEFT + 1.2, PLATFORM + 0.45, z);
      box(p.wood, at, '#6b4f36', 0.06, 0.45, 2.2, LEFT + 0.96, PLATFORM + 0.72, z);
      for (const dz of [-0.9, 0.9]) box(p.steel, at, '#2b2d2e', 0.4, 0.45, 0.06, LEFT + 1.2, PLATFORM + 0.22, z + dz);
    }
    box(p.steel, at, '#3b5f74', 0.7, 1.7, 0.9, LEFT + 0.5, PLATFORM + 0.85, -9.5);
    box(p.dark, at, '#101416', 0.05, 0.5, 0.6, LEFT + 0.87, PLATFORM + 1.25, -9.5);
    // The stairs up to the street, at the back of the platform.
    for (let i = 0; i < 12; i++) {
      const z = 0.6 + i * 0.36, y = PLATFORM + i * 0.22;
      box(p.concrete, at, '#6f6d67', 2.6, 0.22, 0.36, LEFT + 1.5, y + 0.11, z);
      box(p.concrete, at, '#6f6d67', 2.6, y, 0.36, LEFT + 1.5, y / 2, z);
    }
    box(p.steel, at, '#8a8d8a', 0.05, 0.05, 4.4, LEFT + 2.85, PLATFORM + 1.7, 2.6, -0.5);

    // The wall behind Rook, with the mouth of the tunnel Rook came down, and that tunnel.
    for (const [x1, x2] of [[LEFT, -TUNNEL], [TUNNEL, RIGHT]] as const) box(p.concrete, at, '#55534d', x2 - x1, HIGH, 0.3, (x1 + x2) / 2, HIGH / 2, FRONT + 0.15);
    box(p.concrete, at, '#55534d', TUNNEL * 2, HIGH - TUNNEL_HIGH, 0.3, 0, (HIGH + TUNNEL_HIGH) / 2, FRONT + 0.15);
    tunnel(p, at, FRONT, BACK_TUNNEL.to);
    box(p.dark, at, '#07090a', TUNNEL * 2, TUNNEL_HIGH, 0.2, 0, TUNNEL_HIGH / 2, BACK_TUNNEL.to + 0.1);

    // The far wall, with a tunnel mouth for each track. The middle one runs on to the end of the line.
    const mouths = [[-8, -3], [-2.6, 2.6], [3, 8], [9.9, 13.3]] as const;
    let x0 = LEFT;
    for (const [a, b] of mouths) {
      if (a > x0) box(p.concrete, at, '#55534d', a - x0, HIGH, 0.3, (x0 + a) / 2, HIGH / 2, FAR - 0.15);
      box(p.concrete, at, '#55534d', b - a, HIGH - TUNNEL_HIGH, 0.3, (a + b) / 2, (HIGH + TUNNEL_HIGH) / 2, FAR - 0.15);
      x0 = b;
    }
    box(p.concrete, at, '#55534d', RIGHT - x0, HIGH, 0.3, (x0 + RIGHT) / 2, HIGH / 2, FAR - 0.15);
    for (const [a, b] of [mouths[0], mouths[2], mouths[3]]) {
      // The other tunnels: a few metres of wall, then dark.
      box(p.dark, at, '#07090a', b - a, TUNNEL_HIGH, 0.2, (a + b) / 2, TUNNEL_HIGH / 2, FAR - 6);
      for (const x of [a, b]) box(p.concrete, at, '#3f3e3a', 0.2, TUNNEL_HIGH, 6, x, TUNNEL_HIGH / 2, FAR - 3);
      box(p.concrete, at, '#3f3e3a', b - a, 0.2, 6, (a + b) / 2, TUNNEL_HIGH, FAR - 3);
    }
    tunnel(p, at, EXIT, FAR);

    // Rails and sleepers: the three tracks in the field, the train's, and on through both tunnels.
    const rails = (x: number, from: number, to: number) => {
      const n = from - to;
      for (const s of [-0.72, 0.72]) box(p.steel, at, '#6c6660', 0.07, 0.14, n, x + s, 0.11, (from + to) / 2);
      for (let z = from - 0.35; z > to; z -= 0.7) box(p.wood, at, r() < 0.5 ? '#3d3127' : '#47392c', 2.5, 0.08, 0.24, x, 0.04, z);
    };
    for (const x of TRACKS) rails(x, FRONT, FAR - (x === 0 ? 0 : 6));
    rails(0, BACK_TUNNEL.to, FRONT);
    rails(0, FAR, EXIT - 40);
    rails(TRAIN_X, FRONT, FAR - 6);
    // The third rail beside each track, under its wooden cover board. Dead since Sunday.
    for (const x of TRACKS) {
      box(p.steel, at, '#5f5a54', 0.08, 0.1, length, x - 1.6, 0.2, mid);
      box(p.wood, at, '#5a4a38', 0.3, 0.03, length, x - 1.6, 0.3, mid);
    }

    // The evacuation train: three cars, doors half open, the driver's cab at the far end.
    for (const [i, car] of CARS.entries()) {
      const zc = (car.from + car.to) / 2, len = car.to - car.from, near = TRAIN_X - 1.4, far = TRAIN_X + 1.4;
      // Under the car, the body's ends and far side, roof and floor.
      box(p.dark, at, '#1a1c1d', 2.4, 0.7, len - 1, TRAIN_X, 0.55, zc);
      for (const [x, w] of [[0.62, 0.2], [-0.62, 0.2]] as const) box(p.dark, at, '#202223', w, 0.3, 0.5, TRAIN_X + x, 0.25, car.from + 1.4);
      box(p.train, at, '#8d9497', 2.8, 0.2, len, TRAIN_X, 3.65, zc);
      box(p.train, at, '#a4abad', 2.6, 0.12, len - 0.2, TRAIN_X, 3.8, zc);
      box(p.train, at, '#9aa1a3', 0.1, 2.5, len, far, 2.3, zc);
      for (const z of [car.from, car.to]) box(p.train, at, '#9aa1a3', 2.8, 2.5, 0.1, TRAIN_X, 2.3, z);
      box(p.wood, at, '#5c5448', 2.6, 0.06, len - 0.2, TRAIN_X, PLATFORM, zc);
      // Inside: benches down both sides, grab poles, a dim strip of emergency light along the ceiling.
      for (const x of [far - 0.35, near + 0.35]) {
        box(p.paint, at, i === 2 ? '#7a3b33' : '#3f5a7a', 0.45, 0.1, len - 0.6, x, PLATFORM + 0.42, zc);
        box(p.paint, at, i === 2 ? '#6a332c' : '#35506e', 0.08, 0.5, len - 0.6, x + (x > TRAIN_X ? 0.2 : -0.2), PLATFORM + 0.7, zc);
      }
      for (let z = car.from + 1.6; z < car.to - 1; z += 2.2) box(p.steel, at, '#b9bdbd', 0.04, 2.4, 0.04, TRAIN_X, 2.3, z);
      // The near side, toward the field: panels under and over the windows, posts between them, two doors.
      box(p.train, at, '#9aa1a3', 0.1, 0.85, len, near, PLATFORM + 0.43, zc);
      box(p.train, at, '#9aa1a3', 0.1, 0.65, len, near, 3.22, zc);
      box(p.paint, at, '#b3261e', 0.11, 0.12, len, near, PLATFORM + 0.72, zc);   // the red line along the cars
      const doors = [car.from + len * 0.25, car.from + len * 0.75];
      for (let z = car.from + 0.4; z < car.to; z += 1.55) {
        if (doors.some(d => Math.abs(z - d) < 1)) continue;
        box(p.train, at, '#9aa1a3', 0.12, 1.05, 0.18, near, 2.38, z);
      }
      for (const d of doors) {
        // Car 3's doors are shut; the others stand half open.
        const open = i === 2 ? 0 : 0.42;
        for (const s of [-1, 1]) box(p.train, at, '#8a9194', 0.08, 2.1, 0.66, near + 0.02, PLATFORM + 1.08, d + s * (0.33 + open));
        box(p.dark, at, '#2b2f31', 0.1, 0.1, 1.5, near, PLATFORM + 2.15, d);
      }
      // The cab: a sloped front with two windows and a lamp.
      if (i === 0) {
        box(p.train, at, '#9aa1a3', 2.8, 2.5, 0.3, TRAIN_X, 2.3, car.from - 0.1);
        box(p.dark, at, '#0d1113', 0.9, 0.7, 0.05, TRAIN_X - 0.6, 2.75, car.from - 0.27);
        box(p.dark, at, '#0d1113', 0.9, 0.7, 0.05, TRAIN_X + 0.6, 2.75, car.from - 0.27);
      }
    }

    // The end of the line: the middle tunnel comes out into the rail yard. Gravel, a fence, and the camp on its hill.
    box(p.concrete, at, '#3a3b38', 60, 0.1, 50, 0, -0.05, EXIT - 25);
    box(p.concrete, at, '#2f302d', 40, 3, 16, 0, 1.2, CAMP - 2, 0.12);                 // the rise the camp is on
    for (let x = -18; x <= 18; x += 3) box(p.steel, at, '#45484a', 0.1, 2.6, 0.1, x, 1.3, CAMP + 12);
    for (const y of [0.9, 1.7, 2.5]) box(p.steel, at, '#5a5e60', 36, 0.03, 0.03, 0, y, CAMP + 12);
    for (let x = -16; x <= 16; x += 0.5) box(p.steel, at, '#3c3f41', 0.02, 2.4, 0.02, x, 1.4, CAMP + 12);   // the wire, in strands
    // Huts, tents and the watchtower on the rise.
    for (const [x, w] of [[-11, 6], [-3, 5], [7, 7], [14, 4]] as const) box(p.dark, at, '#2a2e2b', w, 2.6, 4, x, 3.2, CAMP - 2);
    for (const x of [-7, 2.5]) box(p.paint, at, '#3c4a35', 3.2, 1.6, 3.2, x, 2.6, CAMP + 2);
    for (const [dx, dz] of [[-0.9, -0.9], [0.9, -0.9], [-0.9, 0.9], [0.9, 0.9]] as const) box(p.steel, at, '#2b2e30', 0.15, 7, 0.15, -15 + dx, 4.2, CAMP + 4 + dz);
    box(p.dark, at, '#222628', 2.6, 1.6, 2.6, -15, 8.4, CAMP + 4);
    box(p.dark, at, '#1b1e20', 3.2, 0.2, 3.2, -15, 9.3, CAMP + 4);
    // Boxcars standing in the yard, left and right of the line.
    for (const [x, z] of [[-7, EXIT - 9], [8, EXIT - 13]] as const) {
      box(p.dark, at, '#3b2a22', 2.8, 2.8, 11, x, 2, z);
      box(p.dark, at, '#1c1d1e', 2.3, 0.6, 10, x, 0.4, z);
    }

    const merged = Object.fromEntries(Object.entries(p).map(([k, list]) => {
      const g = mergeGeometries(list)!;
      for (const x of list) x.dispose();
      return [k, worldUv(g)];
    })) as Record<Part, THREE.BufferGeometry>;
    return merged;
  }, []);
}

/** A tunnel's walls and roof along the middle track, between two z. Arched by its corner pieces. */
function tunnel(p: Record<Part, THREE.BufferGeometry[]>, at: THREE.Matrix4, from: number, to: number) {
  const n = to - from, z = (from + to) / 2;
  for (const s of [-1, 1]) {
    box(p.concrete, at, '#3f3e3a', 0.3, TUNNEL_HIGH - 0.6, n, s * (TUNNEL + 0.15), (TUNNEL_HIGH - 0.6) / 2, z);
    box(p.concrete, at, '#3f3e3a', 0.3, 1.4, n, s * (TUNNEL - 0.35), TUNNEL_HIGH - 0.2, z, 0, s * 0.8);
    // A cable run along the wall, and a narrow walkway.
    box(p.dark, at, '#1d1f20', 0.1, 0.1, n, s * (TUNNEL - 0.05), 2.4, z);
    box(p.concrete, at, '#4a4945', 0.5, 0.4, n, s * (TUNNEL - 0.25), 0.2, z);
  }
  box(p.concrete, at, '#3f3e3a', TUNNEL * 2, 0.3, n, 0, TUNNEL_HIGH + 0.15, z);
}

/** Track ballast: grey stones, darker between the sleepers. Painted once. */
function useBallast() {
  return useMemo(() => {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d')!, r = seeded(13);
    g.fillStyle = '#4a4846'; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 2600; i++) {
      const k = 40 + r() * 70;
      g.fillStyle = `rgb(${k + 6},${k + 4},${k})`;
      g.beginPath(); g.ellipse(r() * 256, r() * 256, 1.5 + r() * 3, 1.2 + r() * 2.4, r() * 3, 0, 7); g.fill();
    }
    for (let i = 0; i < 60; i++) {   // oil and rust stains
      g.fillStyle = `rgba(${r() < 0.5 ? '40,26,16' : '20,20,20'},${0.15 + r() * 0.2})`;
      g.beginPath(); g.arc(r() * 256, r() * 256, 4 + r() * 14, 0, 7); g.fill();
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(9, 40);
    t.anisotropy = 4;
    return t;
  }, []);
}

/** A sign on a wall, lit a little from within so it can be read. */
function Sign({ lines, at, turn = 0, size, background, glow = 0.12, basic = false }: {
  lines: Parameters<typeof signTexture>[0]; at: [number, number, number]; turn?: number; size: [number, number]; background: string; glow?: number; basic?: boolean;
}) {
  const material = useMemo(() => {
    const map = signTexture(lines, 1024, Math.round((1024 * size[1]) / size[0]), background);
    if (basic) return new THREE.MeshBasicMaterial({ map, color: new THREE.Color(1.4, 1.4, 1.4), toneMapped: false });
    return new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: '#ffffff', emissiveIntensity: glow, roughness: 0.8 });
  }, [lines, size, background, glow, basic]);
  return <mesh position={at} rotation-y={turn} material={material}><planeGeometry args={size} /></mesh>;
}

const NAME = [{ text: 'KESSLER AVENUE', size: 120, color: '#ffffff' }];
const LINE = [{ text: 'CITY LINE · EASTBOUND', size: 70, color: '#ffffff' }, { text: 'END OF LINE: ARDENT YARD', size: 46, color: '#f0c54a' }];
const STREET = [{ text: '↑ STREET', size: 110, color: '#ffffff' }];
const EVAC = [
  { text: 'EVAC TRAIN', size: 70, color: '#151515' }, { text: 'CAMP ARDENT', size: 70, color: '#151515' },
  { text: 'NO RADIOS', size: 96, color: '#a81d16' }, { text: 'BY ORDER', size: 40, color: '#333' },
];
const BOARD = [{ text: 'EVACUATION · CAMP ARDENT', size: 64, color: '#ffb02e' }];
const CAMP_SIGN = [{ text: 'CAMP ARDENT', size: 110, color: '#f2f2ea' }, { text: 'MILITARY AREA · NO ENTRY', size: 54, color: '#f0c54a' }];

/** "3", chalked on car 3's shut doors. */
function Chalk() {
  const material = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d')!;
    g.fillStyle = g.strokeStyle = 'rgba(240,240,232,.85)'; g.lineWidth = 5; g.lineCap = 'round';
    g.font = '700 104px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('3', 64, 68);
    g.beginPath(); g.moveTo(10, 120); g.lineTo(118, 120); g.stroke();   // underlined: the car they shut
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({ map: t, transparent: true, depthWrite: false, emissiveMap: t, emissive: '#ffffff', emissiveIntensity: 0.15 });
  }, []);
  const car = CARS[2]!, len = car.to - car.from;
  return <>{[car.from + len * 0.25, car.from + len * 0.75].map(z => (
    <mesh key={z} position={[TRAIN_X - 1.45, PLATFORM + 1.25, z]} rotation-y={-Math.PI / 2} material={material}><planeGeometry args={[0.7, 0.7]} /></mesh>
  ))}</>;
}

/** The train's windows: grimy glass, with the dim emergency light inside showing through. One mesh. */
function Windows() {
  const geometry = useMemo(() => {
    const list: THREE.BufferGeometry[] = [];
    for (const car of CARS) {
      const len = car.to - car.from, doors = [car.from + len * 0.25, car.from + len * 0.75];
      for (let z = car.from + 0.4; z < car.to - 0.4; z += 1.55) {
        if (doors.some(d => Math.abs(z + 0.78 - d) < 1.1)) continue;
        const g = new THREE.PlaneGeometry(1.36, 1.0).rotateY(-Math.PI / 2).translate(TRAIN_X - 1.42, 2.38, z + 0.78);
        list.push(g);
      }
      for (const d of doors) list.push(new THREE.PlaneGeometry(0.5, 0.8).rotateY(-Math.PI / 2).translate(TRAIN_X - 1.38, 2.45, d));
    }
    return mergeGeometries(list)!;
  }, []);
  return (
    <mesh geometry={geometry} renderOrder={2}>
      <meshStandardMaterial color="#6f8580" transparent opacity={0.32} roughness={0.15} metalness={0.2} depthWrite={false} />
    </mesh>
  );
}

/** The strips of light along the ceiling: most are dead; a few still glow, and one flickers. */
function CeilingLights() {
  const { on, off, flicker } = useMemo(() => {
    const on: THREE.Matrix4[] = [], off: THREE.Matrix4[] = [], flicker: THREE.Matrix4[] = [];
    const r = seeded(9);
    for (let z = FRONT - 2.4; z > FAR + 1; z -= 5) for (const x of [-11.8, -4, 3.5]) {
      const m = new THREE.Matrix4().makeTranslation(x, HIGH - 0.35, z);
      if (x === 3.5 && Math.abs(z + 12.4) < 1) flicker.push(m);
      else ((x === -4 && z > -20) || r() < 0.3 ? on : off).push(m);
    }
    return { on, off, flicker };
  }, []);
  const shape = useMemo(() => new THREE.BoxGeometry(0.25, 0.08, 2.2), []);
  const flickering = useMemo(() => new THREE.MeshBasicMaterial({ color: '#e8efe6', toneMapped: false }), []);
  useFrame(() => {
    const t = stage.time, k = Math.sin(t * 27) > 0.55 || Math.sin(t * 1.9) > 0.85 ? 0.12 : 1.3;
    flickering.color.setRGB(0.9 * k, 0.95 * k, 0.9 * k);
  });
  return (
    <>
      <Instances geometry={shape} matrices={on}><meshBasicMaterial color={[1.25, 1.3, 1.2]} toneMapped={false} /></Instances>
      <Instances geometry={shape} matrices={off}><meshStandardMaterial color="#77796f" roughness={0.4} /></Instances>
      <Instances geometry={shape} matrices={flicker} material={flickering} />
    </>
  );
}

/** Small glowing things: the red signal at the far tunnel, the train's dim inside light, the blue lamps along the tunnel. */
function Glows() {
  const lamps = useMemo(() => {
    const out: THREE.Matrix4[] = [];
    for (let z = FAR - 4; z > EXIT + 2; z -= 7) for (const s of [-1, 1]) out.push(new THREE.Matrix4().makeTranslation(s * (TUNNEL - 0.1), 2.9, z));
    for (let z = FRONT + 4; z < BACK_TUNNEL.to; z += 7) out.push(new THREE.Matrix4().makeTranslation(TUNNEL - 0.1, 2.9, z));
    return out;
  }, []);
  const dot = useMemo(() => new THREE.SphereGeometry(0.07, 10, 8), []);
  const strip = useMemo(() => {
    const list = CARS.map(c => new THREE.BoxGeometry(0.2, 0.04, c.to - c.from - 0.8).translate(TRAIN_X, 3.5, (c.from + c.to) / 2));
    return mergeGeometries(list)!;
  }, []);
  return (
    <>
      <mesh position={[1.9, 3.3, FAR + 0.05]}><boxGeometry args={[0.36, 0.9, 0.12]} /><meshStandardMaterial color="#111" /></mesh>
      <mesh position={[1.9, 3.5, FAR + 0.13]}><sphereGeometry args={[0.11, 14, 10]} /><meshBasicMaterial color={[6, 0.5, 0.3]} toneMapped={false} /></mesh>
      <mesh position={[1.9, 3.15, FAR + 0.13]}><sphereGeometry args={[0.11, 14, 10]} /><meshBasicMaterial color="#1b1f1c" /></mesh>
      <mesh geometry={strip}><meshBasicMaterial color={[1.6, 1.15, 0.6]} toneMapped={false} /></mesh>
      <Instances geometry={dot} matrices={lamps}><meshBasicMaterial color={[0.6, 1.2, 2.4]} toneMapped={false} /></Instances>
      {/* Camp Ardent's floodlights, still on, on the rise beyond the yard. */}
      {[[-15, 9.6, CAMP + 4.6], [-10, 5.4, CAMP + 0.5], [6, 5.4, CAMP + 0.5], [15, 5.2, CAMP + 0.5]].map(([x, y, z], i) => (
        <mesh key={i} position={[x!, y!, z!]}><sphereGeometry args={[0.35, 14, 10]} /><meshBasicMaterial color={[8, 7.4, 6]} toneMapped={false} fog={false} /></mesh>
      ))}
    </>
  );
}

/**
 * The station's own light, and most of it: three platform lamps that still work over the field, the train's dim
 * emergency light, and the red signal at the far end. Between them the tracks fall into shadow.
 */
function StationLights() {
  const flick = useRef<THREE.PointLight>(null);
  useFrame(() => {
    const t = stage.time;
    flick.current!.intensity = Math.sin(t * 27) > 0.55 || Math.sin(t * 1.9) > 0.85 ? 1.5 : 9;
  });
  return (
    <>
      <pointLight position={[-3, 4.2, -3.6]} color="#e2ecdf" intensity={8} distance={11} decay={1.3} />
      <pointLight ref={flick} position={[3.5, 4.2, -12.4]} color="#e2ecdf" intensity={9} distance={12} decay={1.3} />
      <pointLight position={[-4, 4.2, -18.5]} color="#e2ecdf" intensity={7} distance={11} decay={1.3} />
      <pointLight position={[TRAIN_X - 0.2, 3.2, -0.8]} color="#ffb860" intensity={5} distance={7} decay={1.5} />
      <pointLight position={[1.9, 3.4, FAR + 1]} color="#ff3a28" intensity={5} distance={7} decay={1.5} />
      {/* Cold light down the tunnel behind Rook, so whatever walks out of it can be seen when he turns. */}
      <pointLight position={[0, 3.4, FRONT + 2.5]} color="#9fc0e0" intensity={7} distance={13} decay={1.2} />
    </>
  );
}

/** Water standing between the sleepers, shining a little in the lamplight. */
function Puddles() {
  const spots: [number, number, number, number][] = [[-3.2, -6, 2.2, 1.2], [2.4, -14, 1.6, 0.9], [6.8, -3.5, 1.2, 0.8], [0.6, EXIT + 6, 1.8, 1]];
  return <>{spots.map(([x, z, w, d], i) => (
    <mesh key={i} rotation-x={-Math.PI / 2} position={[x, 0.012, z]} scale={[w, d, 1]}>
      <circleGeometry args={[1, 24]} />
      <meshStandardMaterial color="#101415" roughness={0.05} metalness={0.4} transparent opacity={0.75} depthWrite={false} />
    </mesh>
  ))}</>;
}

/**
 * The people still on the train: passengers who never got off, sitting where they were when the doors closed between
 * the cars, in car 3 nearest Rook. Real people, posed once and baked (render3d/people.ts), seen through the glass and
 * lit a little from within so they read as people, not grey shapes.
 */
const ON_BENCH: [model: number, z: number, lean: number][] = [[0, -0.2, 0], [2, -1.5, 0.08], [3, -3.6, -0.06], [1, -9.4, 0]];

function usePassengers(models: THREE.Object3D[]) {
  return useMemo(() => {
    const byMaterial = new Map<THREE.Material, THREE.BufferGeometry[]>();
    for (const [type, z, lean] of ON_BENCH) {
      // On the far bench, facing across the car toward the field.
      const yaw = -Math.PI / 2 + lean, scale = 0.96, hips = hipsOf(models[type]!, yaw, scale, seated);
      const place = new THREE.Matrix4().makeTranslation(TRAIN_X + 0.98 - hips.x, PLATFORM + 0.56 - hips.y, z - hips.z);
      for (const { geometry, material } of bake(models[type]!, yaw, scale, seated, place).parts) {
        const list = byMaterial.get(material) ?? [];
        list.push(geometry);
        byMaterial.set(material, list);
      }
    }
    return [...byMaterial].map(([material, list]) => {
      const geometry = mergeGeometries(list)!;
      for (const g of list) g.dispose();
      const lit = (material as THREE.MeshStandardMaterial).clone();
      lit.emissive.set('#ffd9b0'); lit.emissiveMap = lit.map; lit.emissiveIntensity = 0.14;
      return { geometry, material: lit as THREE.Material };
    });
  }, [models]);
}

function Passengers({ quality }: { quality: Quality }) {
  const files = useGLTF(PEOPLE_FILES, false, true);
  const models = useMemo(() => files.map(m => m.scene), files.map(m => m.scene));   // eslint-disable-line react-hooks/exhaustive-deps
  const people = usePassengers(models);
  const group = useRef<THREE.Group>(null);
  useEffect(() => { applyMaterials(group.current!, quality === 'low'); }, [quality, people]);
  const { gl, camera, scene } = useThree(), playing = useGame(s => s.phase === 'playing');
  useEffect(() => { if (playing) warmUp(gl, group.current!, camera, scene); }, [playing, quality, people, gl, camera, scene]);
  return <group ref={group}>{people.map((p, i) => <mesh key={i} geometry={p.geometry} material={p.material} />)}</group>;
}

export function Subway({ quality }: { quality: Quality }) {
  const station = useStation(), ballast = useBallast();
  const concrete = useSurface('dirty_concrete', 0.3, 0.3), metal = useSurface('painted_metal_shutter', 0.8, 0.8);
  return (
    <>
      <mesh rotation-x={-Math.PI / 2} position={[(LEFT + RIGHT) / 2, 0, (BACK_TUNNEL.to + EXIT) / 2]} receiveShadow>
        <planeGeometry args={[RIGHT - LEFT, BACK_TUNNEL.to - EXIT]} />
        <meshStandardMaterial map={ballast} roughness={0.95} envMapIntensity={0.2} />
      </mesh>
      <mesh geometry={station.tile} receiveShadow><meshStandardMaterial normalMap={concrete.normalMap} vertexColors roughness={0.35} /></mesh>
      <mesh geometry={station.concrete} receiveShadow><meshStandardMaterial {...concrete} vertexColors roughness={0.95} /></mesh>
      <mesh geometry={station.steel} castShadow receiveShadow><meshStandardMaterial {...metal} vertexColors roughness={0.55} metalness={0.5} /></mesh>
      <mesh geometry={station.dark}><meshStandardMaterial vertexColors roughness={0.9} /></mesh>
      <mesh geometry={station.train} castShadow receiveShadow><meshStandardMaterial normalMap={metal.normalMap} vertexColors roughness={0.45} metalness={0.55} /></mesh>
      <mesh geometry={station.wood} receiveShadow><meshStandardMaterial vertexColors roughness={0.9} /></mesh>
      <mesh geometry={station.paint} receiveShadow><meshStandardMaterial vertexColors roughness={0.7} /></mesh>
      <Windows />
      <Passengers quality={quality} />
      <Chalk />
      {[-3, -11, -19].map(z => <Sign key={z} lines={NAME} at={[LEFT + 0.02, 3.05, z]} turn={Math.PI / 2} size={[4.2, 0.62]} background="#1f3d33" />)}
      <Sign lines={LINE} at={[0, 3.9, FAR + 0.02]} size={[4.6, 0.72]} background="#1f3d33" />
      <Sign lines={STREET} at={[LEFT + 1.5, 4.1, 4.85]} turn={Math.PI} size={[1.8, 0.45]} background="#1f3d33" />
      <Sign lines={EVAC} at={[-10.6 + 0.19, 1.85, -7.5]} turn={Math.PI / 2} size={[0.32, 0.42]} background="#efeadb" glow={0.1} />
      <Sign lines={EVAC} at={[9.55 - 0.19, 1.6, -2.5]} turn={-Math.PI / 2} size={[0.32, 0.42]} background="#efeadb" glow={0.1} />
      {CARS.map((c, i) => (
        <Sign key={i} lines={BOARD} at={[TRAIN_X - 1.47, 3.2, c.from + (c.to - c.from) * 0.5]} turn={-Math.PI / 2} size={[3.4, 0.3]} background="#120a02" basic />
      ))}
      <Sign lines={CAMP_SIGN} at={[0, 2.2, CAMP + 12.1]} size={[3.6, 1]} background="#2d3a2a" glow={0.35} />
      <CeilingLights />
      <Glows />
      <StationLights />
      <Puddles />
    </>
  );
}
