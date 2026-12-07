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
import { softDot } from './textures';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// The last file is a living person: the hunter's body, unturned, which survivors wear in their own colours.
const FILES = [...[1, 2, 3, 4, 5].map(n => `/models/zombie${n}.glb`), '/models/hunter.glb'];
const LIVING = 5;
/** Story scenes only, made from the files above: Kai's mother (the woman's body, with her red scarf) and Theo. */
const MOM = 6, THEO = 7;
const MODEL: Record<number, number> = { [MOM]: 2, [THEO]: LIVING };
/** Which bodies and walks each kind uses. pace: metres per second the walk was recorded at. */
const STYLE: Record<Exclude<KindName, 'barrel' | 'page'>, { bodies: number[]; walks: { clip: string; pace: number }[]; scale: number }> = {
  walker: { bodies: [0, 2, 3], walks: [{ clip: 'f_walk_injured', pace: 1.15 }, { clip: 'm_walk_drunk', pace: 0.95 }], scale: 1 },
  runner: { bodies: [1, 2], walks: [{ clip: 'm_run_injured', pace: 3 }], scale: 0.98 },
  brute: { bodies: [4], walks: [{ clip: 'm_walk_bruised', pace: 0.8 }], scale: 1.22 },
  survivor: { bodies: [LIVING], walks: [{ clip: 'm_run_injured', pace: 1.9 }], scale: 0.96 },
  mom: { bodies: [MOM], walks: [{ clip: 'f_walk_injured', pace: 1.15 }], scale: 0.97 },
  theo: { bodies: [THEO], walks: [{ clip: 'm_walk_drunk', pace: 0.95 }], scale: 0.6 },
};
/** A knitted scarf, wound once round the neck with one end hanging down the front. */
const scarfShape = (() => {
  const ring = new THREE.TorusGeometry(0.075, 0.032, 6, 14).rotateX(Math.PI / 2);
  const end = new THREE.BoxGeometry(0.07, 0.24, 0.025).translate(0.035, -0.12, 0.085);
  return mergeGeometries([ring.toNonIndexed(), end.toNonIndexed()])!;
})();
/** Leaves on top of Theo's costume: the Oak Tree. */
const leavesShape = new THREE.IcosahedronGeometry(0.13, 0).scale(1.2, 0.55, 1.2);
/** Survivors' rain coats, so they do not look like Rook and differ from each other. */
const CLOTHES = ['#f0c63e', '#e0553c', '#4f86e0', '#5cb46c', '#e8843a'];
/** Metres to the side where survivors reach the fence: past the edge of the first-person view. */
const BYPASS = 3.8;
let dressed = 0;
/** A survivor's lantern: a bright flame for the bloom, and a soft halo so it shows on phones without bloom. */
const flame = new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 2.6, 0.8), toneMapped: false });
const flameOut = new THREE.MeshBasicMaterial({ color: '#2a1a10' });
const flameShape = new THREE.SphereGeometry(0.03, 8, 6);
let haloMaterial: THREE.SpriteMaterial | null = null;
const LANTERN_DROP = 0.32;
/** A rain hood, open at the face: a closed crown and a band round the back and sides. */
const hoodShape = (() => {
  const crown = new THREE.SphereGeometry(0.135, 14, 5, 0, Math.PI * 2, 0, Math.PI * 0.36);
  // The opening faces +z, the way the body faces.
  const band = new THREE.SphereGeometry(0.135, 14, 6, Math.PI / 2 + 0.95, Math.PI * 2 - 1.9, Math.PI * 0.36, Math.PI * 0.42);
  return mergeGeometries([crown.toNonIndexed(), band.toNonIndexed()])!;
})();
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
  /** Walking, jumping at the fence, falling dead, lying still, sinking away. Survivors flee once safe. */
  mode: 'walk' | 'lunge' | 'fall' | 'rest' | 'sink' | 'flee';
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
  /** A survivor's lantern, carried in the right hand, and the hood of the rain coat. */
  lantern: THREE.Group | null;
  hood: THREE.Mesh | null;
  /** The hood's turn and place relative to the head bone, measured once from the model's own pose. */
  hoodFix: THREE.Quaternion;
  hoodAt: THREE.Vector3;
}

