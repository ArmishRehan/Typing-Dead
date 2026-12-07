import { useGLTF } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { GameEngine } from '../engine/engine';
import { useGame } from '../game/store';
import { levelById } from '../levels';
import { levelOfScene } from '../story';
import { live } from '../story/live';
import { aimBone, findBones, turnAround, type Bones } from './bones';
import { applyMaterials } from './cheap';
import { HALL } from './scenery/Hall';
import { stage } from './shared';
import { copyBody, slim } from './slim';

/** Where the boss's words are pinned, by its zombie id: above its head, and where the word-bullets land. Read by the word tags. */
export const bossSpots = new Map<number, { head: THREE.Vector3; chest: THREE.Vector3 }>();

/**
 * Draws the level's boss, by its look. Only the Choir so far; the Announcer (level 10) adds its own look here.
 * In a story scene of a level with a boss, it is there too, shown when the shot asks for it (Shot.boss).
 */
export function Boss({ engine }: { engine: GameEngine }) {
  const inScene = useGame(s => s.phase === 'scene' ? levelById(levelOfScene(s.scene?.id))?.boss?.look : undefined);
  return (engine.plan.boss?.look ?? inScene) === 'choir' ? <Choir engine={engine} /> : null;
}

const FILES = [1, 2, 3, 4, 5].map(n => `/models/zombie${n}.glb`);
/** The woman's body. Ms Rowe wears a dark concert dress; the parents wear the choir's maroon robes. */
const WOMAN = 2;
const ROBE = '#5a1a22', DRESS = '#16141a';
/** Ms Rowe in front, the parents in two rows behind: [x, z, body]. Their order is the order they fall in, a phase at a time. */
const ROWE: [number, number, number] = [0, HALL.stageFront - 1.1, WOMAN];
const PARENTS: [number, number, number][] = [
  [-3.4, -22.6, 0], [3.4, -22.6, 3], [-1.1, -22.8, 1], [2.3, -21.6, 2], [-2.3, -21.6, 3], [1.1, -22.8, 0], [0, -21.7, 1],
];
const FALL = 0.9;

interface Singer { root: THREE.Group; bones: Bones; base: [THREE.Object3D, THREE.Quaternion][]; down: number; falling: boolean; lead: boolean; phase: number }

/**
 * The Choir (level 5): Ms Rowe and the parent choir on the stage, singing one phrase together, swaying as one.
 * Each phase won brings some of the parents down; the last word brings down the rest, and Ms Rowe.
 * They are posed once and only sway as a whole, so eight of them cost less than a few walking infected.
 */
function Choir({ engine }: { engine: GameEngine }) {
  const models = useGLTF(FILES, false, true);
  const group = useRef<THREE.Group>(null);
  const flinch = useRef(0);
  const singers = useMemo(() => [ROWE, ...PARENTS].map(([x, z, type], i) => make(models[type]!.scene, x, z, i === 0, i)), [models]);

  useEffect(() => {
    const g = group.current!;
    for (const s of singers) g.add(s.root);
    return () => { for (const s of singers) s.root.removeFromParent(); };
  }, [singers]);

  useEffect(() => {
    /** How many are down once this many phases are won: a share of the parents each phase, then everyone. */
    const down = (won: number) => {
      const phases = engine.plan.boss?.phases.length ?? 1;
      return won >= phases ? singers.length : Math.round(PARENTS.length / phases * won);
    };
    /** Brings down the first n parents (and Ms Rowe, when it is everyone): falling now, or already lying there. */
    const settle = (n: number, now: boolean) => singers.forEach((s, i) => {
      const goes = n >= singers.length || (i > 0 && i <= n);
      if (goes && !s.falling) { s.falling = true; s.down = now ? 0 : 1; }
      if (!goes) { s.falling = false; s.down = 0; }
    });
    // A fresh game: everyone stands. Coming back from a checkpoint, those who fell in earlier phases are already down.
    settle(down(Math.max(0, engine.bossPhase - 1)), false);
    const stop = engine.on(e => {
      if (e.type === 'boss' && e.first) settle(down(e.phase - 1), false);
      if (e.type === 'kill' && e.bullet.zombie.kind.boss) flinch.current = 1;
      if (e.type === 'bossHurt') settle(down(e.phase), true);
    });
    return () => { stop(); bossSpots.clear(); };
  }, [engine, singers]);

  useFrame((_, rawDt) => {
    const g = group.current!, boss = engine.boss, phase = useGame.getState().phase;
    // In a story scene, the Choir stands on the stage singing before the fight, or lies there after it.
    const shown = phase === 'scene' ? !!live.boss : !!boss;
    g.visible = shown;
    if (!boss) bossSpots.clear();
    if (!shown) return;
    if (phase === 'scene') for (const s of singers) { s.falling = live.boss === 'fallen'; s.down = s.falling ? 1 : 0; }
    const dt = phase === 'paused' ? 0 : Math.min(rawDt, 0.05), t = stage.time;
    flinch.current = Math.max(0, flinch.current - dt * 3);
    // Everyone sways together, to the same slow beat.
    const sway = Math.sin(t * 2.1) * 0.05, rest = engine.bossResting;
    for (const s of singers) {
      if (s.falling) s.down = Math.min(1, s.down + dt / FALL);
      const k = s.down * s.down;
      // Falling: backwards, a little to one side, onto the stage. Standing: swaying, and flinching at each word that lands.
      s.root.rotation.set(-k * 1.45 - (s.falling ? 0 : flinch.current * 0.1), s.root.rotation.y, s.falling ? k * (s.phase % 2 ? 0.12 : -0.12) : sway * (rest ? 0.3 : 1));
      if (s.lead && !s.falling) conduct(s, t, rest);
    }
    if (!boss) return;
    let spot = bossSpots.get(boss.id);
    if (!spot) bossSpots.set(boss.id, spot = { head: new THREE.Vector3(), chest: new THREE.Vector3() });
    const lead = singers[0]!.root.position;
    spot.head.set(lead.x, HALL.stageTop + 2.45, lead.z);
    spot.chest.set(lead.x, HALL.stageTop + 1.35, lead.z);
  });

  return <group ref={group} visible={false} />;
}

