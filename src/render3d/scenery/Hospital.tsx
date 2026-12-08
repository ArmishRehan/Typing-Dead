import { useFrame, useThree } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { useGame, type Quality } from '../../game/store';
import { box, Instances, signTexture, useSurface, worldUv } from '../kit';
import { applyMaterials } from '../cheap';
import { bake, hipsOf, PEOPLE_FILES, resting, seated } from '../people';
import { seeded, stage, warmUp } from '../shared';
import { greenSplat } from '../textures';
import { live } from '../../story/live';

/*
 * Level 6: the emergency department of St. Agnes County Hospital, on the edge of the city, on its backup power.
 * Rook stands inside the ambulance doors. The field runs down the middle of the ER, between curtained bays down both
 * walls, the triage desk and the waiting chairs near the doors. At the far end, behind the nurses' station, is the
 * switchboard where the hospital's calls were taped, the records room and the stairs down to the subway.
 * Built from boxes merged by material, like the school: a handful of draw calls. Lit, but badly: a few tubes still
 * work, one flickers, and the rest is the emergency lighting.
 */

const WALL = 11.4;         // the side walls; the zombies' field stays inside ±9
const HIGH = 3.6;          // the ceiling
const FAR = -24;           // the far wall, behind the nurses' station
const FRONT = 8;           // the wall with the ambulance doors, behind Rook
const CURTAIN = 9.3;       // the open side of the bays, toward the field
const RAIL = 2.45;         // the curtain rails
/** The bays down each wall, between these z. Bay 1 is nearest Rook on the left, bay 5 nearest on the right. */
const BAYS = [-5, -8, -11, -14, -17];
/** The nurses' station's counter, across the far end of the field, and the desk behind it. */
export const STATION = { counter: -19.2, desk: -20.6 };
/** The switchboard's tape recorder, on the desk behind the counter: the after scene looks at it. */
export const TAPE: [number, number, number] = [-1.4, 0.8, -20.55];

type Part = 'wall' | 'ceiling' | 'trim' | 'metal' | 'white' | 'wood';

