import { useFrame } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useGame, type Quality } from '../../game/store';
import { live } from '../../story/live';
import { box, signTexture, useSurface } from '../kit';
import { seeded } from '../shared';
import { Deck } from './Deck';
import { StudioGlass } from './StudioGlass';
import { CONSOLE, ROOM } from './room';
import { mergeParts, OnAir, painted, Plate, tube } from './Tower';

/*
 * Level 10's boss fight: the control room. Rook stands at its near end, the fence across it; at the far end, up on steel
 * legs so no sound gets into it, is the studio, behind a wide pane of glass. The Announcer is in there (render3d/Boss.tsx).
 * The infected come out of the dark under the studio, on Rook's side of the glass, so they never stand in front of him.
 * Round the glass: the script screen over it, the board with a light for every town, the clock, the ON AIR sign.
 * On the desk to Rook's right: the studio speaker's switch (off, and it stays off), the tape deck.
 * Built in the field's own coordinates, and shown in place of the hall (Tower.tsx).
 */

type Part = 'wall' | 'steel' | 'desk' | 'panel';

function useRoom() {
  return useMemo(() => {
    const p: Record<Part, THREE.BufferGeometry[]> = { wall: [], steel: [], desk: [], panel: [] };
    const at = new THREE.Matrix4(), r = seeded(29), { wall: W, high: H, doors: D, glass: G, half, low, top, floor: F, ceiling: C, side: S, back: B } = ROOM;
    const length = D - G, mid = (D + G) / 2;
    const dark = '#39443f', pale = '#6f766a', frame = '#232a27';
    // Side walls: dark below, padded panels above. The ceiling, the wall behind Rook and its doors.
    for (const s of [-1, 1]) {
      box(p.wall, at, dark, 0.2, 1.3, length, s * (W + 0.1), 0.65, mid);
      box(p.wall, at, pale, 0.2, H - 1.3, length, s * (W + 0.1), 1.3 + (H - 1.3) / 2, mid);
      for (let z = D - 1.4; z > G + 1; z -= 2.3) box(p.panel, at, r() < 0.5 ? '#4f5d55' : '#57655c', 0.12, 2.6, 2.05, s * (W - 0.02), 3.6, z);
    }
    box(p.wall, at, '#33392f', W * 2 + 0.4, 0.2, length, 0, H + 0.1, mid);
    for (let z = D - 2; z > G; z -= 3.6) box(p.steel, at, frame, W * 2, 0.26, 0.2, 0, H - 0.13, z);
    box(p.wall, at, dark, W * 2, 1.3, 0.2, 0, 0.65, D + 0.1);
    box(p.wall, at, pale, W * 2, H - 1.3, 0.2, 0, 1.3 + (H - 1.3) / 2, D + 0.1);
    box(p.steel, at, frame, 3.5, 2.95, 0.12, 0, 1.47, D - 0.02);
    for (const s of [-1, 1]) box(p.desk, at, '#6b3a31', 1.55, 2.7, 0.08, s * 0.79, 1.36, D - 0.1);

    // The wall the glass is in: over the dark opening under the studio, round the glass, up to the ceiling.
    const put = (x0: number, x1: number, y0: number, y1: number) => box(p.wall, at, pale, x1 - x0, y1 - y0, 0.3, (x0 + x1) / 2, (y0 + y1) / 2, G - 0.15);
    put(-W, -half, F - 0.15, H); put(half, W, F - 0.15, H);
    put(-half, half, F - 0.15, low); put(-half, half, top, H);
    // The edge of the studio's floor, with a warning stripe, and the steel legs it stands on.
    box(p.steel, at, '#8c7326', W * 2, 0.07, 0.06, 0, F - 0.11, G + 0.03);
    for (let x = -W + 0.7; x < W; x += 2.15) if (Math.abs(x) > 0.4) box(p.steel, at, '#2d3532', 0.2, F, 0.2, x, F / 2, G - 0.5);
    box(p.steel, at, '#070908', W * 2, F, 0.1, 0, F / 2, G - 4.6);             // the dark under it
    box(p.steel, at, '#0b0e0d', W * 2, 0.1, 4.6, 0, F - 0.06, G - 2.3);
    for (const s of [-1, 1]) box(p.steel, at, '#090b0a', 0.1, F, 4.6, s * W, F / 2, G - 2.3);
    // The glass's frame: steel, deep, with rubber round the pane.
    for (const y of [low, top]) box(p.steel, at, frame, half * 2 + 0.3, 0.16, 0.42, 0, y, G - 0.1);
    for (const s of [-1, 1]) box(p.steel, at, frame, 0.16, top - low + 0.16, 0.42, s * (half + 0.07), (low + top) / 2, G - 0.1);

    // The studio: a floor, warm padded walls, a ceiling, a curtain along the back.
    const sh = C - F, sy = (C + F) / 2, sd = G - 0.3 - B, sz = (G - 0.3 + B) / 2;
    box(p.desk, at, '#5a4130', S * 2, 0.08, sd, 0, F + 0.02, sz);
    box(p.panel, at, '#6d5f48', S * 2, 0.1, sd, 0, C, sz);
    for (const s of [-1, 1]) {
      box(p.panel, at, '#8a6a44', 0.1, sh, sd, s * S, sy, sz);
      for (let z = G - 1; z > B + 0.4; z -= 1.25) for (const y of [F + 0.95, F + 2.5]) box(p.panel, at, r() < 0.5 ? '#9c7a50' : '#7d5f3c', 0.16, 1.4, 1.1, s * (S - 0.06), y, z);
    }
    box(p.panel, at, '#5e2d24', S * 2, sh, 0.1, 0, sy, B);
    for (let x = -S + 0.2; x < S; x += 0.4) box(p.panel, at, r() < 0.5 ? '#6b342a' : '#54271f', 0.22, sh, 0.14, x, sy, B + 0.1);
    // His desk: the script on it, a lamp, a glass of water, the microphone on its arm.
    const his = new THREE.Matrix4().makeScale(ROOM.big, ROOM.big, ROOM.big).setPosition(...ROOM.seat), z = 0.85;
    const foot = (F - ROOM.seat[1]) / ROOM.big, tall = 0.96 - foot;   // the desk starts at the studio's floor
    const rod = (color: string, ...shape: [number, number, number, number, number]) => { tube(p.steel, color, ...shape, 'y', 14); p.steel.at(-1)!.applyMatrix4(his); };
    box(p.desk, his, '#7d5a3a', 2.1, 0.05, 0.95, 0, 0.99, z);
    box(p.desk, his, '#5f432b', 1.96, tall, 0.05, 0, foot + tall / 2, z + 0.38);
    for (const s of [-1, 0, 1]) box(p.desk, his, '#4d3521', 0.04, tall, 0.03, s * 0.6, foot + tall / 2, z + 0.415);
    for (const s of [-1, 1]) box(p.desk, his, '#5f432b', 0.05, tall, 0.8, s * 0.96, foot + tall / 2, z);
    box(p.panel, his, '#cfc7b0', 0.24, 0.008, 0.32, 0, 1.02, z - 0.16, 0.05);
    box(p.panel, his, '#c6bfa8', 0.24, 0.008, 0.32, 0.5, 1.02, z - 0.12);
    box(p.steel, his, '#9eb0ac', 0.06, 0.1, 0.06, -0.72, 1.065, z - 0.05);
    rod('#1c2220', 0.015, 0.42, 0.8, 1.22, z + 0.06);
    box(p.steel, his, '#1c2220', 0.5, 0.022, 0.022, 0.57, 1.5, z + 0.06, 0, -0.33);
    rod('#3a423f', 0.04, 0.13, 0.335, 1.515, z + 0.06);
    rod('#20262a', 0.043, 0.03, 0.335, 1.46, z + 0.06);
    rod('#1c2220', 0.08, 0.024, 0.8, 1.025, z + 0.06);

    // The desk to Rook's right: a sloped console along it, a chair pushed back, racks beyond it against the wall.
    const { x: cx, y: cy, z: cz } = CONSOLE;
    box(p.desk, at, '#4c5a53', 4.6, 0.07, 1, cx, cy, cz);
    box(p.desk, at, '#3d4944', 4.6, cy, 0.08, cx, cy / 2, cz - 0.42);
    for (const s of [-1, 1]) box(p.desk, at, '#3d4944', 0.08, cy, 0.9, cx + s * 2.26, cy / 2, cz);
    for (const [x, zz, a] of [[6.9, 2.6, 0.4], [-7, 2.2, -0.5]] as const) {
      const chair = new THREE.Matrix4().makeRotationY(a).setPosition(x, 0, zz);
      box(p.desk, chair, '#2a2f2d', 0.5, 0.08, 0.48, 0, 0.5, 0);
      box(p.desk, chair, '#2a2f2d', 0.46, 0.5, 0.06, 0, 0.86, 0.24);
      box(p.steel, chair, '#151817', 0.06, 0.46, 0.06, 0, 0.25, 0);
      for (const k of [0, 1]) box(p.steel, chair, '#151817', k ? 0.06 : 0.54, 0.04, k ? 0.54 : 0.06, 0, 0.04, 0);
    }
    // The racks of equipment down both walls, out of the field.
    for (const s of [-1, 1]) for (const zz of [-4.4, -6.2, -8, -9.8, -11.6]) {
      box(p.steel, at, '#28312e', 0.9, 2.3, 1.5, s * (W - 0.55), 1.15, zz);
      for (let y = 0.35; y < 2.2; y += 0.31) box(p.desk, at, r() < 0.4 ? '#5c6a62' : '#47544d', 0.03, 0.26, 1.34, s * (W - 1.02), y, zz);
    }
    // The speaker's box.
    box(p.desk, at, '#4a3b2b', 0.62, 0.66, 0.34, CONSOLE.speaker, cy + 0.37, cz - 0.16);
    box(p.desk, at, '#6d6556', 0.3, 0.06, 0.3, CONSOLE.box, cy + 0.07, cz + 0.2);   // the box FOR ROOK
    box(p.steel, at, '#23302b', 0.08, 0.2, 0.05, CONSOLE.box + 0.42, cy + 0.06, cz + 0.24);   // his handset
    return mergeParts(p);
  }, []);
}

