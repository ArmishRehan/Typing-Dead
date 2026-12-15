import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { phraseWords } from '../../engine/engine';
import type { GameEngine } from '../../engine/engine';
import { useGame } from '../../game/store';
import { live } from '../../story/live';
import { seeded } from '../shared';
import { ROOM } from './room';
import { painted } from './Tower';

/*
 * The studio's glass (level 10). The pane itself is nearly nothing, so the Announcer is always clear behind it. Every
 * word typed cracks it, round the edges and never over him; the last word of the last sentence shatters it. The cracks
 * and the pieces are all made when the level loads and only shown later, so nothing is built in the middle of a fight.
 */

/** The studio's glass as it is now, for the words that hit it (render3d/Announcer.tsx). */
const now = { cracks: 0 };
/** As many as there are words in his script up to the last line he gets to. */
const MOST = 24;
/** Kept clear: him, his head and the desk in front of him. */
const CLEAR = { half: 1.75 };

/** Where each crack starts: at the rim, left and right in turn, working round. */
const spots = (() => {
  const r = seeded(37), { half, low, top } = ROOM, out: [number, number][] = [];
  for (let i = 0; i < MOST; i++) {
    const s = i % 2 ? 1 : -1, row = ((i * 5) % 12) / 11;
    out.push([s * (CLEAR.half + 0.75 + r() * (half - CLEAR.half - 1.1)), low + 0.3 + row * (top - low - 0.6)]);
  }
  return out;
})();

/** Where the next word will hit the glass. */
export function nextCrack(out: THREE.Vector3): void {
  const [x, y] = spots[Math.min(MOST - 1, now.cracks)]!;
  out.set(x, y, ROOM.glass);
}

/** All the cracks in one shape, in the order they come, and where each one's lines end in it. */
function cracks(): { shape: THREE.BufferGeometry; ends: number[] } {
  const r = seeded(91), pos: number[] = [], alpha: number[] = [], ends = [0];
  const { half, low, top } = ROOM;
  const inside = (x: number, y: number) => Math.abs(x) < half && y > low && y < top && Math.abs(x) > CLEAR.half - 0.3;
  const line = (x0: number, y0: number, x1: number, y1: number, w0: number, w1: number, a: number) => {
    const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l;
    pos.push(x0 + nx * w0, y0 + ny * w0, 0, x0 - nx * w0, y0 - ny * w0, 0, x1 + nx * w1, y1 + ny * w1, 0);
    pos.push(x1 + nx * w1, y1 + ny * w1, 0, x0 - nx * w0, y0 - ny * w0, 0, x1 - nx * w1, y1 - ny * w1, 0);
    for (let i = 0; i < 6; i++) alpha.push(a, a, a);
  };
  for (const [cx, cy] of spots) {
    const arms = 8 + Math.floor(r() * 4), turn = r() * 6.28, reach: [number, number][][] = [];
    for (let k = 0; k < arms; k++) {
      let a = turn + k / arms * 6.28 + (r() - 0.5) * 0.4, x = cx, y = cy, w = 0.016;
      const pts: [number, number][] = [[x, y]], steps = 4 + Math.floor(r() * 4);
      for (let i = 0; i < steps; i++) {
        const l = 0.09 + r() * 0.24 * (1 + i * 0.25), nx = x + Math.cos(a) * l, ny = y + Math.sin(a) * l;
        if (!inside(nx, ny)) break;
        line(x, y, nx, ny, w, w * 0.72, 1);
        w *= 0.72; x = nx; y = ny; a += (r() - 0.5) * 0.7;
        pts.push([x, y]);
      }
      reach.push(pts);
    }
    // Two broken rings round the hit, joining the arms, and the white of the hit itself.
    for (const ring of [1, 2]) for (let k = 0; k < arms; k++) {
      const p = reach[k]![ring], q = reach[(k + 1) % arms]![ring];
      if (p && q && r() < 0.72) line(p[0], p[1], q[0], q[1], 0.007, 0.007, 0.7);
    }
    for (let k = 0; k < 7; k++) { const a = r() * 6.28; line(cx, cy, cx + Math.cos(a) * 0.07, cy + Math.sin(a) * 0.07, 0.035, 0.004, 1); }
    ends.push(pos.length / 3);
  }
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  shape.setAttribute('color', new THREE.Float32BufferAttribute(alpha, 3));
  return { shape, ends };
}

/** What is left in the frame once it has broken: teeth of glass all round. */
function teeth(): THREE.BufferGeometry {
  const r = seeded(17), pos: number[] = [], { half, low, top } = ROOM;
  const tooth = (x0: number, y0: number, x1: number, y1: number, inX: number, inY: number) => {
    const k = 0.2 + r() * 0.6, d = 0.1 + r() ** 2 * 0.5;
    pos.push(x0, y0, 0, x1, y1, 0, x0 + (x1 - x0) * k + inX * d, y0 + (y1 - y0) * k + inY * d, 0);
  };
  for (let x = -half; x < half; x += 0.34) for (const s of [-1, 1]) tooth(x, s < 0 ? low : top, Math.min(half, x + 0.36), s < 0 ? low : top, 0, -s * (s < 0 ? 0.7 : 1));
  for (let y = low; y < top; y += 0.32) for (const s of [-1, 1]) tooth(s * half, y, s * half, Math.min(top, y + 0.34), -s, 0);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  return g;
}

