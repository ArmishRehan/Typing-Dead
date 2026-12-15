import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { inMenus, useGame, type Quality } from '../../game/store';
import { box, Instances, signTexture, useSurface, worldUv } from '../kit';
import { seeded, stage } from '../shared';
import { Hall as FightHall } from './Hall';
import { live } from '../../story/live';

/*
 * Level 5: inside Harrow Creek School, the long hallway from the front doors to the hall, with the power out.
 * Lockers down both walls, classroom doors, the projection booth's door, dead lights on the ceiling.
 * Rook stands with the front doors behind; the hall's double doors are at the far end, where the singing is.
 * Built from boxes merged by material, like the town, so the whole hallway is a handful of draw calls.
 * There is almost no light: the flashlight (World.tsx) does the work.
 * The hall behind the far doors is where the Choir fight happens (Hall.tsx): when the boss appears, Rook has gone through
 * the doors, and the hall is shown in place of the hallway.
 */

const WALL = 10.6;         // the side walls; the zombies' field stays inside ±9
const HIGH = 4.4;          // the ceiling
const FAR = -24;           // the wall with the hall doors
const FRONT = 8.5;         // the wall with the front doors, behind Rook
const DOOR_HALF = 1.8;     // half the width of the hall's doorway
const DOOR_TOP = 2.92;     // and its height

type Part = 'wall' | 'trim' | 'metal' | 'wood' | 'glass';

/** Where each door in the side walls is: [side, z, width]. The booth is the one left ajar, on the left. */
const DOORS: [number, number, number][] = [[-1, 3, 1.1], [-1, -6.5, 1.1], [-1, -16, 1.1], [1, -1.5, 1.1], [1, -11, 1.1], [1, -19.5, 1.1]];
export const BOOTH_Z = -16;

