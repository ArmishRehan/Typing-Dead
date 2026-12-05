import { useGLTF } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { GameEngine } from '../engine/engine';
import type { KindName, Zombie } from '../engine/types';
import { useGame } from '../game/store';
import { applyMaterials } from './cheap';
import { aimBone, findBones, turnAround, type Bones } from './bones';
import { blood } from './Blood';
import { copyBody, slim } from './slim';
import { END_Z, rand, SETTINGS, stage, START_Z, zombieX } from './shared';

const FILES = [1, 2, 3, 4, 5].map(n => `/models/zombie${n}.glb`);
/** Which bodies and walks each kind uses. pace: metres per second the walk was recorded at. */
const STYLE: Record<Exclude<KindName, 'barrel' | 'page'>, { bodies: number[]; walks: { clip: string; pace: number }[]; scale: number }> = {
  walker: { bodies: [0, 2, 3], walks: [{ clip: 'f_walk_injured', pace: 1.15 }, { clip: 'm_walk_drunk', pace: 0.95 }], scale: 1 },
  runner: { bodies: [1, 2], walks: [{ clip: 'm_run_injured', pace: 3 }], scale: 0.98 },
  brute: { bodies: [4], walks: [{ clip: 'm_walk_bruised', pace: 0.8 }], scale: 1.22 },
};
const FALL_TIME = 0.75;
/** Seconds a body stays before it sinks into the mud. */
const BODY_TIME = 4;
/** Every bone the code below bends. */
const POSED = ['L_UpperArm', 'R_UpperArm', 'L_Forearm', 'R_Forearm', 'L_Hand', 'R_Hand', 'Head', 'Spine1', 'L_Thigh', 'R_Thigh', 'L_Calf', 'R_Calf'];

/** Plays the recorded walk from where it was, without anything added on top. */
function animate(b: Body, dt: number): void {
  for (const [bone, rot] of b.base) bone.quaternion.copy(rot);
  b.mixer.update(dt);
  for (const [bone, rot] of b.base) rot.copy(bone.quaternion);
}
const nothing = () => {};
/** A body at rest costs almost nothing: its bones are not worked out again until it moves. */
function freeze(b: Body, on: boolean): void {
  if (b.frozen === on) return;
  b.frozen = on;
  if (on) b.root.updateMatrixWorld(true);
  for (const o of [b.root, ...b.skeletons] as { updateMatrixWorld?: unknown; update?: unknown }[]) {
    const key = o === b.root ? 'updateMatrixWorld' : 'update';
    if (on) { if (key === 'update') (o as THREE.Skeleton).update(); o[key] = nothing; } else delete o[key];
  }
}

export interface Body {
  zombie: Zombie | null;
  root: THREE.Group;
  bones: Bones;
  mixer: THREE.AnimationMixer;
  actions: Record<string, THREE.AnimationAction>;
  type: number;
  scale: number;
  phase: number;
  walkSpeed: number;
  /** Walking, jumping at the fence, falling dead, lying still, sinking away. */
  mode: 'walk' | 'lunge' | 'fall' | 'rest' | 'sink';
  t: number;
  forwardFall: boolean;
  side: number;
  wound: THREE.Mesh | null;
  pooled: boolean;
  /** Animation time not shown yet. */
  owed: number;
  /** Rotations before the zombie look is added, so it is never added twice. */
  base: [THREE.Object3D, THREE.Quaternion][];
  skeletons: THREE.Skeleton[];
  frozen: boolean;
}

/** Read by the word tags. */
export const bodies = new Map<number, Body>();

const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
const v = new THREE.Vector3();

export function headOf(b: Body, out: THREE.Vector3): THREE.Vector3 {
  return out.set(b.root.position.x, b.root.position.y + 1.93 * b.scale, b.root.position.z);
}
export function chestOf(b: Body, out: THREE.Vector3): THREE.Vector3 {
  return out.set(b.root.position.x, 1.3 * b.scale, b.root.position.z);
}