/** How the board and the desk stand: from the story shot, or from how the fight is going. */
function control(): { red: number; white: boolean } {
  const { engine, phase } = useGame.getState();
  if (phase === 'scene') {
    const c = live.control;
    return { red: c === 'dead' ? 0 : 1, white: c === 'kai' };
  }
  const phases = engine.plan.boss?.phases.length ?? 1, won = engine.bossDown ? phases : Math.max(0, engine.bossPhase - (engine.bossResting ? 0 : 1));
  return { red: 1 - won / phases, white: false };
}

const COLS = 10, ROWS = 6, LIGHTS = COLS * ROWS;
const BOARD = { x: -8.1, y: 4.85, w: 5.4, h: 3.4 };
/** Every town that gets the broadcast, a light each: red while he is on the air. Each sentence he is cut off in puts out a third. */
function CountyBoard() {
  const ref = useRef<THREE.InstancedMesh>(null);
  const { spots, order, back } = useMemo(() => {
    const r = seeded(61), spots: [number, number][] = [];
    for (let i = 0; i < LIGHTS; i++) spots.push([(i % COLS + 0.5) / COLS + (r() - 0.5) * 0.035, (Math.floor(i / COLS) + 0.5) / ROWS + (r() - 0.5) * 0.05]);
    const order = spots.map((_, i) => ({ i, k: r() })).sort((a, b) => a.k - b.k).map(o => o.i);
    const back = painted(1024, 640, g => {
      g.fillStyle = '#1b2421'; g.fillRect(0, 0, 1024, 640);
      g.strokeStyle = '#3f534b'; g.lineWidth = 3;
      // County lines: a crooked grid.
      const q = seeded(8), px = (c: number, row: number) => [c / COLS * 1024 + (q() - 0.5) * 34, 70 + row / ROWS * 560 + (q() - 0.5) * 26] as const;
      const pts = Array.from({ length: ROWS + 1 }, (_, row) => Array.from({ length: COLS + 1 }, (_, c) => px(c, row)));
      for (const row of pts) { g.beginPath(); row.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke(); }
      for (let c = 0; c <= COLS; c++) { g.beginPath(); pts.forEach((row, i) => i ? g.lineTo(...row[c]!) : g.moveTo(...row[c]!)); g.stroke(); }
      g.fillStyle = '#10171500'; g.fillRect(0, 0, 1024, 0);
      g.fillStyle = '#2b3a34'; g.fillRect(0, 0, 1024, 62);
      g.fillStyle = '#ded6bc'; g.font = '700 40px Arial'; g.textAlign = 'center'; g.fillText('ON THE AIR · EVERY TOWN', 512, 45);
    });
    return { spots, order, back };
  }, []);
  const shape = useMemo(() => new THREE.CircleGeometry(0.095, 16), []);
  const on = useRef(''), color = useMemo(() => new THREE.Color(), []);
  useLayoutEffect(() => {
    const m = new THREE.Matrix4();
    spots.forEach(([x, y], i) => ref.current!.setMatrixAt(i, m.makeTranslation(BOARD.x + (x - 0.5) * (BOARD.w - 0.3), BOARD.y + (0.44 - y * 0.88) * (BOARD.h - 0.2), ROOM.glass + 0.09)));
    ref.current!.instanceMatrix.needsUpdate = true;
  }, [spots]);
  useFrame(() => {
    const s = control(), key = `${s.red.toFixed(2)}${s.white}`;
    if (key === on.current) return;
    on.current = key;
    const lit = Math.round(s.red * LIGHTS);
    order.forEach((i, k) => ref.current!.setColorAt(i, s.white ? color.setRGB(1.7, 1.45, 1.05) : k < lit ? color.setRGB(1.25, 0.03, 0.02) : color.setRGB(0.05, 0.045, 0.04)));
    ref.current!.instanceColor!.needsUpdate = true;
  });
  return (
    <>
      <mesh position={[BOARD.x, BOARD.y, ROOM.glass + 0.03]}><boxGeometry args={[BOARD.w + 0.2, BOARD.h + 0.2, 0.06]} /><meshStandardMaterial color="#141917" roughness={0.7} /></mesh>
      <Plate map={back} at={[BOARD.x, BOARD.y, ROOM.glass + 0.07]} size={[BOARD.w, BOARD.h]} glow={0.45} />
      <instancedMesh ref={ref} args={[shape, undefined, LIGHTS]}><meshBasicMaterial toneMapped={false} /></instancedMesh>
    </>
  );
}