function useHallway() {
  return useMemo(() => {
    const p: Record<Part, THREE.BufferGeometry[]> = { wall: [], trim: [], metal: [], wood: [], glass: [] };
    const at = new THREE.Matrix4(), r = seeded(31);
    const length = FRONT - FAR, mid = (FRONT + FAR) / 2;
    // Walls: painted green below the rail, cream above. Ceiling and the two end walls.
    for (const s of [-1, 1]) {
      box(p.wall, at, '#56665a', 0.2, 1.25, length, s * (WALL + 0.1), 0.62, mid);
      box(p.wall, at, '#b3aa94', 0.2, HIGH - 1.25, length, s * (WALL + 0.1), 1.25 + (HIGH - 1.25) / 2, mid);
      box(p.trim, at, '#3b3a34', 0.06, 0.08, length, s * WALL, 1.27, mid);
      box(p.trim, at, '#2a2a26', 0.05, 0.14, length, s * WALL, 0.07, mid);
    }
    box(p.wall, at, '#8f8a7e', WALL * 2 + 0.4, 0.2, length, 0, HIGH + 0.1, mid);
    box(p.wall, at, '#56665a', WALL * 2, 1.25, 0.2, 0, 0.62, FRONT + 0.1);
    box(p.wall, at, '#b3aa94', WALL * 2, HIGH - 1.25, 0.2, 0, 1.25 + (HIGH - 1.25) / 2, FRONT + 0.1);
    // The far wall has a real opening for the hall's doors: the hall can be seen through the open one.
    const side = WALL - DOOR_HALF, sideX = (WALL + DOOR_HALF) / 2;
    for (const s of [-1, 1]) {
      box(p.wall, at, '#56665a', side, 1.25, 0.2, s * sideX, 0.62, FAR - 0.1);
      box(p.wall, at, '#b3aa94', side, HIGH - 1.25, 0.2, s * sideX, 1.25 + (HIGH - 1.25) / 2, FAR - 0.1);
    }
    box(p.wall, at, '#b3aa94', DOOR_HALF * 2, HIGH - DOOR_TOP, 0.2, 0, (HIGH + DOOR_TOP) / 2, FAR - 0.1);
    // Ceiling beams across the hallway.
    for (let z = FRONT - 3; z > FAR; z -= 6) box(p.trim, at, '#76726a', WALL * 2, 0.28, 0.3, 0, HIGH - 0.14, z);

    // Lockers along both walls, with gaps for the doors. A few stand open.
    const door = (s: number, z: number) => DOORS.some(([ds, dz, w]) => ds === s && Math.abs(z - dz) < w / 2 + 0.45);
    for (const s of [-1, 1]) {
      for (let z = FRONT - 1.2; z > FAR + 1; z -= 0.46) {
        if (door(s, z)) continue;
        const x = s * (WALL - 0.27), color = r() < 0.5 ? '#3d5a73' : '#3a566e';
        box(p.metal, at, '#2b3a46', 0.52, 0.12, 0.46, x, 0.06, z);
        box(p.metal, at, '#2b3a46', 0.52, 0.06, 0.46, x, 1.98, z);
        if (r() < 0.07) {
          // An open door, swung out into the hallway.
          const open = new THREE.Matrix4().makeRotationY(s * (0.9 + r() * 0.8)).premultiply(new THREE.Matrix4().makeTranslation(x - s * 0.26, 0, z + 0.21));
          box(p.metal, open, color, 0.02, 1.82, 0.42, 0, 1.03, -0.21);
          box(p.trim, at, '#0d1013', 0.4, 1.82, 0.4, x + s * 0.03, 1.03, z);
        } else {
          box(p.metal, at, color, 0.5, 1.82, 0.43, x, 1.03, z);
          for (const y of [1.72, 1.64, 1.56]) box(p.trim, at, '#1c2730', 0.02, 0.02, 0.26, x - s * 0.255, y, z);
          box(p.trim, at, '#8c9196', 0.03, 0.12, 0.03, x - s * 0.26, 1.1, z + 0.14);
        }
      }
    }
    // Classroom doors: wood, a narrow window, a frame. The booth's stands ajar.
    for (const [s, z, w] of DOORS) {
      const x = s * WALL;
      box(p.trim, at, '#2c2620', 0.12, 2.35, 0.09, x, 1.17, z - w / 2 - 0.045);
      box(p.trim, at, '#2c2620', 0.12, 2.35, 0.09, x, 1.17, z + w / 2 + 0.045);
      box(p.trim, at, '#2c2620', 0.12, 0.1, w + 0.18, x, 2.38, z);
      if (z === BOOTH_Z) {
        box(p.trim, at, '#050607', 0.05, 2.3, w, x + s * 0.06, 1.15, z);
        const open = new THREE.Matrix4().makeRotationY(-s * 0.75).premultiply(new THREE.Matrix4().makeTranslation(x, 0, z + w / 2));
        box(p.wood, open, '#7a5a3c', 0.05, 2.25, w, 0, 1.13, -w / 2);
      } else {
        box(p.wood, at, '#7a5a3c', 0.06, 2.25, w, x - s * 0.01, 1.13, z);
        box(p.glass, at, '#141c22', 0.07, 0.7, 0.22, x - s * 0.01, 1.6, z - w * 0.22);
        box(p.trim, at, '#b8b2a2', 0.07, 0.05, 0.12, x - s * 0.05, 1.05, z + w * 0.36);
      }
    }
    // The hall's double doors at the far end, one ajar.
    for (const s of [-1, 1]) box(p.trim, at, '#2c2620', 0.2, DOOR_TOP + 0.1, 0.3, s * (DOOR_HALF + 0.1), (DOOR_TOP + 0.1) / 2, FAR - 0.05);
    box(p.trim, at, '#2c2620', DOOR_HALF * 2 + 0.4, 0.2, 0.3, 0, DOOR_TOP + 0.1, FAR - 0.05);
    box(p.wood, at, '#6e4f34', 1.75, 2.9, 0.08, -0.9, 1.45, FAR + 0.12);
    const ajar = new THREE.Matrix4().makeRotationY(1.05).premultiply(new THREE.Matrix4().makeTranslation(1.78, 0, FAR + 0.12));
    box(p.wood, ajar, '#6e4f34', 1.75, 2.9, 0.08, -0.875, 1.45, 0);
    for (const x of [-1.25, -0.55]) box(p.glass, at, '#141c22', 0.3, 0.6, 0.1, x, 2.1, FAR + 0.13);
    // The front doors: two painted steel leaves, each a frame round one big pane, with a push bar and a
    // kick plate, under a glass transom. Seen from inside they stand dark against the moonlit yard.
    const steel = '#3f4c55', chrome = '#a7aaa8', fz = FRONT - 0.16;
    box(p.metal, at, steel, 0.18, 3.45, 0.24, -2.2, 1.725, FRONT - 0.12);   // jambs
    box(p.metal, at, steel, 0.18, 3.45, 0.24, 2.2, 1.725, FRONT - 0.12);
    box(p.metal, at, steel, 4.58, 0.16, 0.24, 0, 3.0, FRONT - 0.12);        // head, under the transom
    box(p.metal, at, steel, 4.58, 0.12, 0.24, 0, 3.5, FRONT - 0.12);        // top of the transom
    box(p.metal, at, steel, 0.08, 0.42, 0.2, 0, 3.25, FRONT - 0.12);
    for (const cx of [-1.06, 1.06]) {
      for (const dx of [-0.95, 0.95]) box(p.metal, at, steel, 0.16, 2.9, 0.07, cx + dx, 1.45, fz);   // stiles
      box(p.metal, at, steel, 2.06, 0.16, 0.07, cx, 2.84, fz);                                       // top rail
      box(p.metal, at, steel, 2.06, 0.62, 0.07, cx, 0.31, fz);                                       // bottom rail
      box(p.metal, at, chrome, 1.78, 0.3, 0.012, cx, 0.24, fz - 0.04);                               // kick plate
      box(p.metal, at, chrome, 1.5, 0.05, 0.05, cx, 1.06, fz - 0.15);                                // push bar
      for (const dx of [-0.72, 0.72]) box(p.metal, at, steel, 0.06, 0.1, 0.14, cx + dx, 1.06, fz - 0.08);
      box(p.metal, at, steel, 0.12, 0.08, 0.03, cx - Math.sign(cx) * 0.9, 1.06, fz - 0.05);          // hinge side plate
    }
    // Fallen chairs and a music stand off to the sides, out of the zombies' way.
    for (const [x, z, a] of [[-9.6, -3, 0.4], [9.4, -14, 2.2], [-9.5, -20.5, 1.2], [9.7, 5, 0.9]] as const) {
      const chair = new THREE.Matrix4().makeRotationY(a).premultiply(new THREE.Matrix4().makeTranslation(x, 0, z));
      box(p.metal, chair, '#4a4e50', 0.42, 0.04, 0.42, 0, 0.45, 0);
      box(p.metal, chair, '#4a4e50', 0.42, 0.42, 0.04, 0, 0.7, -0.2);
      for (const [lx, lz] of [[-0.19, -0.19], [0.19, -0.19], [-0.19, 0.19], [0.19, 0.19]] as const) box(p.metal, chair, '#2d3133', 0.025, 0.45, 0.025, lx, 0.22, lz);
    }
    const merged = Object.fromEntries(Object.entries(p).map(([k, list]) => {
      const g = mergeGeometries(list)!;
      for (const x of list) x.dispose();
      return [k, worldUv(g)];
    })) as Record<Part, THREE.BufferGeometry>;
    return merged;
  }, []);
}