function useRoom() {
  return useMemo(() => {
    const p: Record<Part, THREE.BufferGeometry[]> = { wall: [], ceiling: [], trim: [], metal: [], white: [], wood: [] };
    const at = new THREE.Matrix4(), r = seeded(61);
    const length = FRONT - FAR, mid = (FRONT + FAR) / 2;
    // Walls: pale green-grey, a darker band below a bumper rail. Ceiling tiles, and the two end walls.
    for (const s of [-1, 1]) {
      box(p.wall, at, '#8fa59c', 0.2, 1, length, s * (WALL + 0.1), 0.5, mid);
      box(p.wall, at, '#dfe4da', 0.2, HIGH - 1, length, s * (WALL + 0.1), 1 + (HIGH - 1) / 2, mid);
      box(p.trim, at, '#8a9296', 0.08, 0.14, length, s * WALL, 1, mid);
      box(p.trim, at, '#3b4144', 0.05, 0.12, length, s * WALL, 0.06, mid);
    }
    box(p.ceiling, at, '#d9dcd6', WALL * 2 + 0.4, 0.2, length, 0, HIGH + 0.1, mid);
    for (const z of [FRONT + 0.1, FAR - 0.1]) {
      box(p.wall, at, '#8fa59c', WALL * 2, 1, 0.2, 0, 0.5, z);
      box(p.wall, at, '#dfe4da', WALL * 2, HIGH - 1, 0.2, 0, 1 + (HIGH - 1) / 2, z);
    }
    // The ceiling grid.
    for (let z = FRONT - 0.6; z > FAR; z -= 1.2) box(p.ceiling, at, '#b9bdb8', WALL * 2, 0.02, 0.03, 0, HIGH - 0.01, z);
    for (let x = -WALL + 1.2; x < WALL; x += 1.2) box(p.ceiling, at, '#b9bdb8', 0.03, 0.02, length, x, HIGH - 0.01, mid);

    // The bays: rails on the ceiling, a bed, a monitor on a pole, a drip stand. Their curtains are cloth (useCurtains).
    for (const s of [-1, 1]) {
      box(p.metal, at, '#aab0b2', 0.04, 0.04, BAYS[0]! - BAYS[BAYS.length - 1]!, s * CURTAIN, RAIL, (BAYS[0]! + BAYS[BAYS.length - 1]!) / 2);
      for (const z of BAYS) box(p.metal, at, '#aab0b2', WALL - CURTAIN, 0.04, 0.04, s * (WALL + CURTAIN) / 2, RAIL, z);
      for (let i = 0; i < BAYS.length - 1; i++) {
        const z = (BAYS[i]! + BAYS[i + 1]!) / 2, x = s * 10.35;
        const bed = new THREE.Matrix4().makeTranslation(x, 0, z);
        // A gurney: frame, mattress, pillow, side rails and wheels.
        box(p.metal, bed, '#8c9396', 0.78, 0.06, 2, 0, 0.55, 0);
        box(p.white, bed, '#d9dfdc', 0.74, 0.14, 1.94, 0, 0.65, 0);
        box(p.white, bed, '#eef1ee', 0.5, 0.08, 0.34, 0, 0.76, -0.75);
        for (const sx of [-1, 1]) box(p.metal, bed, '#a3aaad', 0.03, 0.18, 1.2, sx * 0.4, 0.76, 0.1);
        for (const [wx, wz] of [[-0.32, -0.85], [0.32, -0.85], [-0.32, 0.85], [0.32, 0.85]] as const) {
          box(p.metal, bed, '#6d7477', 0.04, 0.48, 0.04, wx, 0.29, wz);
          box(p.trim, bed, '#1d2022', 0.05, 0.1, 0.1, wx, 0.05, wz);
        }
        // A monitor on a pole at the head, and a drip stand.
        box(p.metal, bed, '#5d6467', 0.05, 1.7, 0.05, -s * 0.55, 0.85, -1.15);
        box(p.trim, bed, '#2c3134', 0.12, 0.34, 0.44, -s * 0.55, 1.7, -1.15);
        box(p.metal, bed, '#9aa2a5', 0.03, 1.9, 0.03, -s * 0.7, 0.95, 0.4);
        box(p.white, bed, '#cfe0e6', 0.12, 0.22, 0.04, -s * 0.7, 1.75, 0.4);
        box(p.metal, bed, '#6d7477', 0.4, 0.03, 0.4, -s * 0.7, 0.03, 0.4);
        // A bay number on the wall over the bed.
      }
    }

    // The triage desk on the left near the doors, and its chair.
    {
      const d = new THREE.Matrix4().makeTranslation(-8.6, 0, -1.5);
      box(p.wood, d, '#6c6458', 0.5, 1.1, 4.4, 1, 0.55, 0);
      box(p.white, d, '#d3d1c8', 0.7, 0.05, 4.6, 1, 1.12, 0);
      box(p.wood, d, '#5a5248', 1.6, 0.75, 0.6, 0, 0.375, -1.9);
      box(p.wood, d, '#5a5248', 1.6, 0.04, 3.9, 0.1, 0.76, 0.15);
      box(p.trim, d, '#1c1f22', 0.06, 0.34, 0.5, 0.4, 1.0, 0.8);    // a computer screen
      box(p.trim, d, '#2a2e31', 0.2, 0.05, 0.3, 0.4, 0.8, 0.8);
      box(p.trim, d, '#1c1f22', 0.06, 0.34, 0.5, 0.4, 1.0, -0.7);
      box(p.trim, d, '#2a2e31', 0.2, 0.05, 0.3, 0.4, 0.8, -0.7);
      box(p.metal, d, '#3d4347', 0.46, 0.06, 0.46, -0.6, 0.5, 0.2);   // the nurse's chair, pushed back
      box(p.metal, d, '#3d4347', 0.06, 0.5, 0.46, -0.85, 0.78, 0.2);
      box(p.metal, d, '#25292c', 0.05, 0.45, 0.05, -0.6, 0.25, 0.2);
    }
    // Waiting chairs along the right wall near the doors, joined on a rail, facing across the room.
    for (let i = 0; i < 7; i++) {
      const z = 0.6 - i * 0.62;
      box(p.metal, at, '#3c6f86', 0.46, 0.06, 0.5, 10.6, 0.46, z);
      box(p.metal, at, '#3c6f86', 0.06, 0.48, 0.5, 10.88, 0.74, z);
      box(p.metal, at, '#2b2f31', 0.04, 0.44, 0.04, 10.6, 0.22, z - 0.2);
      box(p.metal, at, '#2b2f31', 0.04, 0.44, 0.04, 10.6, 0.22, z + 0.2);
    }
    box(p.metal, at, '#2b2f31', 0.05, 0.05, 4.4, 10.6, 0.4, -1.3);
    // A gurney left at an angle by the doors, a sheet hanging off it.
    {
      const g = new THREE.Matrix4().makeRotationY(0.5).premultiply(new THREE.Matrix4().makeTranslation(-6.2, 0, 4.4));
      box(p.metal, g, '#8c9396', 0.78, 0.06, 2, 0, 0.55, 0);
      box(p.white, g, '#d9dfdc', 0.74, 0.14, 1.94, 0, 0.65, 0);
      box(p.white, g, '#e7ebe8', 0.03, 0.6, 1.2, 0.39, 0.42, 0.2, 0, 0.1);
      for (const [wx, wz] of [[-0.32, -0.85], [0.32, -0.85], [-0.32, 0.85], [0.32, 0.85]] as const) box(p.metal, g, '#6d7477', 0.04, 0.5, 0.04, wx, 0.27, wz);
    }

    // The nurses' station across the far end: a counter with a high ledge, a desk behind with the switchboard.
    {
      const c = STATION.counter, d = STATION.desk;
      box(p.wood, at, '#a39a88', 10, 1.05, 0.4, 0, 0.525, c);
      box(p.white, at, '#d8d5cc', 10.2, 0.05, 0.6, 0, 1.1, c + 0.05);
      box(p.wood, at, '#857d6f', 10, 0.04, 0.6, 0, 0.75, c - 0.45);
      for (const x of [-4.9, 4.9]) box(p.wood, at, '#a39a88', 0.4, 1.05, 2, x, 0.525, c - 1);
      box(p.white, at, '#8d918c', 5, 0.05, 0.8, -1.2, 0.76, d);   // grey laminate
      for (const x of [-3.6, 1.2]) box(p.wood, at, '#5a5248', 0.05, 0.74, 0.76, x, 0.37, d);
      // The switchboard: a panel of jacks on the desk, the tape recorder beside it (Tape), a phone.
      box(p.trim, at, '#3a3f3a', 1.1, 0.5, 0.14, -2.7, 1.04, d - 0.3, -0.25);
      box(p.trim, at, '#24282a', 0.26, 0.07, 0.2, -0.45, 0.82, d + 0.05);
      box(p.trim, at, '#24282a', 0.22, 0.05, 0.06, -0.45, 0.88, d + 0.05);
      box(p.trim, at, '#1c1f22', 0.5, 0.36, 0.06, 0.6, 1.0, d - 0.15);   // a screen
      box(p.metal, at, '#3d4347', 0.46, 0.06, 0.46, -1.8, 0.5, d + 0.6);
      box(p.metal, at, '#3d4347', 0.46, 0.5, 0.06, -1.8, 0.78, d + 0.85);
      // Shelves of patients' files along the far wall, behind the desk.
      for (let x = 1.5; x < 5.4; x += 1.3) for (const y of [0.4, 1.0, 1.6, 2.2]) {
        box(p.metal, at, '#8e9597', 1.25, 0.03, 0.36, x, y, FAR + 0.22);
        for (let k = -0.55; k < 0.55; k += 0.07) {
          const hue = ['#c9b37a', '#7a96b0', '#b07a6e', '#cfc9b6'][Math.floor(r() * 4)]!;
          box(p.white, at, hue, 0.05, 0.28 + r() * 0.06, 0.28, x + k, y + 0.16, FAR + 0.24);
        }
      }
    }
    // The far wall's doors: the records room on the left, the stairs to the subway on the right.
    for (const [x, w] of [[-6.5, 1.2], [7.2, 1.9]] as const) {
      box(p.trim, at, '#4c5254', w + 0.2, 2.3, 0.08, x, 1.15, FAR + 0.04);
      box(p.metal, at, x < 0 ? '#6f7e86' : '#5d6a5f', w, 2.2, 0.06, x, 1.1, FAR + 0.09);
      box(p.metal, at, '#b8bcbd', w * 0.7, 0.05, 0.06, x, 1.05, FAR + 0.14);
    }
    // Ambulance doors behind Rook: a glass pair in a steel frame (the bay outside is painted on, AmbulanceBay).
    box(p.trim, at, '#40474b', 4.8, 0.2, 0.2, 0, 2.7, FRONT - 0.05);
    for (const x of [-2.4, 0, 2.4]) box(p.trim, at, '#40474b', 0.12, 2.7, 0.2, x, 1.35, FRONT - 0.05);

    const merged = Object.fromEntries(Object.entries(p).map(([k, list]) => {
      const g = mergeGeometries(list)!;
      for (const x of list) x.dispose();
      return [k, worldUv(g)];
    })) as Record<Part, THREE.BufferGeometry>;
    return merged;
  }, []);
}