/** Read by the word tags. */
export const bodies = new Map<number, Body>();

const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
const v = new THREE.Vector3(), hand = new THREE.Vector3(), headTurn = new THREE.Quaternion();

export function headOf(b: Body, out: THREE.Vector3): THREE.Vector3 {
  return out.set(b.root.position.x, b.root.position.y + 1.93 * b.scale, b.root.position.z);
}
export function chestOf(b: Body, out: THREE.Vector3): THREE.Vector3 {
  return out.set(b.root.position.x, 1.3 * b.scale, b.root.position.z);
}

export function Zombies({ engine }: { engine: GameEngine }) {
  const models = useGLTF(FILES, false, true), walks = useGLTF('/models/walks.glb', false, true);
  const lanternModel = useGLTF('/models/lantern.glb', false, true);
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
    const inner = copyBody(slim(models[MODEL[type] ?? type]!.scene, false));
    inner.scale.setScalar(0.01);
    inner.traverse(o => {
      const m = o as THREE.SkinnedMesh;
      if (!m.isMesh) return;
      m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false;
    });
    let lantern: THREE.Group | null = null, hood: THREE.Mesh | null = null;
    if (type === LIVING) {
      // A rain coat and hood of their own. The face keeps the living skin it has.
      const clothes = CLOTHES[dressed++ % CLOTHES.length]!;
      inner.traverse(o => {
        const m = o as THREE.Mesh;
        if (!m.isMesh || Array.isArray(m.material) || (m.material as THREE.Material).name !== 'body') return;
        m.material = (m.material as THREE.MeshStandardMaterial).clone();
        (m.material as THREE.MeshStandardMaterial).color.set(clothes);
      });
      hood = new THREE.Mesh(hoodShape, new THREE.MeshStandardMaterial({ color: clothes, roughness: 0.35, side: THREE.DoubleSide }));
      hood.castShadow = true;
      lantern = new THREE.Group();
      // The fence shows the same file in place, so its copy comes with the fence's position: clear it.
      const model = lanternModel.scene.clone();
      model.position.set(0, 0, 0); model.rotation.set(0, 0, 0); model.scale.setScalar(0.55);
      const light = new THREE.Mesh(flameShape, flame);
      light.position.y = 0.12; light.name = 'flame';
      haloMaterial ??= new THREE.SpriteMaterial({ map: softDot(), color: '#ffb066', transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
      const halo = new THREE.Sprite(haloMaterial);
      halo.position.y = 0.12; halo.scale.setScalar(0.85); halo.name = 'halo';
      lantern.add(model, light, halo);
    }
    let hoodAt = new THREE.Vector3(0, 0.1, -0.025);
    if (type === THEO) {
      // The costume: green all over, with a crown of leaves above the face.
      inner.traverse(o => {
        const m = o as THREE.Mesh;
        if (!m.isMesh || Array.isArray(m.material) || (m.material as THREE.Material).name !== 'body') return;
        m.material = (m.material as THREE.MeshStandardMaterial).clone();
        (m.material as THREE.MeshStandardMaterial).color.set('#4f7d3a');
      });
      hood = new THREE.Mesh(leavesShape, new THREE.MeshStandardMaterial({ color: '#3f7a32', roughness: 0.8, flatShading: true }));
      hoodAt = new THREE.Vector3(0, 0.27, -0.01);
    } else if (type === MOM) {
      hood = new THREE.Mesh(scarfShape, new THREE.MeshStandardMaterial({ color: '#b3261e', roughness: 0.9 }));
      hoodAt = new THREE.Vector3(0, -0.07, 0.01);
    }
    if (hood) hood.castShadow = true;
    applyMaterials(inner, useGame.getState().quality === 'low');
    const root = new THREE.Group();
    root.rotation.order = 'YXZ';
    root.add(inner);
    const mixer = new THREE.AnimationMixer(inner);
    const actions: Body['actions'] = {};
    for (const [name, c] of Object.entries(clips)) actions[name] = mixer.clipAction(c);
    const bones = findBones(inner);
    const base = POSED.map(n => [bones[n]!, bones[n]!.quaternion.clone()] as [THREE.Object3D, THREE.Quaternion]);
    // The model stands upright facing +z: how the head bone sits then is how the hood sits on it.
    root.updateMatrixWorld(true);
    const hoodFix = bones.Head!.getWorldQuaternion(new THREE.Quaternion()).invert();
    hoodAt.applyQuaternion(hoodFix);
    const skeletons = new Set<THREE.Skeleton>();
    inner.traverse(o => { const m = o as THREE.SkinnedMesh; if (m.isSkinnedMesh) skeletons.add(m.skeleton); });
    return { zombie: null, root, bones, base, skeletons: [...skeletons], frozen: false, mixer, actions, type, scale: 1, phase: 0, walkSpeed: 1, mode: 'walk', t: 0, forwardFall: false, side: 1, wound: null, pooled: false, owed: 0, lantern, hood, hoodFix, hoodAt };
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
    if (b.lantern) light(b, true);
    else if (b.hood) group.current!.add(b.hood);
    bodies.set(z.id, b);
    return b;
  }
  function kill(b: Body) {
    if (b.zombie) bodies.delete(b.zombie.id);
    b.zombie = null; b.mode = 'fall'; b.t = 0;
    dead.current.push(b);
  }
  function light(b: Body, on: boolean) {
    const l = b.lantern!;
    (l.getObjectByName('flame') as THREE.Mesh).material = on ? flame : flameOut;
    l.getObjectByName('halo')!.visible = on;
    if (on) group.current!.add(l, b.hood!);
  }
  /** Keeps the hood on the head, whatever the head is doing: running, falling, lying still. */
  function dress(b: Body) {
    if (!b.hood) return;
    b.bones.Head!.getWorldPosition(hand);
    b.bones.Head!.getWorldQuaternion(headTurn);
    b.hood.quaternion.copy(headTurn).multiply(b.hoodFix);
    b.hood.position.copy(v.copy(b.hoodAt).applyQuaternion(headTurn).multiplyScalar(b.scale).add(hand));
    b.hood.scale.setScalar(b.scale);
  }
  /** The lantern hangs from the right hand, upright whatever the arm does. The hood sits on the head. */
  function carry(b: Body) {
    if (!b.lantern) return;
    b.bones.R_Hand!.getWorldPosition(hand);
    b.lantern.position.set(hand.x, hand.y - LANTERN_DROP, hand.z);
    b.lantern.rotation.set(0, b.root.rotation.y, Math.sin(stage.time * 6 + b.phase) * 0.12);
  }
  function release(b: Body) {
    freeze(b, false);
    b.lantern?.removeFromParent();
    b.hood?.removeFromParent();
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
        if (b.lantern) {
          // A survivor drops the lantern, and it goes out.
          light(b, false);
          b.lantern.position.set(b.root.position.x + b.side * 0.5, 0.02, b.root.position.z + 0.3);
          b.lantern.rotation.set(0, b.phase, Math.PI / 2.2);
        }
        kill(b);
      } else if (e.type === 'saved') {
        // Safe: over to the side of the fence and away down the street, out of the line of fire.
        const b = bodies.get(e.zombie.id);
        if (b) { b.mode = 'flee'; b.t = 0; bodies.delete(e.zombie.id); b.zombie = null; dead.current.push(b); }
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
      if (b.lantern) { light(b, true); b.lantern.position.y = b.hood!.position.y = -50; b.lantern.traverse(o => { o.frustumCulled = false; }); }
      pool.current.push(b);
    }
    warmed.current = false;
    return () => { for (const b of pool.current) { b.root.removeFromParent(); b.lantern?.removeFromParent(); b.hood?.removeFromParent(); } pool.current.length = 0; };
  }, [models, clips]);

  useFrame((_, rawDt) => {
    const playing = useGame.getState().phase !== 'paused';
    const dt = playing ? Math.min(rawDt, 0.05) : 0;
    stage.hasAim = false;
    if (!warmed.current && useGame.getState().ready) {
      warmed.current = true;
      for (const b of pool.current) { b.root.removeFromParent(); b.lantern?.removeFromParent(); b.hood?.removeFromParent(); }
    }
    const target = engine.target, cheap = useGame.getState().quality === 'low';
    tick.current++;
    for (const z of engine.zombies) {
      if (z.kind.still) continue;   // drawn by Barrels and Pages
      const b = bodies.get(z.id) ?? take(z);
      const pz = START_Z + (END_Z - START_Z) * z.p;
      let x = zombieX(z.lane, pz), turn = 0;
      if (b.lantern) {
        // Survivors make for the end of the fence, so they never cross the line of fire once safe.
        const k = Math.min(1, Math.max(0, (z.p - 0.6) / 0.4)) ** 2, side = z.lane < 0 ? -1 : 1;
        x += (side * BYPASS - x) * k;
        turn = side * Math.min(0.7, k * 2);
      }
      b.root.position.set(x, 0, pz);
      b.root.rotation.y = Math.atan2(-x, 1 - pz) + turn;
      if (z === target) { chestOf(b, stage.aim); stage.hasAim = true; }
      // On "low", far zombies move their limbs every second frame. Nobody can see the difference.
      b.owed += z.doomed ? dt * 0.2 : dt * b.walkSpeed;
      if (cheap && z.p < 0.45 && (tick.current + z.id) % 2) continue;
      animate(b, b.owed);
      b.owed = 0;
      if (b.lantern) hold(b); else if (b.type === THEO) cover(b); else pose(b, Math.min(1, Math.max(0, (z.p - 0.35) / 0.4)));
      if (!z.doomed) carry(b);
      dress(b);
    }
    const keep = SETTINGS[useGame.getState().quality].corpses;
    for (let i = dead.current.length - 1; i >= 0; i--) {
      const b = dead.current[i]!;
      b.t += dt;
      dress(b);
      if (b.mode === 'lunge') { lunge(b, dt); continue; }
      if (b.mode === 'flee') {
        if (flee(b, dt)) { dead.current.splice(i, 1); release(b); }
        continue;
      }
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

  /** A survivor runs upright, holding the lantern up so Rook can see they are alive. */
  function hold(b: Body) {
    const yaw = b.root.rotation.y, wave = Math.sin(stage.time * 3 + b.phase) * 0.12;
    v.set(-0.35, 0.45 + wave, 0.8).normalize().applyAxisAngle(Y, yaw);
    aimBone(b.bones.R_UpperArm!, v, 0.85);
    v.set(-0.1, 0.25 + wave, 1).normalize().applyAxisAngle(Y, yaw);
    aimBone(b.bones.R_Forearm!, v, 0.8);
  }

  /** Theo, hands pressed over his ears, so he never hears the end of anything. */
  function cover(b: Body) {
    const yaw = b.root.rotation.y;
    for (const [s, k] of [['L', 1], ['R', -1]] as const) {
      // Elbows out at shoulder height, forearms up and in, palms flat on the ears.
      v.set(k * 0.7, -0.45, 0.45).normalize().applyAxisAngle(Y, yaw);
      aimBone(b.bones[s + '_UpperArm']!, v, 1);
      v.set(-k * 0.55, 0.75, 0.05).normalize().applyAxisAngle(Y, yaw);
      aimBone(b.bones[s + '_Forearm']!, v, 1);
    }
    turnAround(b.bones.Head!, X, 0.18);
  }

  /** Runs along the outside of the fence to the nearer side, then is gone. True once out of sight. */
  function flee(b: Body, dt: number): boolean {
    const s = b.root.position.x < 0 ? -1 : 1;
    b.root.rotation.y += (s * Math.PI / 2 - b.root.rotation.y) * Math.min(1, dt * 8);
    b.root.position.x += s * 3.2 * dt * Math.min(1, b.t * 3);
    b.root.position.z = END_Z;
    animate(b, dt * 1.6);
    hold(b);
    carry(b);
    return b.t > 4 || Math.abs(b.root.position.x) > 12;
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