/** Linoleum tiles, cream and grey, scuffed. Painted here, so nothing is downloaded. */
function useFloor() {
  return useMemo(() => {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d')!, r = seeded(12);
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
      const light = (x + y) % 2 === 0, k = (r() - 0.5) * 14;
      g.fillStyle = light ? `rgb(${196 + k},${190 + k},${172 + k})` : `rgb(${104 + k},${108 + k},${104 + k})`;
      g.fillRect(x * 64, y * 64, 64, 64);
    }
    for (let i = 0; i < 260; i++) {
      g.fillStyle = `rgba(30,26,20,${r() * 0.12})`;
      g.fillRect(r() * 256, r() * 256, 1 + r() * 9, 1 + r() * 2);
    }
    g.strokeStyle = 'rgba(20,20,18,.45)'; g.lineWidth = 1;
    for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(i * 64, 0); g.lineTo(i * 64, 256); g.moveTo(0, i * 64); g.lineTo(256, i * 64); g.stroke(); }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set((WALL * 2) / 2.4, (FRONT - FAR) / 2.4);
    t.anisotropy = 4;
    return t;
  }, []);
}

/** Children's drawings of acorns and trees, pinned to a cork board. */
function useBoard() {
  return useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 192;
    const g = c.getContext('2d')!, r = seeded(44);
    g.fillStyle = '#8a6a44'; g.fillRect(0, 0, 512, 192);
    const papers = ['#efe8d6', '#e6d9a8', '#d9e4ea', '#f0d8d0', '#e2ecd2'];
    for (let i = 0; i < 11; i++) {
      const x = 14 + i * 45 + (r() - 0.5) * 10, y = 16 + (i % 2) * 70 + (r() - 0.5) * 12, w = 54, h = 66;
      g.save(); g.translate(x + w / 2, y + h / 2); g.rotate((r() - 0.5) * 0.2);
      g.fillStyle = papers[i % papers.length]!; g.fillRect(-w / 2, -h / 2, w, h);
      g.fillStyle = i % 3 ? '#4f8a3c' : '#8a5a2a';
      g.beginPath(); g.arc(0, -6, 15, 0, 7); g.fill();
      g.fillStyle = '#6b4a2e'; g.fillRect(-3, 6, 6, 18);
      g.fillStyle = '#c0392b'; g.beginPath(); g.arc(0, -h / 2 + 4, 3, 0, 7); g.fill();
      g.restore();
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, []);
}