/** The pieces it breaks into. */
const PIECES = 190, GONE = 2.4;
interface Piece { x: number; y: number; vx: number; vy: number; vz: number; size: number; spin: number; turn: number; axis: THREE.Vector3 }
function pieces(): Piece[] {
  const r = seeded(53), { half, low, top } = ROOM;
  return Array.from({ length: PIECES }, () => {
    const x = (r() * 2 - 1) * half, y = low + r() * (top - low);
    // Out into the room, from the middle, then down.
    return { x, y, vx: x * 0.35 + (r() - 0.5) * 1.6, vy: r() * 2.4 - 0.4, vz: 1.2 + r() * 4.2, size: 0.1 + r() ** 2 * 0.4, spin: (r() - 0.5) * 16, turn: r() * 6.28, axis: new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize() };
  });
}

const m = new THREE.Matrix4(), q = new THREE.Quaternion(), at = new THREE.Vector3(), size = new THREE.Vector3();

export function StudioGlass() {
  const engine: GameEngine = useGame(s => s.engine);
  const pane = useRef<THREE.Mesh>(null), lines = useRef<THREE.Mesh>(null), rim = useRef<THREE.Mesh>(null), bits = useRef<THREE.InstancedMesh>(null);
  const state = useRef({ broken: -1 });
  const made = useMemo(() => {
    const map = painted(512, 160, g => {
      g.clearRect(0, 0, 512, 160);
      for (const [x, w, a] of [[34, 44, 0.16], [92, 14, 0.12], [430, 30, 0.1]] as const) {
        g.fillStyle = `rgba(210,235,230,${a})`;
        g.beginPath(); g.moveTo(x + 50, 0); g.lineTo(x + 50 + w, 0); g.lineTo(x + w, 160); g.lineTo(x, 160); g.fill();
      }
    });
    const piece = new THREE.BufferGeometry();
    piece.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.35, 0, 0.55, -0.2, 0, 0.1, 0.6, 0], 3));
    return { map, ...cracks(), teeth: teeth(), piece, pieces: pieces() };
  }, []);

  useEffect(() => {
    /** Words done in the sentences before this one: coming back from a checkpoint, the glass is as cracked as it was. */
    const before = () => (engine.plan.boss?.phases ?? []).slice(0, Math.max(0, engine.bossPhase - 1)).reduce((n, p) => n + phraseWords(p).length, 0);
    now.cracks = before(); state.current.broken = -1;
    return engine.on(e => {
      if (e.type === 'boss') now.cracks = Math.max(now.cracks, before());
      if (e.type !== 'kill' || !e.bullet.zombie.kind.boss) return;
      now.cracks = Math.min(MOST, now.cracks + 1);
      if (engine.bossDown) state.current.broken = 0;
    });
  }, [engine]);

  useFrame((_, rawDt) => {
    const s = state.current, { phase } = useGame.getState(), scene = phase === 'scene';
    // After the fight the story finds it broken, the pieces long since on the floor.
    const gone = scene ? live.boss === 'fallen' ? GONE : -1 : s.broken;
    if (!scene && s.broken >= 0 && phase !== 'paused') s.broken = Math.min(GONE, s.broken + Math.min(rawDt, 0.05));
    pane.current!.visible = gone < 0;
    rim.current!.visible = gone >= 0;
    const l = lines.current!, count = scene ? 0 : now.cracks;
    l.visible = gone < 0 && count > 0;
    l.geometry.setDrawRange(0, count > 0 ? made.ends[count]! : Infinity);
    const b = bits.current!, flying = gone >= 0 && gone < GONE;
    b.visible = flying;
    if (!flying) return;
    made.pieces.forEach((p, i) => {
      at.set(p.x + p.vx * gone, Math.max(0.03, p.y + p.vy * gone - 5.2 * gone * gone), ROOM.glass + 0.05 + p.vz * gone);
      const k = p.size * Math.min(1, Math.max(0, (GONE - gone) * 2));
      b.setMatrixAt(i, m.compose(at, q.setFromAxisAngle(p.axis, p.turn + p.spin * gone), size.setScalar(k)));
    });
    b.instanceMatrix.needsUpdate = true;
  });

  const { half, low, top, glass } = ROOM;
  return (
    <>
      <mesh ref={pane} position={[0, (low + top) / 2, glass]} renderOrder={3}><planeGeometry args={[half * 2, top - low]} /><meshBasicMaterial map={made.map} transparent opacity={0.2} depthWrite={false} fog={false} /></mesh>
      <mesh ref={lines} geometry={made.shape} position={[0, 0, glass + 0.02]} renderOrder={4} visible={false}><meshBasicMaterial color="#d6ece6" vertexColors transparent opacity={0.62} depthWrite={false} side={THREE.DoubleSide} fog={false} /></mesh>
      <mesh ref={rim} geometry={made.teeth} position={[0, 0, glass]} renderOrder={4} visible={false}><meshBasicMaterial color="#b9d6cf" transparent opacity={0.34} depthWrite={false} side={THREE.DoubleSide} fog={false} /></mesh>
      <instancedMesh ref={bits} args={[made.piece, undefined, PIECES]} frustumCulled={false} renderOrder={5} visible={false}><meshBasicMaterial color="#cfe9e2" transparent opacity={0.6} depthWrite={false} side={THREE.DoubleSide} fog={false} /></instancedMesh>
    </>
  );
}