/** Hanging cloth, in folds: the bays' dividers and their half-drawn fronts. One mesh. */
function useCurtains() {
  return useMemo(() => {
    const list: THREE.BufferGeometry[] = [], r = seeded(7), tint = new THREE.Color();
    const hang = (x1: number, z1: number, x2: number, z2: number, color: string) => {
      const length = Math.hypot(x2 - x1, z2 - z1), h = RAIL - 0.32;
      const g = new THREE.PlaneGeometry(length, h, Math.max(4, Math.round(length * 14)), 4);
      const pos = g.attributes.position!, folds = 9 + r() * 3, phase = r() * 6;
      for (let i = 0; i < pos.count; i++) {
        const u = pos.getX(i), y = pos.getY(i);
        // Deeper folds near the bottom, where the cloth hangs free.
        pos.setZ(i, Math.sin(u * folds + phase) * (0.05 + (0.5 - y / h) * 0.03));
      }
      g.computeVertexNormals();
      g.rotateY(-Math.atan2(z2 - z1, x2 - x1));
      g.translate((x1 + x2) / 2, 0.3 + h / 2, (z1 + z2) / 2);
      tint.set(color);
      const c = new Float32Array(pos.count * 3);
      for (let i = 0; i < c.length; i += 3) { const k = 0.92 + r() * 0.1; c[i] = tint.r * k; c[i + 1] = tint.g * k; c[i + 2] = tint.b * k; }
      g.setAttribute('color', new THREE.BufferAttribute(c, 3));
      list.push(g);
    };
    const colors = ['#8fb3ab', '#9cbcb6', '#86a9a6'];
    for (const s of [-1, 1]) {
      for (const z of BAYS) hang(s * CURTAIN, z, s * WALL, z, colors[Math.floor(r() * 3)]!);
      // The fronts are drawn part way, some more than others: the field can always be seen past them.
      for (let i = 0; i < BAYS.length - 1; i++) {
        const a = BAYS[i]!, shut = [0.35, 0.6, 0.25, 0.5][(i + (s > 0 ? 2 : 0)) % 4]!;
        hang(s * CURTAIN, a, s * CURTAIN, a - (a - BAYS[i + 1]!) * shut, colors[(i + 1) % 3]!);
      }
    }
    const g = mergeGeometries(list)!;
    for (const x of list) x.dispose();
    return g;
  }, []);
}