const POSTER = [
  { text: 'THE ACORN AND THE OAK', size: 64, color: '#2a2218' },
  { text: 'THIRD GRADE PLAY · WITH THE PARENT CHOIR', size: 30, color: '#4a3a26' },
  { text: 'SUNDAY 9 PM · IN THE HALL', size: 40, color: '#7a2f20' },
];
const HALL = [{ text: 'HALL', size: 150, color: '#e8e0cc' }];
const BOOTH = [{ text: 'PROJECTION BOOTH', size: 72, color: '#e8e0cc' }, { text: 'STAFF ONLY', size: 44, color: '#c9a64a' }];
const EXIT = [{ text: 'EXIT', size: 170, color: '#ff4a3a' }];

/** A sign only the flashlight shows, with a little light of its own so it can be read in the beam. */
function Plaque({ lines, at, turn = 0, size, background, glow = 0.08 }: {
  lines: Parameters<typeof signTexture>[0]; at: [number, number, number]; turn?: number; size: [number, number]; background: string; glow?: number;
}) {
  const material = useMemo(() => {
    const map = signTexture(lines, 1024, Math.round((1024 * size[1]) / size[0]), background);
    return new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: '#ffffff', emissiveIntensity: glow, roughness: 0.85 });
  }, [lines, size, background, glow]);
  return <mesh position={at} rotation-y={turn} material={material}><planeGeometry args={size} /></mesh>;
}

/** Emergency exit signs run on batteries: the only lights left. Red, and dimming. */
function ExitSigns() {
  const material = useMemo(() => {
    const map = signTexture(EXIT, 512, 192, '#160404');
    return new THREE.MeshBasicMaterial({ map, color: new THREE.Color(1.6, 1.2, 1.2), toneMapped: false });
  }, []);
  useFrame(() => {
    // The battery is nearly gone: now and then it flickers.
    const k = Math.sin(stage.time * 23) > 0.96 && Math.sin(stage.time * 0.7) > 0.5 ? 0.45 : 1.35;
    material.color.setRGB(k * 1.2, k, k);
  });
  return (
    <>
      <mesh position={[0, 3.45, FAR + 0.13]} material={material}><planeGeometry args={[0.8, 0.3]} /></mesh>
      <mesh position={[0, 3.74, FRONT - 0.13]} rotation-y={Math.PI} material={material}><planeGeometry args={[0.8, 0.3]} /></mesh>
    </>
  );
}

/**
 * Through the hall's open door: the hall itself, painted, since the room is only built once Rook goes in (Hall.tsx).
 * The dark rows of seats down to the stage, the curtain lit by the battery light, the Choir small against it.
 */
function Doorway() {
  const material = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 384;
    const g = c.getContext('2d')!;
    g.fillStyle = '#060504'; g.fillRect(0, 0, 256, 384);
    // The stage light's glow, spilling onto the ceiling and floor.
    const glow = g.createRadialGradient(128, 210, 8, 128, 210, 190);
    glow.addColorStop(0, 'rgba(150,62,30,0.55)'); glow.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = glow; g.fillRect(0, 0, 256, 384);
    // The curtain, far off, and the stage under it.
    g.fillStyle = '#8a2a16'; g.fillRect(82, 168, 92, 58);
    g.fillStyle = 'rgba(0,0,0,0.35)';
    for (let x = 86; x < 174; x += 7) g.fillRect(x, 168, 2, 58);
    g.fillStyle = '#2b1810'; g.fillRect(74, 226, 108, 10);
    // The Choir: small dark figures against the curtain.
    g.fillStyle = '#0b0807';
    for (const [x, h] of [[96, 30], [108, 32], [119, 29], [128, 34], [138, 30], [149, 32], [160, 29]] as const) {
      g.fillRect(x - 3, 226 - h + 7, 6, h - 7);
      g.beginPath(); g.arc(x, 226 - h + 4, 3.6, 0, Math.PI * 2); g.fill();
    }
    // Rows of seats, coming closer, and the aisle down the middle.
    for (let i = 0; i < 9; i++) {
      const y = 246 + i * i * 1.6 + i * 6, w = 70 + i * 22, hh = 3 + i * 0.9;
      g.fillStyle = `rgba(20,16,14,${0.9 - i * 0.04})`;
      g.fillRect(128 - w, y, w - 8 - i, hh); g.fillRect(128 + 8 + i, y, w - 8 - i, hh);
    }
    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshBasicMaterial({ map, toneMapped: false });
  }, []);
  useFrame(() => {
    // The battery light breathes, as in the hall.
    material.color.setScalar(0.85 + Math.sin(stage.time * 1.3) * 0.07);
  });
  return <mesh position={[0, DOOR_TOP / 2, FAR - 0.35]} material={material}><planeGeometry args={[DOOR_HALF * 2, DOOR_TOP]} /></mesh>;
}