/** One singer, standing on the stage facing the hall, hands together in front, chin up. */
function make(scene: THREE.Object3D, x: number, z: number, lead: boolean, i: number): Singer {
  const inner = copyBody(slim(scene, false));
  inner.scale.setScalar(0.01);
  inner.traverse(o => {
    const m = o as THREE.SkinnedMesh;
    if (!m.isMesh) return;
    m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false;
    if (!Array.isArray(m.material) && (m.material as THREE.Material).name === 'body') {
      m.material = (m.material as THREE.MeshStandardMaterial).clone();
      (m.material as THREE.MeshStandardMaterial).color.set(lead ? DRESS : ROBE);
    }
  });
  applyMaterials(inner, useGame.getState().quality === 'low');
  const root = new THREE.Group();
  root.rotation.order = 'YXZ';
  root.add(inner);
  root.position.set(x, HALL.stageTop, z);
  // Turned a little toward the middle of the hall, where Rook is.
  root.rotation.y = Math.atan2(-x, 22) * 0.6;
  root.scale.setScalar(lead ? 1 : 0.97 + (i % 3) * 0.03);
  const bones = findBones(inner);
  root.updateMatrixWorld(true);
  const yaw = root.rotation.y;
  for (const [s, k] of [['L', 1], ['R', -1]] as const) {
    v.set(k * 0.18, -0.95, 0.25).normalize().applyAxisAngle(Y, yaw);
    aimBone(bones[s + '_UpperArm']!, v);
    v.set(-k * 0.55, 0.25, 0.8).normalize().applyAxisAngle(Y, yaw);
    aimBone(bones[s + '_Forearm']!, v);
  }
  turnAround(bones.Head!, X, -0.16);
  const base = (['L_UpperArm', 'R_UpperArm', 'L_Forearm', 'R_Forearm'] as const).map(n => [bones[n]!, bones[n]!.quaternion.clone()] as [THREE.Object3D, THREE.Quaternion]);
  return { root, bones, base, down: 0, falling: false, lead, phase: i };
}

const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3();

/** Ms Rowe leads: both arms up, beating time. Between phases her arms sink. */
function conduct(s: Singer, t: number, resting: boolean) {
  for (const [bone, rot] of s.base) bone.quaternion.copy(rot);
  const yaw = s.root.rotation.y, beat = Math.sin(t * 4.2) * 0.25, up = resting ? 0.2 : 1;
  for (const [side, k] of [['L', 1], ['R', -1]] as const) {
    v.set(k * 0.75, -0.1 + 0.55 * up + beat * 0.4 * up, 0.5).normalize().applyAxisAngle(Y, yaw);
    aimBone(s.bones[side + '_UpperArm']!, v, 0.9);
    v.set(k * 0.15, 0.2 + 0.7 * up + beat * up, 0.6).normalize().applyAxisAngle(Y, yaw);
    aimBone(s.bones[side + '_Forearm']!, v, 0.9);
  }
}