/** Vinyl tiles, pale and worn, with the coloured lines that lead the way through the department. */
function useFloor() {
  return useMemo(() => {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d')!, r = seeded(23);
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
      const k = (r() - 0.5) * 10;
      g.fillStyle = `rgb(${158 + k},${166 + k},${160 + k})`;
      g.fillRect(x * 64, y * 64, 64, 64);
    }
    for (let i = 0; i < 400; i++) {
      g.fillStyle = r() < 0.5 ? `rgba(60,70,64,${r() * 0.18})` : `rgba(255,255,255,${r() * 0.1})`;
      g.fillRect(r() * 256, r() * 256, 1 + r() * 4, 1 + r() * 4);
    }
    g.strokeStyle = 'rgba(50,56,52,.35)'; g.lineWidth = 1.2;
    for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(i * 64, 0); g.lineTo(i * 64, 256); g.moveTo(0, i * 64); g.lineTo(256, i * 64); g.stroke(); }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set((WALL * 2) / 2.4, (FRONT - FAR) / 2.4);
    t.anisotropy = 4;
    return t;
  }, []);
}

/** The guide lines painted on the floor, from the doors to the nurses' station. */
function FloorLines() {
  return (
    <>
      {([[-0.35, '#a83a30'], [-0.15, '#2f6aa0'], [0.05, '#c9a43a']] as const).map(([x, color]) => (
        <mesh key={x} rotation-x={-Math.PI / 2} position={[x * 3 - 8.1, 0.004, -8]} receiveShadow>
          <planeGeometry args={[0.12, 22]} />
          <meshStandardMaterial color={color} roughness={0.5} />
        </mesh>
      ))}
    </>
  );
}

/** A sign on a wall, lit a little from within so it can be read. */
function Sign({ lines, at, turn = 0, size, background, glow = 0.12, basic = false }: {
  lines: Parameters<typeof signTexture>[0]; at: [number, number, number]; turn?: number; size: [number, number]; background: string; glow?: number; basic?: boolean;
}) {
  const material = useMemo(() => {
    const map = signTexture(lines, 1024, Math.round((1024 * size[1]) / size[0]), background);
    // A sign with its own light (EMERGENCY, EXIT) glows through the haze.
    if (basic) return new THREE.MeshBasicMaterial({ map, color: new THREE.Color(1.5, 1.5, 1.5), toneMapped: false });
    return new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: '#ffffff', emissiveIntensity: glow, roughness: 0.8 });
  }, [lines, size, background, glow, basic]);
  return <mesh position={at} rotation-y={turn} material={material}><planeGeometry args={size} /></mesh>;
}

const EMERGENCY = [{ text: 'EMERGENCY', size: 150, color: '#ff3b2e' }];
const NAME = [{ text: 'ST. AGNES COUNTY HOSPITAL', size: 64, color: '#e8ecec' }, { text: 'EMERGENCY DEPARTMENT · NURSES\' STATION', size: 34, color: '#9fd0d8' }];
const TRIAGE = [{ text: 'TRIAGE', size: 110, color: '#ffffff' }, { text: 'CHECK IN HERE', size: 44, color: '#cfe4ea' }];
const WAITING = [{ text: 'WAITING AREA', size: 96, color: '#ffffff' }];
const RECORDS = [{ text: 'RECORDS', size: 110, color: '#ffffff' }, { text: 'STAFF ONLY', size: 50, color: '#f0c54a' }];
const SUBWAY = [{ text: 'SUBWAY ↓', size: 110, color: '#ffffff' }, { text: 'CITY LINE · STAIRS', size: 50, color: '#cfe4ea' }];
const EXIT = [{ text: 'EXIT', size: 170, color: '#3dff7a' }];
const SWITCHBOARD = [{ text: 'SWITCHBOARD', size: 80, color: '#e8ecec' }];
const RADIOS = [
  { text: 'TURN ALL', size: 62, color: '#1a1a1a' }, { text: 'RADIOS + TVs', size: 62, color: '#1a1a1a' },
  { text: 'OFF!!', size: 90, color: '#b0201a' }, { text: '— Dr Osei, 21:03', size: 36, color: '#333' },
];