/** The yard through the front doors' glass, behind Rook: a moonlit sky, the gates, the trees. Painted here. */
function useYard(dawn: boolean) {
  return useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 192;
    const g = c.getContext('2d')!;
    const sky = g.createLinearGradient(0, 0, 0, 120);
    if (dawn) { sky.addColorStop(0, '#9fb4cc'); sky.addColorStop(0.6, '#f1d3ab'); sky.addColorStop(1, '#ffc27e'); }
    else { sky.addColorStop(0, '#16233a'); sky.addColorStop(1, '#41607e'); }
    g.fillStyle = sky; g.fillRect(0, 0, 256, 120);
    g.fillStyle = dawn ? '#fff3d8' : '#d8e4ee';
    g.beginPath(); g.arc(196, dawn ? 88 : 30, dawn ? 13 : 9, 0, Math.PI * 2); g.fill();   // the moon, or the sun coming up
    g.fillStyle = dawn ? '#4d4a44' : '#0d141c';   // trees along the far side of the yard
    for (let x = -10; x < 270; x += 22) { g.beginPath(); g.arc(x, 112 - (x * 7 % 13), 16 + (x % 5), 0, Math.PI * 2); g.fill(); }
    const ground = g.createLinearGradient(0, 112, 0, 192);
    ground.addColorStop(0, dawn ? '#c9a37c' : '#2a3a48'); ground.addColorStop(1, dawn ? '#6f6050' : '#141b22');
    g.fillStyle = ground; g.fillRect(0, 112, 256, 80);
    g.fillStyle = dawn ? '#e2c19a' : '#33465a'; g.beginPath(); g.moveTo(108, 192); g.lineTo(148, 192); g.lineTo(132, 114); g.lineTo(124, 114); g.fill();   // the path
    g.fillStyle = '#080c10';   // the open gates
    g.fillRect(100, 92, 5, 24); g.fillRect(151, 92, 5, 24);
    for (let x = 60; x < 100; x += 5) g.fillRect(x, 98, 1.5, 17);
    for (let x = 158; x < 200; x += 5) g.fillRect(x, 98, 1.5, 17);
    g.fillRect(60, 98, 40, 2); g.fillRect(158, 98, 42, 2);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, [dawn]);
}

function FrontGlass() {
  const night = useYard(false), dawn = useYard(true), material = useRef<THREE.MeshBasicMaterial>(null);
  // The sun is only ever up in level 10's endings.
  useFrame(() => { material.current!.map = live.dawn ? dawn : night; });
  return (
    <mesh position={[0, 1.75, FRONT - 0.1]} rotation-y={Math.PI}>
      <planeGeometry args={[4.4, 3.5]} />
      <meshBasicMaterial ref={material} map={night} fog={false} />
    </mesh>
  );
}

/** Ceiling lights, dead. Two hang loose on their chains. */
function CeilingLights() {
  const { fittings, loose } = useMemo(() => {
    const fittings: THREE.Matrix4[] = [], loose: THREE.Matrix4[] = [];
    for (let z = FRONT - 1.5; z > FAR + 1; z -= 4.2) for (const x of [-3.6, 3.6]) {
      const hanging = (x < 0 && Math.abs(z + 11.1) < 1) || (x > 0 && Math.abs(z + 2.7) < 1);
      const m = new THREE.Matrix4().compose(new THREE.Vector3(x, hanging ? HIGH - 0.75 : HIGH - 0.08, z),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(hanging ? 0.5 : 0, 0, hanging ? 0.15 : 0)), new THREE.Vector3(1, 1, 1));
      (hanging ? loose : fittings).push(m);
    }
    return { fittings, loose };
  }, []);
  const shape = useMemo(() => new THREE.BoxGeometry(0.6, 0.1, 2.4), []);
  const material = <meshStandardMaterial color="#c9c6bc" roughness={0.5} />;
  return (
    <>
      <Instances geometry={shape} matrices={fittings}>{material}</Instances>
      <Instances geometry={shape} matrices={loose}>{material}</Instances>
    </>
  );
}