export function Zombies({ engine }: { engine: GameEngine }) {
  const models = useGLTF(FILES, false, true), walks = useGLTF('/models/walks.glb', false, true);
  const group = useRef<THREE.Group>(null);
  const warmed = useRef(false), tick = useRef(0);
  const pool = useRef<Body[]>([]), dead = useRef<Body[]>([]);

  const clips = useMemo(() => {
    const out: Record<string, THREE.AnimationClip> = {};
    for (const c of walks.animations) {
      const copy = c.clone();
      for (const t of copy.tracks) {
        // The game moves zombies, so the walk itself stays in place.
        if (t.name.endsWith('Bip01.position')) for (let i = 0; i < t.values.length; i += 3) { t.values[i] = 0; t.values[i + 2] = 0; }
      }
      out[c.name] = copy;
    }
    return out;
  }, [walks]);

  function make(type: number): Body {
    const inner = copyBody(slim(models[type]!.scene, false));
    inner.scale.setScalar(0.01);
    inner.traverse(o => {
      const m = o as THREE.SkinnedMesh;
      if (!m.isMesh) return;
      m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false;
    });
    applyMaterials(inner, useGame.getState().quality === 'low');
    const root = new THREE.Group();
    root.rotation.order = 'YXZ';
    root.add(inner);
    const mixer = new THREE.AnimationMixer(inner);
    const actions: Body['actions'] = {};
    for (const [name, c] of Object.entries(clips)) actions[name] = mixer.clipAction(c);
    const bones = findBones(inner);
    const base = POSED.map(n => [bones[n]!, bones[n]!.quaternion.clone()] as [THREE.Object3D, THREE.Quaternion]);
    const skeletons = new Set<THREE.Skeleton>();
    inner.traverse(o => { const m = o as THREE.SkinnedMesh; if (m.isSkinnedMesh) skeletons.add(m.skeleton); });
    return { zombie: null, root, bones, base, skeletons: [...skeletons], frozen: false, mixer, actions, type, scale: 1, phase: 0, walkSpeed: 1, mode: 'walk', t: 0, forwardFall: false, side: 1, wound: null, pooled: false, owed: 0 };
  }
  function take(z: Zombie): Body {
    const style = STYLE[z.kind.name as keyof typeof STYLE];
    const type = style.bodies[z.id % style.bodies.length]!;
    const at = pool.current.findIndex(b => b.type === type);
    const b = at >= 0 ? pool.current.splice(at, 1)[0]! : make(type);
    if (at >= 0) applyMaterials(b.root, useGame.getState().quality === 'low');
    const walk = style.walks[z.id % style.walks.length]!;
    b.zombie = z; b.mode = 'walk'; b.t = 0; b.pooled = false; b.owed = 0;
    b.scale = style.scale * rand(0.95, 1.05);
    b.phase = rand(0, 6); b.side = Math.random() < 0.5 ? -1 : 1; b.forwardFall = Math.random() < 0.35;
    b.walkSpeed = (z.speed * (END_Z - START_Z)) / walk.pace / b.scale;
    freeze(b, false);
    b.mixer.stopAllAction();
    for (const [bone, rot] of b.base) rot.copy(bone.quaternion);
    const a = b.actions[walk.clip]!;
    a.reset().play();
    a.time = rand(0, a.getClip().duration);
    b.root.scale.setScalar(b.scale); b.root.rotation.set(0, 0, 0); b.root.position.y = 0; b.root.visible = true;
    b.wound?.removeFromParent(); b.wound = null;
    group.current!.add(b.root);
    bodies.set(z.id, b);
    return b;
  }
  function kill(b: Body) {
    if (b.zombie) bodies.delete(b.zombie.id);
    b.zombie = null; b.mode = 'fall'; b.t = 0;
    dead.current.push(b);
  }
  function release(b: Body) {
    freeze(b, false);
    b.root.removeFromParent();
    b.wound?.removeFromParent(); b.wound = null;
    pool.current.push(b);
  }

  useEffect(() => {
    const stop = engine.on(e => {
      if (e.type === 'kill') {
        const b = bodies.get(e.bullet.zombie.id);
        if (!b) return;
        chestOf(b, v);
        blood.burst(v, 1);
        if (useGame.getState().blood) b.wound = blood.wound(b.bones.Spine2!);
        kill(b);
      } else if (e.type === 'bite') {
        const b = bodies.get(e.zombie.id);
        if (b) { b.mode = 'lunge'; b.t = 0; bodies.delete(e.zombie.id); b.zombie = null; dead.current.push(b); }
      }
    });
    return () => {
      stop();
      for (const b of [...bodies.values(), ...dead.current]) release(b);
      bodies.clear(); dead.current = [];
      blood.clear();
    };
  }, [engine]);

  // Warm-up: build one of each before the first wave, so nothing stutters mid-game.
  useEffect(() => {
    if (!pool.current.length) for (let i = 0; i < FILES.length; i++) {
      const b = make(i);
      b.root.position.y = -50;   // drawn once out of sight, so its textures are ready
      group.current!.add(b.root);
      pool.current.push(b);
    }
    warmed.current = false;
    return () => { for (const b of pool.current) b.root.removeFromParent(); pool.current.length = 0; };
  }, [models, clips]);

  useFrame((_, rawDt) => {
    const playing = useGame.getState().phase !== 'paused';
    const dt = playing ? Math.min(rawDt, 0.05) : 0;
    stage.hasAim = false;
    if (!warmed.current && useGame.getState().ready) {
      warmed.current = true;
      for (const b of pool.current) b.root.removeFromParent();
    }
    const target = engine.target, cheap = useGame.getState().quality === 'low';
    tick.current++;
    for (const z of engine.zombies) {
      if (z.kind.still) continue;   // drawn by Barrels and Pages
      const b = bodies.get(z.id) ?? take(z);
      const pz = START_Z + (END_Z - START_Z) * z.p;
      b.root.position.set(zombieX(z.lane, pz), 0, pz);
      b.root.rotation.y = Math.atan2(-b.root.position.x, 1 - pz);
      if (z === target) { chestOf(b, stage.aim); stage.hasAim = true; }
      // On "low", far zombies move their limbs every second frame. Nobody can see the difference.
      b.owed += z.doomed ? dt * 0.2 : dt * b.walkSpeed;
      if (cheap && z.p < 0.45 && (tick.current + z.id) % 2) continue;
      animate(b, b.owed);
      b.owed = 0;
      pose(b, Math.min(1, Math.max(0, (z.p - 0.35) / 0.4)));
    }
    const keep = SETTINGS[useGame.getState().quality].corpses;
    for (let i = dead.current.length - 1; i >= 0; i--) {
      const b = dead.current[i]!;
      b.t += dt;
      if (b.mode === 'lunge') { lunge(b, dt); continue; }
      if (b.mode === 'fall') {
        fall(b, dt);
        if (b.t > FALL_TIME + 0.1) { b.mode = 'rest'; freeze(b, true); }
        continue;
      }
      const tooMany = dead.current.length - i > keep;
      if (b.mode === 'rest' && (b.t > BODY_TIME || tooMany)) { b.mode = 'sink'; freeze(b, false); }
      if (b.mode === 'sink') b.root.position.y -= dt * 0.8;
      if (b.root.position.y < -0.6) { dead.current.splice(i, 1); release(b); }
    }
  }, -2);

  /** Adds the zombie look on top of the recorded walk: reaching arms and a lolling head. */
  function pose(b: Body, reachAmount: number) {
    const { bones } = b, t = stage.time;
    const yaw = b.root.rotation.y;
    if (reachAmount > 0.01) {
      for (const [s, k] of [['L', 1], ['R', -1]] as const) {
        const w = reachAmount * (s === (b.side > 0 ? 'L' : 'R') ? 0.95 : 0.6);
        const up = Math.sin(t * 2.1 + b.phase + k) * 0.16;
        v.set(k * 0.22, -0.16 + up, 1).normalize().applyAxisAngle(Y, yaw);
        aimBone(bones[s + '_UpperArm']!, v, w);
        v.set(-k * 0.1, 0.12 + up, 1).normalize().applyAxisAngle(Y, yaw);
        aimBone(bones[s + '_Forearm']!, v, w);
        bones[s + '_Hand']!.rotateZ(0.5 * w);
      }
    }
    turnAround(bones.Head!, Z, b.side * (0.2 + Math.sin(t * 1.3 + b.phase) * 0.12));
    turnAround(bones.Head!, X, -0.12);
  }

  function lunge(b: Body, dt: number) {
    animate(b, dt * 1.4);
    pose(b, 1);
    const k = Math.sin(Math.min(1, b.t / 0.45) * Math.PI);
    b.root.position.z = END_Z + k * 0.35;
    b.root.rotation.x = k * 0.22;
    if (b.t > 0.45) {
      chestOf(b, v);
      blood.burst(v, 0.6);
      b.mode = 'fall'; b.t = 0; b.forwardFall = false;
    }
  }

  /** Falls like a cut-down body: jerks from the hit, knees give, then drops with a small bounce. */
  function fall(b: Body, dt: number) {
    const k = Math.min(1, b.t / FALL_TIME);
    animate(b, dt * Math.max(0, 0.5 - k));
    const drop = k < 0.82 ? (k / 0.82) ** 2 : 1 - Math.sin(((k - 0.82) / 0.18) * Math.PI) * 0.04;
    const dir = b.forwardFall ? 1 : -1;
    b.root.rotation.x = dir * drop * 1.5;
    b.root.rotation.z = b.side * drop * 0.16;
    b.root.position.y = drop * 0.12;
    if (b.t < FALL_TIME) b.root.position.z -= dt * (b.forwardFall ? 0.1 : 1.1) * (1 - k);
    const jerk = Math.max(0, 1 - b.t / 0.3);
    turnAround(b.bones.Spine1!, X, -dir * 0.1 - jerk * 0.55);
    turnAround(b.bones.Head!, X, -jerk * 0.5 + dir * drop * 0.2);
    for (const s of ['L', 'R'] as const) {   // legs end up flat, not frozen mid-step
      v.set(s === 'L' ? 0.12 : -0.2, -(1 - drop) - 0.04, dir * drop * -1).normalize();
      aimBone(b.bones[s + '_Thigh']!, v, drop * 0.85);
    }
    const bendKnee = Math.sin(Math.min(1, k * 1.1) * Math.PI) * 0.7 * (1 - drop) + drop * 0.12;
    b.bones.L_Calf!.rotateZ(-bendKnee); b.bones.R_Calf!.rotateZ(-bendKnee * 0.5);
    for (const [s, side] of [['L', 1], ['R', -1]] as const) {
      v.set(side * (0.8 + 0.2 * b.side), 0.15 * (1 - drop), b.forwardFall ? -0.1 : -0.5).normalize();
      aimBone(b.bones[s + '_UpperArm']!, v, Math.min(1, k * 1.4) * 0.9);
      v.y = -0.06; v.normalize();
      aimBone(b.bones[s + '_Forearm']!, v, Math.min(1, k * 1.4) * 0.85);
    }
    if (k >= 1 && !b.pooled) {
      b.pooled = true;
      v.set(b.root.position.x, 0, b.root.position.z + dir * 1.25);
      blood.pool(v);
    }
  }

  return <group ref={group} />;
}