/** The clock on the far wall, stopped at 9:04 on Sunday night, when the power first went. */
function Clock() {
  const material = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d')!;
    g.fillStyle = '#e9e6dc'; g.beginPath(); g.arc(128, 128, 120, 0, 7); g.fill();
    g.lineWidth = 12; g.strokeStyle = '#2b2e30'; g.stroke();
    g.fillStyle = '#222';
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      g.fillRect(128 + Math.sin(a) * 96 - 3, 128 - Math.cos(a) * 96 - 9, 6, 18);
    }
    const hand = (angle: number, length: number, width: number) => {
      g.save(); g.translate(128, 128); g.rotate(angle); g.fillRect(-width / 2, -length, width, length + 12); g.restore();
    };
    hand(((9 + 4 / 60) / 12) * Math.PI * 2, 58, 10);
    hand((4 / 60) * Math.PI * 2, 88, 6);
    g.fillStyle = '#b0201a'; hand((31 / 60) * Math.PI * 2, 92, 2);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({ map: t, transparent: true, emissiveMap: t, emissive: '#ffffff', emissiveIntensity: 0.15, roughness: 0.4 });
  }, []);
  return <mesh position={[-3.4, 2.75, FAR + 0.13]} material={material}><circleGeometry args={[0.42, 32]} /></mesh>;
}

/**
 * The lights in the ceiling: panels of tubes. On the backup power only some still work; one by the station flickers.
 * They glow, and a few cool lights in the room do the lighting.
 */
function CeilingLights() {
  const { on, off, flicker } = useMemo(() => {
    const on: THREE.Matrix4[] = [], off: THREE.Matrix4[] = [], flicker: THREE.Matrix4[] = [];
    const r = seeded(5);
    for (let z = FRONT - 2; z > FAR + 1; z -= 3.6) for (const x of [-4.2, 0, 4.2]) {
      const m = new THREE.Matrix4().makeTranslation(x, HIGH - 0.02, z);
      if (x === 4.2 && Math.abs(z + 15.2) < 1) flicker.push(m);
      else (r() < 0.55 ? on : off).push(m);
    }
    return { on, off, flicker };
  }, []);
  const shape = useMemo(() => new THREE.BoxGeometry(0.6, 0.04, 1.2), []);
  const flickering = useMemo(() => new THREE.MeshBasicMaterial({ color: '#dff2ee', toneMapped: false }), []);
  useFrame(() => {
    const t = stage.time, k = Math.sin(t * 31) > 0.6 || Math.sin(t * 2.3) > 0.8 ? 0.15 : 1.25;
    flickering.color.setRGB(0.87 * k, 0.95 * k, 0.93 * k);
  });
  return (
    <>
      <Instances geometry={shape} matrices={on}><meshBasicMaterial color={[1.1, 1.25, 1.2]} toneMapped={false} /></Instances>
      <Instances geometry={shape} matrices={off}><meshStandardMaterial color="#8d9391" roughness={0.4} /></Instances>
      <Instances geometry={shape} matrices={flicker} material={flickering} />
    </>
  );
}

/**
 * The room's own light, and most of it: the sky barely reaches in (scenery index, sky). Cool tubes along the middle,
 * one of them failing, and the red emergency lamps over the far doors. Between them the ward falls into shadow.
 */
function RoomLights() {
  const tube = useRef<THREE.PointLight>(null);
  useFrame(() => {
    const t = stage.time;
    tube.current!.intensity = Math.sin(t * 31) > 0.6 || Math.sin(t * 2.3) > 0.8 ? 1.5 : 9;
  });
  return (
    <>
      <pointLight position={[0, 3.3, -3.4]} color="#d8f0ea" intensity={7} distance={10} decay={1.3} />
      <pointLight position={[-1.5, 3.4, -9.5]} color="#d8f0ea" intensity={8} distance={11} decay={1.3} />
      <pointLight ref={tube} position={[3, 3.3, -14.5]} color="#d8f0ea" intensity={9} distance={12} decay={1.4} />
      <pointLight position={[0, 3.1, -23.4]} color="#ff5a46" intensity={7} distance={8} decay={1.4} />
    </>
  );
}