/** The clock: twenty past eight. */
function Clock() {
  const map = useMemo(() => painted(256, 256, g => {
    g.fillStyle = '#1a201e'; g.beginPath(); g.arc(128, 128, 127, 0, 7); g.fill();
    g.fillStyle = '#ece6d2'; g.beginPath(); g.arc(128, 128, 114, 0, 7); g.fill();
    g.fillStyle = g.strokeStyle = '#1d211f'; g.lineCap = 'round';
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; g.lineWidth = i % 3 ? 4 : 9; g.beginPath(); g.moveTo(128 + Math.sin(a) * 90, 128 - Math.cos(a) * 90); g.lineTo(128 + Math.sin(a) * 105, 128 - Math.cos(a) * 105); g.stroke(); }
    g.lineWidth = 10; g.beginPath(); g.moveTo(128, 128); g.lineTo(75, 147); g.stroke();
    g.lineWidth = 7; g.beginPath(); g.moveTo(128, 128); g.lineTo(201, 170); g.stroke();
    g.strokeStyle = '#b3241b'; g.lineWidth = 3; g.beginPath(); g.moveTo(128, 146); g.lineTo(128, 36); g.stroke();
  }), []);
  const material = useMemo(() => new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: '#ffffff', emissiveIntensity: 0.4, roughness: 0.6 }), [map]);
  return <mesh position={[8.6, 5.5, ROOM.glass + 0.06]} material={material}><circleGeometry args={[0.85, 40]} /></mesh>;
}