/** Programs from the play, dropped on the floor when everyone turned. Flat, so they never get in the way. */
function Programs({ count }: { count: number }) {
  const matrices = useMemo(() => {
    const r = seeded(77), out: THREE.Matrix4[] = [];
    for (let i = 0; i < count; i++) {
      const m = new THREE.Matrix4().compose(new THREE.Vector3((r() - 0.5) * 19, 0.006 + i * 0.0002, FRONT - 2 - r() * 28),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, r() * 6.28)), new THREE.Vector3(1, 1, 1));
      out.push(m);
    }
    return out;
  }, [count]);
  const shape = useMemo(() => new THREE.PlaneGeometry(0.21, 0.28), []);
  return <Instances geometry={shape} matrices={matrices}><meshStandardMaterial color="#e6dfcc" roughness={0.9} /></Instances>;
}

/** True once Rook has gone through the far doors: the game's boss is up, or a story shot is set in the hall. */
export function inHall(): boolean {
  const { engine, phase } = useGame.getState();
  if (phase === 'scene') return live.room === 'boss';
  return !!engine.boss && !inMenus(phase);
}

export function School({ quality }: { quality: Quality }) {
  const hallway = useRef<THREE.Group>(null), hall = useRef<THREE.Group>(null);
  useFrame(() => {
    // Both are drawn while the game loads, so every material is ready before the fight.
    if (!useGame.getState().ready) return;
    const there = inHall();
    hallway.current!.visible = !there;
    hall.current!.visible = there;
  });
  return (
    <>
      <group ref={hallway}><Hallway quality={quality} /></group>
      <group ref={hall}><FightHall quality={quality} /></group>
    </>
  );
}

function Hallway({ quality }: { quality: Quality }) {
  const parts = useHallway(), floor = useFloor(), board = useBoard();
  const plaster = useSurface('dirty_concrete', 0.35, 0.35), metal = useSurface('painted_metal_shutter', 0.9, 0.9), wood = useSurface('weathered_planks', 0.6, 0.6);
  return (
    <>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0, (FRONT + FAR) / 2]} receiveShadow>
        <planeGeometry args={[WALL * 2, FRONT - FAR]} />
        <meshStandardMaterial map={floor} roughness={0.32} metalness={0.05} envMapIntensity={0.4} />
      </mesh>
      <mesh geometry={parts.wall} receiveShadow><meshStandardMaterial {...plaster} vertexColors roughness={0.95} /></mesh>
      <mesh geometry={parts.trim} receiveShadow><meshStandardMaterial vertexColors roughness={0.8} /></mesh>
      <mesh geometry={parts.metal} castShadow receiveShadow><meshStandardMaterial {...metal} vertexColors roughness={0.55} metalness={0.35} /></mesh>
      <mesh geometry={parts.wood} castShadow receiveShadow><meshStandardMaterial {...wood} vertexColors roughness={0.8} /></mesh>
      <mesh geometry={parts.glass}><meshStandardMaterial vertexColors roughness={0.3} metalness={0.2} envMapIntensity={0.3} /></mesh>
      <mesh position={[-WALL + 0.02, 2.9, -9.6]} rotation-y={Math.PI / 2}><planeGeometry args={[4.4, 1.65]} /><meshStandardMaterial map={board} roughness={0.95} /></mesh>
      <Plaque lines={POSTER} at={[WALL - 0.02, 2.75, -6]} turn={-Math.PI / 2} size={[2.4, 1.2]} background="#e8dfcb" />
      <Plaque lines={HALL} at={[0, 3.45, FAR + 0.14]} size={[1.6, 0.5]} background="#2a2420" glow={0.05} />
      <Plaque lines={BOOTH} at={[-WALL + 0.02, 2.75, BOOTH_Z]} turn={Math.PI / 2} size={[1.4, 0.42]} background="#2a2420" glow={0.06} />
      <ExitSigns />
      <Doorway />
      <FrontGlass />
      <CeilingLights />
      <Programs count={quality === 'low' ? 40 : 90} />
    </>
  );
}