/** The ambulance bay through the glass doors behind Rook: wet concrete, an ambulance with its back open, its lights on. */
function AmbulanceBay() {
  const map = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 384; c.height = 192;
    const g = c.getContext('2d')!;
    const sky = g.createLinearGradient(0, 0, 0, 110);
    sky.addColorStop(0, '#0c1420'); sky.addColorStop(1, '#2b3a4c');
    g.fillStyle = sky; g.fillRect(0, 0, 384, 110);
    g.fillStyle = '#0a0f15';   // the city beyond: dark blocks, a few lit windows
    for (let x = 0; x < 384; x += 34) { const h = 30 + ((x * 13) % 40); g.fillRect(x, 110 - h, 30, h); }
    g.fillStyle = '#d9b862';
    for (let i = 0; i < 18; i++) g.fillRect((i * 53) % 380, 60 + ((i * 29) % 40), 3, 4);
    const ground = g.createLinearGradient(0, 110, 0, 192);
    ground.addColorStop(0, '#2a3036'); ground.addColorStop(1, '#14181b');
    g.fillStyle = ground; g.fillRect(0, 110, 384, 82);
    // The ambulance, from behind: white box, red stripe, doors open, its lights.
    g.fillStyle = '#d7dadb'; g.fillRect(150, 80, 90, 74);
    g.fillStyle = '#b3241c'; g.fillRect(150, 118, 90, 8);
    g.fillStyle = '#20262a'; g.fillRect(170, 88, 50, 62);
    g.fillStyle = '#ccd0d1'; g.fillRect(132, 86, 18, 64); g.fillRect(240, 86, 18, 64);
    g.fillStyle = '#ff3a2a'; g.fillRect(152, 74, 12, 6); g.fillRect(226, 74, 12, 6);
    g.fillStyle = '#4a8cff'; g.fillRect(188, 74, 14, 6);
    g.fillStyle = '#111'; g.fillRect(156, 152, 18, 10); g.fillRect(216, 152, 18, 10);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, []);
  return (
    <mesh position={[0, 1.35, FRONT - 0.12]} rotation-y={Math.PI}>
      <planeGeometry args={[4.8, 2.7]} />
      <meshBasicMaterial map={map} fog={false} />
    </mesh>
  );
}

/** Charts and paper dropped on the floor on Sunday night. Flat, so nothing trips on them. */
function Papers({ count }: { count: number }) {
  const matrices = useMemo(() => {
    const r = seeded(41), out: THREE.Matrix4[] = [];
    for (let i = 0; i < count; i++) {
      out.push(new THREE.Matrix4().compose(new THREE.Vector3((r() - 0.5) * 20, 0.006 + i * 0.0002, FRONT - 3 - r() * 25),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, r() * 6.28)), new THREE.Vector3(1, 1, 1)));
    }
    return out;
  }, [count]);
  const shape = useMemo(() => new THREE.PlaneGeometry(0.21, 0.3), []);
  return <Instances geometry={shape} matrices={matrices}><meshStandardMaterial color="#e9ebe4" roughness={0.9} /></Instances>;
}

/** Green stains where spitters have been, on the floor and the walls. */
function Stains() {
  const materials = useMemo(() => [3, 8, 14].map(seed => new THREE.MeshStandardMaterial({
    map: greenSplat(seed), transparent: true, depthWrite: false, roughness: 0.3, polygonOffset: true, polygonOffsetFactor: -2,
  })), []);
  const spots: { at: [number, number, number]; rx: number; ry: number; s: number; m: number }[] = [
    { at: [-4.5, 0.01, -9], rx: -Math.PI / 2, ry: 0, s: 1.2, m: 0 },
    { at: [6.3, 0.01, -13.5], rx: -Math.PI / 2, ry: 0, s: 0.9, m: 1 },
    { at: [2.5, 0.01, -3.2], rx: -Math.PI / 2, ry: 0, s: 0.7, m: 2 },
    { at: [-WALL + 0.02, 1.6, -18.6], rx: 0, ry: Math.PI / 2, s: 1.1, m: 1 },
    { at: [2.8, 1.5, FAR + 0.12], rx: 0, ry: 0, s: 0.9, m: 0 },
  ];
  return <>{spots.map((p, i) => (
    <mesh key={i} position={p.at} rotation={[p.rx, p.ry, 0]} scale={p.s} material={materials[p.m]}><planeGeometry /></mesh>
  ))}</>;
}

/**
 * People who never got up: patients lying still on two of the beds, and two in the waiting chairs. Real people, posed
 * once and baked (render3d/people.ts), with a sheet over the ones in bed. Lit a little from within, so they read as
 * people, not grey shapes, in the bays' half light.
 */
// Beds whose curtain is drawn back the most (useCurtains), so they can be seen: bay 3 on the left, bay 5 on the right.
const IN_BED: [model: number, side: number, bay: number][] = [[0, -1, 2], [3, 1, 0]];
const IN_CHAIRS: [model: number, z: number][] = [[1, -0.02], [4, -2.5]];