/** The studio speaker, and its switch: off, always. */
function Speaker() {
  const speaker = useMemo(() => painted(256, 280, g => {
    g.fillStyle = '#3b2f22'; g.fillRect(0, 0, 256, 280);
    g.fillStyle = '#17130e'; g.beginPath(); g.arc(128, 100, 84, 0, 7); g.fill();
    g.strokeStyle = '#5b4a36'; g.lineWidth = 4; for (let r = 16; r < 84; r += 14) { g.beginPath(); g.arc(128, 100, r, 0, 7); g.stroke(); }
    g.fillStyle = '#e6dcc2'; g.fillRect(14, 200, 228, 72);
    g.fillStyle = '#23241f'; g.font = '700 24px Arial'; g.textAlign = 'center'; g.fillText('STUDIO SPEAKER', 128, 226);
    g.font = '700 24px Arial'; g.fillText('OFF', 62, 260); g.fillStyle = '#9a9480'; g.fillText('ON', 196, 260);
  }), []);
  const { y, z, speaker: sx } = CONSOLE;
  return (
    <>
      <Plate map={speaker} at={[sx, y + 0.37, z + 0.02]} size={[0.56, 0.61]} glow={0.14} />
      {/* The toggle, pushed over to OFF. */}
      <mesh position={[sx, y + 0.13, z + 0.06]} rotation-z={0.7}><boxGeometry args={[0.03, 0.12, 0.03]} /><meshStandardMaterial color="#d8d4c6" metalness={0.5} roughness={0.3} /></mesh>
    </>
  );
}