function usePatients(models: THREE.Object3D[]) {
  return useMemo(() => {
    const byMaterial = new Map<THREE.Material, THREE.BufferGeometry[]>();
    const add = (parts: { geometry: THREE.BufferGeometry; material: THREE.Material }[]) => {
      for (const { geometry, material } of parts) {
        const list = byMaterial.get(material) ?? [];
        list.push(geometry);
        byMaterial.set(material, list);
      }
    };
    const sheets: THREE.BufferGeometry[] = [];
    for (const [type, s, bay] of IN_BED) {
      // Laid on the back, head toward the far end of the bed, by turning the standing pose over.
      const z = (BAYS[bay]! + BAYS[bay + 1]!) / 2, x = s * 10.35;
      const lay = new THREE.Matrix4().makeRotationX(-Math.PI / 2);
      const baked = bake(models[type]!, 0, 0.95, resting, lay);
      const bounds = new THREE.Box3();
      for (const p of baked.parts) { p.geometry.computeBoundingBox(); bounds.union(p.geometry.boundingBox!); }
      // On the mattress (its top 0.72 up), the feet toward Rook.
      const move = new THREE.Matrix4().makeTranslation(x - (bounds.min.x + bounds.max.x) / 2, 0.72 - bounds.min.y, z + 0.88 - bounds.max.z);
      for (const p of baked.parts) p.geometry.applyMatrix4(move);
      add(baked.parts);
      // A sheet from the chest down, over the body.
      const top = 0.74 + (bounds.max.y - bounds.min.y) * 0.62;
      const sheet = new THREE.BoxGeometry(0.84, 0.04, 1.2, 12, 1, 6);
      const pos = sheet.attributes.position!;
      // Draped: over the legs in the middle, falling to the mattress at the sides and over its edge.
      for (let i = 0; i < pos.count; i++) {
        const k = Math.min(1, Math.abs(pos.getX(i)) / 0.42) ** 2.5;
        pos.setY(i, pos.getY(i) - (top - 0.7) * k);
      }
      sheet.computeVertexNormals();
      sheet.translate(x, top, z + 0.32);
      sheets.push(sheet);
    }
    for (const [type, z] of IN_CHAIRS) {
      // Facing across the room, slumped in the waiting chairs on the right.
      const yaw = -Math.PI / 2, scale = 0.96, hips = hipsOf(models[type]!, yaw, scale, seated);
      const place = new THREE.Matrix4().makeTranslation(10.55 - hips.x, 0.6 - hips.y, z - hips.z);
      add(bake(models[type]!, yaw, scale, seated, place).parts);
    }
    const people = [...byMaterial].map(([material, list]) => {
      const geometry = mergeGeometries(list)!;
      for (const g of list) g.dispose();
      const lit = (material as THREE.MeshStandardMaterial).clone();
      lit.emissive.set('#ffe9d2'); lit.emissiveMap = lit.map; lit.emissiveIntensity = 0.12;
      return { geometry, material: lit as THREE.Material };
    });
    const sheet = mergeGeometries(sheets)!;
    for (const g of sheets) g.dispose();
    return { people, sheet };
  }, [models]);
}

function Patients({ quality }: { quality: Quality }) {
  const files = useGLTF(PEOPLE_FILES, false, true);
  const models = useMemo(() => files.map(m => m.scene), files.map(m => m.scene));   // eslint-disable-line react-hooks/exhaustive-deps
  const { people, sheet } = usePatients(models);
  const group = useRef<THREE.Group>(null);
  useEffect(() => { applyMaterials(group.current!, quality === 'low'); }, [quality, people]);
  const { gl, camera, scene } = useThree(), playing = useGame(s => s.phase === 'playing');
  useEffect(() => { if (playing) warmUp(gl, group.current!, camera, scene); }, [playing, quality, people, gl, camera, scene]);
  return (
    <group ref={group}>
      {people.map((p, i) => <mesh key={i} geometry={p.geometry} material={p.material} />)}
      <mesh geometry={sheet}><meshStandardMaterial color="#dfe6e3" emissive="#ffffff" emissiveIntensity={0.05} roughness={0.95} /></mesh>
    </group>
  );
}

/** The switchboard's reel tape recorder: what the hospital's calls were taped on. The reels turn when a scene plays it. */
function Tape() {
  const reels = useRef<THREE.Group>(null);
  useFrame((_, dt) => {
    if (live.tape && useGame.getState().phase === 'scene') for (const r of reels.current!.children) r.rotation.y -= dt * 2.4;
  });
  const [x, y, z] = TAPE;
  return (
    <group position={[x, y, z]}>
      <mesh position={[0, 0.06, 0]}><boxGeometry args={[0.5, 0.12, 0.36]} /><meshStandardMaterial color="#8a8f91" roughness={0.35} metalness={0.6} /></mesh>
      <mesh position={[0, 0.125, 0.11]}><boxGeometry args={[0.44, 0.01, 0.1]} /><meshStandardMaterial color="#202325" roughness={0.6} /></mesh>
      <group ref={reels}>
        {[-0.12, 0.12].map(rx => (
          <group key={rx} position={[rx, 0.14, -0.04]}>
            <mesh><cylinderGeometry args={[0.1, 0.1, 0.02, 24]} /><meshStandardMaterial color="#3a2a1c" roughness={0.5} /></mesh>
            <mesh position={[0.05, 0.012, 0]}><boxGeometry args={[0.02, 0.005, 0.02]} /><meshStandardMaterial color="#c8c8c0" /></mesh>
          </group>
        ))}
      </group>
      {[-0.15, -0.05, 0.05, 0.15].map(kx => (
        <mesh key={kx} position={[kx, 0.13, 0.15]}><boxGeometry args={[0.06, 0.02, 0.03]} /><meshStandardMaterial color="#c9c6bc" /></mesh>
      ))}
    </group>
  );
}