/** His script, on the screen over the glass. Before the fight it shows the first line, and after it nothing; in the fight the panel on the player's screen is this one. */
function ScriptScreen() {
  const map = useMemo(() => painted(1280, 250, g => {
    g.fillStyle = '#07110d'; g.fillRect(0, 0, 1280, 250);
    g.fillStyle = '#5f8f78'; g.font = '700 34px "Courier New", monospace'; g.textAlign = 'left'; g.fillText('SCRIPT', 40, 52); g.textAlign = 'right'; g.fillText('LINE 1 OF 3', 1240, 52);
    g.fillStyle = '#c9ffe0'; g.font = '700 62px "Courier New", monospace'; g.textAlign = 'center'; g.fillText('This is the Emergency', 640, 130); g.fillText('Broadcast System.', 640, 204);
  }), []);
  const material = useMemo(() => new THREE.MeshBasicMaterial({ map, toneMapped: false }), [map]);
  const text = useRef<THREE.Mesh>(null);
  useFrame(() => { const { phase, ready } = useGame.getState(); text.current!.visible = !ready || (phase === 'scene' && (live.control === 'air')); });
  return (
    <>
      <mesh position={[0, 6.98, ROOM.glass + 0.06]}><boxGeometry args={[7.4, 1.6, 0.14]} /><meshStandardMaterial color="#121615" roughness={0.6} /></mesh>
      <mesh ref={text} position={[0, 6.98, ROOM.glass + 0.14]} material={material}><planeGeometry args={[7.2, 1.41]} /></mesh>
    </>
  );
}

export function ControlRoom(_: { quality: Quality }) {
  const parts = useRoom();
  const concrete = useSurface('dirty_concrete', 0.35, 0.35), floor = useSurface('dirty_concrete', 6, 6);
  const label = useMemo(() => signTexture([{ text: 'FOR ROOK', size: 100, color: '#1d2028' }], 512, 256, '#d9d2bd'), []);
  const { wall: W, doors: D, glass: G } = ROOM, { y, z } = CONSOLE;
  return (
    <>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0, (D + G) / 2 - 2.3]} receiveShadow>
        <planeGeometry args={[W * 2, D - G + 4.6]} />
        <meshStandardMaterial {...floor} color="#6f7a72" roughness={0.45} envMapIntensity={0.3} />
      </mesh>
      <mesh geometry={parts.wall} receiveShadow><meshStandardMaterial {...concrete} vertexColors roughness={0.95} /></mesh>
      <mesh geometry={parts.steel} receiveShadow><meshStandardMaterial vertexColors roughness={0.6} metalness={0.25} /></mesh>
      <mesh geometry={parts.desk} castShadow receiveShadow><meshStandardMaterial vertexColors roughness={0.7} /></mesh>
      <mesh geometry={parts.panel}><meshStandardMaterial vertexColors roughness={0.95} /></mesh>
      <CountyBoard />
      <Clock />
      <OnAir at={[8.6, 3.8, G + 0.2]} size={[2, 0.66]} />
      <ScriptScreen />
      <StudioGlass />
      <Deck at={[CONSOLE.deck, y + 0.03, z - 0.06]} />
      <Speaker />
      <mesh position={[CONSOLE.box, y + 0.102, z + 0.22]} rotation-x={-Math.PI / 2}><planeGeometry args={[0.27, 0.135]} /><meshStandardMaterial map={label} roughness={0.9} /></mesh>
    </>
  );
}