/** The lamp on the switchboard desk: a warm pool of light the scene uses to show the tape. */
function DeskLamp() {
  return (
    <group position={[-2.1, 0.78, STATION.desk - 0.2]}>
      <mesh position={[0, 0.02, 0]}><cylinderGeometry args={[0.09, 0.1, 0.03, 16]} /><meshStandardMaterial color="#2a2d2e" /></mesh>
      <mesh position={[0, 0.22, 0]} rotation-z={0.3}><cylinderGeometry args={[0.012, 0.012, 0.42, 8]} /><meshStandardMaterial color="#2a2d2e" /></mesh>
      <mesh position={[0.1, 0.42, 0]} rotation-z={-0.9}><coneGeometry args={[0.09, 0.14, 16, 1, true]} /><meshStandardMaterial color="#3d5a3f" side={THREE.DoubleSide} /></mesh>
    </group>
  );
}

export function Hospital({ quality }: { quality: Quality }) {
  const room = useRoom(), curtains = useCurtains(), floor = useFloor();
  const plaster = useSurface('dirty_concrete', 0.25, 0.25), metal = useSurface('painted_metal_shutter', 0.9, 0.9);
  return (
    <>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0, (FRONT + FAR) / 2]} receiveShadow>
        <planeGeometry args={[WALL * 2, FRONT - FAR]} />
        <meshStandardMaterial map={floor} roughness={0.6} metalness={0} envMapIntensity={0.3} />
      </mesh>
      <FloorLines />
      {/* Painted walls: the plaster's bumps and wear, not its stains. */}
      <mesh geometry={room.wall} receiveShadow><meshStandardMaterial normalMap={plaster.normalMap} roughnessMap={plaster.roughnessMap} vertexColors roughness={0.9} /></mesh>
      {/* Facing down, the ceiling only gets the room light's dark floor colour: the tubes' glow lights it instead. */}
      <mesh geometry={room.ceiling}><meshStandardMaterial vertexColors roughness={0.9} emissive="#c4ccc8" emissiveIntensity={0.1} /></mesh>
      <mesh geometry={room.trim} receiveShadow><meshStandardMaterial vertexColors roughness={0.7} /></mesh>
      <mesh geometry={room.metal} castShadow receiveShadow><meshStandardMaterial {...metal} vertexColors roughness={0.5} metalness={0.4} /></mesh>
      <mesh geometry={room.white} castShadow receiveShadow><meshStandardMaterial vertexColors roughness={0.85} /></mesh>
      <mesh geometry={room.wood} castShadow receiveShadow><meshStandardMaterial vertexColors roughness={0.75} /></mesh>
      <mesh geometry={curtains} receiveShadow><meshStandardMaterial vertexColors roughness={0.95} side={THREE.DoubleSide} /></mesh>
      <Patients quality={quality} />
      <Sign lines={EMERGENCY} at={[0, 3.1, FAR + 0.13]} size={[3.4, 0.75]} background="#1a0606" basic />
      <Sign lines={NAME} at={[0, 2.25, FAR + 0.13]} size={[5, 0.8]} background="#1d3a46" />
      <Sign lines={SWITCHBOARD} at={[-2.7, 1.6, FAR + 0.13]} size={[1.6, 0.36]} background="#24323a" />
      <Sign lines={RECORDS} at={[-6.5, 2.75, FAR + 0.13]} size={[1.8, 0.75]} background="#1d3a46" />
      <Sign lines={SUBWAY} at={[7.2, 2.65, FAR + 0.13]} size={[2.4, 0.75]} background="#1d3a46" />
      <Sign lines={EXIT} at={[7.2, 3.3, FAR + 0.13]} size={[1, 0.36]} background="#031a08" basic />
      <Sign lines={TRIAGE} at={[-WALL + 0.02, 2.5, -1.5]} turn={Math.PI / 2} size={[2, 0.8]} background="#1d3a46" />
      <Sign lines={WAITING} at={[WALL - 0.02, 2.5, -1.5]} turn={-Math.PI / 2} size={[2.2, 0.45]} background="#1d3a46" />
      <Sign lines={RADIOS} at={[-WALL + 0.03, 1.55, 1.6]} turn={Math.PI / 2} size={[0.6, 0.78]} background="#f2efe2" glow={0.08} />
      {[-1, 1].flatMap(s => BAYS.slice(0, -1).map((z, i) => (
        <Sign key={`${s}${i}`} lines={[{ text: `BAY ${s < 0 ? i + 1 : i + 5}`, size: 120, color: '#ffffff' }]}
          at={[s * (WALL - 0.02), 3.0, z - 1.5]} turn={-s * Math.PI / 2} size={[0.9, 0.3]} background="#1d3a46" />
      )))}
      <Clock />
      <Tape />
      <DeskLamp />
      <CeilingLights />
      <RoomLights />
      <AmbulanceBay />
      <Stains />
      <Papers count={quality === 'low' ? 30 : 70} />
    </>
  );
}
