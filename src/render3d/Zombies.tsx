import { useGLTF } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { GameEngine } from '../engine/engine';
import type { KindName, Zombie } from '../engine/types';
import { useGame } from '../game/store';
import { sceneById } from '../story';
import { CONFIG } from '../engine/config';
import { applyMaterials } from './cheap';
import { joinByMaterial, mergeShadows, prepare } from './speed';
import { aimBone, aimHand, findBones, reachTo, turnAround, type Bones } from './bones';
import { blood } from './Blood';
import { copyBody, slim } from './slim';
import { BACK_END_Z, BACK_START_Z, BACK_WIDE, END_Z, everyBody, HUNTER_Z, rand, SETTINGS, stage, START_Z, warmUp, zombieX } from './shared';
import { softDot } from './textures';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// The last file is a living person: the hunter's body, unturned, which survivors wear in their own colours.
const FILES = [...[1, 2, 3, 4, 5].map(n => `/models/zombie${n}.glb`), '/models/hunter.glb'];
const LIVING = 5;
/**
 * Made from the files above: Kai's mother (the woman's body, with her red scarf) and Theo. Theo is only in story scenes;
 * Mom also joins the Choir fight from the front row. She is shown gently: no blood when she falls, and she is soon gone.
 */
const MOM = 6, THEO = 7;
/** Spitters (level 6): patients from the ER, in hospital gowns, made from two men's bodies and the woman's. */
const SPITTERS = [8, 9, 10];
/** Crawlers (level 7): long dead, skin gone grey-white, so they show against the dark floor they drag along. */
const CRAWLERS = [11, 12, 13];
/** Soldiers in armour (level 8): two men's bodies in olive fatigues, with a helmet and a plate vest. */
const SOLDIERS = [14, 15];
const MODEL: Record<number, number> = { [MOM]: 2, [THEO]: LIVING, 8: 0, 9: 2, 10: 3, 11: 0, 12: 2, 13: 3, 14: 0, 15: 3 };
/** Which bodies and walks each kind uses. pace: metres per second the walk was recorded at. */
const STYLE: Record<Exclude<KindName, 'barrel' | 'page' | 'boss'>, { bodies: number[]; walks: { clip: string; pace: number }[]; scale: number }> = {
  walker: { bodies: [0, 2, 3], walks: [{ clip: 'f_walk_injured', pace: 1.15 }, { clip: 'm_walk_drunk', pace: 0.95 }], scale: 1 },
  runner: { bodies: [1, 2], walks: [{ clip: 'm_run_injured', pace: 3 }], scale: 0.98 },
  brute: { bodies: [4], walks: [{ clip: 'm_walk_bruised', pace: 0.8 }], scale: 1.22 },
  // The giant of an endless hunt: the brute's body, half as big again.
  giant: { bodies: [4], walks: [{ clip: 'm_walk_bruised', pace: 0.8 }], scale: 1.75 },
  // Crawlers are posed low over the ground in code (crawlPose); the walk only keeps their bodies breathing.
  crawler: { bodies: CRAWLERS, walks: [{ clip: 'm_walk_drunk', pace: 0.95 }], scale: 1 },
  soldier: { bodies: SOLDIERS, walks: [{ clip: 'm_walk_drunk', pace: 0.95 }, { clip: 'f_walk_injured', pace: 1.15 }], scale: 1.02 },
  spitter: { bodies: SPITTERS, walks: [{ clip: 'm_walk_drunk', pace: 0.95 }, { clip: 'f_walk_injured', pace: 1.15 }], scale: 0.98 },
  survivor: { bodies: [LIVING], walks: [{ clip: 'm_run_injured', pace: 1.9 }], scale: 0.96 },
  mom: { bodies: [MOM], walks: [{ clip: 'f_walk_injured', pace: 1.15 }], scale: 0.97 },
  theo: { bodies: [THEO], walks: [{ clip: 'm_walk_drunk', pace: 0.95 }], scale: 0.6 },
};
/** Paints every vertex of a shape one colour, so differently coloured pieces can share one mesh. */
function paint(g: THREE.BufferGeometry, color: string): THREE.BufferGeometry {
  const c = new THREE.Color(color), n = g.getAttribute('position').count, list = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(list, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(list, 3));
  return g;
}
/**
 * Mom's knitted scarf: a thick loop wound round the neck, knotted at the front, with two flat ends of
 * different lengths hanging down her chest, fringed at the bottom. Origin at the head bone, facing +z.
 */
export const scarfShape = (() => {
  const parts: THREE.BufferGeometry[] = [];
  // The loop: slightly lower at the front, where it rests on the collarbones.
  const loop = new THREE.CatmullRomCurve3(Array.from({ length: 12 }, (_, i) => {
    const a = (i / 12) * Math.PI * 2;
    return new THREE.Vector3(Math.sin(a) * 0.085, -0.1 - Math.cos(a) * 0.025, Math.cos(a) * 0.08);
  }), true);
  parts.push(new THREE.TubeGeometry(loop, 40, 0.03, 8, true));
  parts.push(new THREE.SphereGeometry(0.038, 10, 8).scale(1.2, 1, 0.8).translate(0.03, -0.13, 0.09));   // the knot
  // The two ends: knitted strips, flat, falling over the chest with a little curve.
  for (const [x, length, lean] of [[0.045, 0.3, 0.02], [0.005, 0.24, -0.015]] as const) {
    const end = new THREE.CatmullRomCurve3([
      new THREE.Vector3(x, -0.13, 0.1), new THREE.Vector3(x + lean, -0.13 - length * 0.5, 0.125), new THREE.Vector3(x + lean * 1.6, -0.13 - length, 0.12),
    ]);
    const strip = new THREE.TubeGeometry(end, 10, 0.03, 8, false);
    // Flatten it front to back, about its own middle.
    const mid = end.getPoint(0.5);
    strip.translate(0, 0, -mid.z).scale(1, 1, 0.35).translate(0, 0, mid.z);
    parts.push(strip);
    for (let f = -2; f <= 2; f++) {   // fringe
      parts.push(new THREE.BoxGeometry(0.006, 0.04, 0.006).translate(x + lean * 1.6 + f * 0.011, -0.13 - length - 0.02, 0.12));
    }
  }
  return mergeGeometries(parts.map(g => g.index ? g.toNonIndexed() : g))!;
})();
/**
 * The top of Theo's Oak Tree costume: a round crown of leafy clumps framing his face, open in front,
 * with a few acorns. Origin at the head bone, facing +z.
 */
const leavesShape = (() => {
  const parts: THREE.BufferGeometry[] = [];
  const greens = ['#2f5e22', '#3b6e28', '#24501b', '#467a2e'];
  const clump = (x: number, y: number, z: number, r: number, i: number) =>
    parts.push(paint(new THREE.IcosahedronGeometry(r, 0).rotateY(i).rotateX(i * 0.7).translate(x, y, z).toNonIndexed(), greens[i % greens.length]!));
  // A ring round the face, from one cheek over the top to the other.
  for (let i = 0; i <= 10; i++) {
    const a = -0.35 + (i / 10) * (Math.PI + 0.7);
    clump(Math.cos(a) * 0.22, 0.1 + Math.sin(a) * 0.21, -0.03, 0.075 + (i % 3) * 0.012, i);
  }
  // Behind it, a fuller crown so it reads as a tree from the side.
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    clump(Math.cos(a) * 0.15, 0.2 + Math.sin(a) * 0.1, -0.1 + Math.sin(a * 2) * 0.03, 0.11, i + 3);
  }
  clump(0, 0.34, -0.05, 0.12, 1);
  for (const [x, y] of [[-0.17, 0.27], [0.21, 0.2], [0.05, 0.33]] as const) {
    parts.push(paint(new THREE.SphereGeometry(0.025, 8, 6).scale(1, 1.25, 1).translate(x, y, 0.1).toNonIndexed(), '#8a5a2b'));
  }
  return mergeGeometries(parts)!;
})();
/** Leaves round the top of Theo's trunk, on his shoulders. Origin at the middle of the trunk. */
const shoulderLeaves = (() => {
  const greens = ['#2f5e22', '#3b6e28', '#24501b', '#467a2e'], parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    parts.push(paint(new THREE.IcosahedronGeometry(0.075 + (i % 3) * 0.012, 0).rotateY(i).translate(Math.sin(a) * 0.21, 0.3 + (i % 2) * 0.03, Math.cos(a) * 0.2).toNonIndexed(), greens[i % 4]!));
  }
  return mergeGeometries(parts)!;
})();
/** Bark for Theo's costume: dark brown felt with ridges and grooves. Painted once, so nothing is downloaded. */
let barkTexture: THREE.CanvasTexture | null = null;
function bark(): THREE.CanvasTexture {
  if (barkTexture) return barkTexture;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = '#5a3a20'; g.fillRect(0, 0, 128, 128);
  let seed = 7;
  const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 70; i++) {
    g.fillStyle = r() < 0.5 ? '#2b1a0d' : '#6a4526';
    g.fillRect(r() * 128, r() * 128, 1.5 + r() * 3, 12 + r() * 40);
  }
  barkTexture = new THREE.CanvasTexture(c);
  barkTexture.colorSpace = THREE.SRGBColorSpace;
  barkTexture.wrapS = barkTexture.wrapT = THREE.RepeatWrapping;
  return barkTexture;
}
/** A hospital gown's print: small pale diamonds on washed-out blue. Painted once. */
let gownTexture: THREE.CanvasTexture | null = null;
function gownPrint(): THREE.CanvasTexture {
  if (gownTexture) return gownTexture;
  // Worn, washed-out cotton: a dull blue-grey with a small print, grimy and stained. Dark enough not to glow under
  // the ward's ceiling lights.
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = '#3d525a'; g.fillRect(0, 0, 128, 128);
  g.fillStyle = '#5a7179';
  for (let y = 0; y < 128; y += 16) for (let x = (y / 16) % 2 ? 8 : 0; x < 128; x += 16) {
    g.beginPath(); g.moveTo(x, y - 2.5); g.lineTo(x + 2.5, y); g.lineTo(x, y + 2.5); g.lineTo(x - 2.5, y); g.fill();
  }
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 26; i++) {
    const x = rnd() * 128, y = rnd() * 128, r = 4 + rnd() * 14;
    const tone = rnd() < 0.3 ? '74, 92, 30' : rnd() < 0.5 ? '70, 22, 16' : '38, 36, 30';
    const blot = g.createRadialGradient(x, y, 0, x, y, r);
    blot.addColorStop(0, `rgba(${tone}, ${0.35 + rnd() * 0.3})`);
    blot.addColorStop(1, `rgba(${tone}, 0)`);
    g.fillStyle = blot; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  gownTexture = new THREE.CanvasTexture(c);
  gownTexture.colorSpace = THREE.SRGBColorSpace;
  gownTexture.wrapS = gownTexture.wrapT = THREE.RepeatWrapping;
  gownTexture.repeat.set(3, 3);
  return gownTexture;
}
/** Fatigues: olive drab with darker woodland blotches, worn and muddy. Painted once. */
let fatigueTexture: THREE.CanvasTexture | null = null;
function fatigues(): THREE.CanvasTexture {
  if (fatigueTexture) return fatigueTexture;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = '#474d34'; g.fillRect(0, 0, 128, 128);
  let seed = 23;
  const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (const [color, n] of [['#3a4029', 60], ['#545a3e', 40], ['#2d3121', 30]] as const) {
    g.fillStyle = color;
    for (let i = 0; i < n; i++) { g.beginPath(); g.ellipse(r() * 128, r() * 128, 2 + r() * 5, 1 + r() * 3, r() * 3, 0, 7); g.fill(); }
  }
  for (let i = 0; i < 40; i++) { g.fillStyle = 'rgba(40,30,20,.18)'; g.fillRect(r() * 128, r() * 128, 2 + r() * 5, 1 + r() * 3); }
  fatigueTexture = new THREE.CanvasTexture(c);
  fatigueTexture.colorSpace = THREE.SRGBColorSpace;
  fatigueTexture.wrapS = fatigueTexture.wrapT = THREE.RepeatWrapping;
  fatigueTexture.repeat.set(3, 3);
  return fatigueTexture;
}
/** Spit hanging from a spitter's mouth and down its chin. Origin at the head bone, facing +z. */
const droolShape = (() => {
  const parts: THREE.BufferGeometry[] = [];
  for (const [x, length] of [[-0.012, 0.1], [0.018, 0.16]] as const) {
    const strand = new THREE.CatmullRomCurve3([
      new THREE.Vector3(x, -0.06, 0.1), new THREE.Vector3(x * 1.4, -0.06 - length * 0.5, 0.11), new THREE.Vector3(x * 1.6, -0.06 - length, 0.105),
    ]);
    parts.push(new THREE.TubeGeometry(strand, 6, 0.008, 5, false).toNonIndexed());
    parts.push(new THREE.SphereGeometry(0.014, 6, 5).translate(x * 1.6, -0.06 - length, 0.105).toNonIndexed());
  }
  return mergeGeometries(parts)!;
})();
const droolMaterial = new THREE.MeshStandardMaterial({ color: '#7f9f2a', emissive: '#3c5210', emissiveIntensity: 0.2, roughness: 0.2 });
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
/**
 * A soldier's helmet: a rounded steel shell with a rim, worn low over the brow, a strap down each side. Origin at the head
 * bone, facing +z.
 */
export const helmetShape = (() => {
  const parts: THREE.BufferGeometry[] = [];
  parts.push(new THREE.SphereGeometry(0.132, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(1.04, 1.1, 1.16).translate(0, 0.1, -0.005));
  parts.push(new THREE.TorusGeometry(0.134, 0.01, 6, 24).rotateX(Math.PI / 2).scale(1.04, 1, 1.16).translate(0, 0.102, -0.005));
  for (const s of [-1, 1]) parts.push(new THREE.BoxGeometry(0.01, 0.1, 0.018).translate(s * 0.118, 0.055, 0.01));
  return mergeGeometries(parts.map(g => g.index ? g.toNonIndexed() : g))!;
})();
/**
 * A plate vest, worn over the chest: a plate front and back, straps over the shoulders and round the sides, pouches
 * along the front. Origin at the middle of the chest, facing +z, in the body's own size.
 */
export const vestShape = (() => {
  const parts: THREE.BufferGeometry[] = [];
  parts.push(new THREE.BoxGeometry(0.31, 0.33, 0.045).translate(0, 0, 0.12));          // front plate
  parts.push(new THREE.BoxGeometry(0.31, 0.35, 0.045).translate(0, 0.01, -0.12));       // back plate
  for (const s of [-1, 1]) {
    parts.push(new THREE.BoxGeometry(0.04, 0.18, 0.26).translate(s * 0.155, -0.06, 0));  // the side straps
    parts.push(new THREE.BoxGeometry(0.06, 0.03, 0.26).translate(s * 0.09, 0.175, 0));   // over the shoulders
  }
  for (const x of [-0.095, 0, 0.095]) parts.push(new THREE.BoxGeometry(0.075, 0.09, 0.04).translate(x, -0.11, 0.16));   // pouches
  return mergeGeometries(parts.map(g => g.toNonIndexed()))!;
})();
/** One olive drab for the helmet and the vest, on the body and fallen: one shader for all of it. */
export const armourMaterial = new THREE.MeshStandardMaterial({ color: '#3b4230', roughness: 0.85, metalness: 0, envMapIntensity: 0.4 });

const FALL_TIME = 0.75;
/** Where the vest sits from the chest bone, in metres as the model stands: a little up, a little forward. */
const VEST_LIFT = 0.02, VEST_FORWARD = 0.01;
/**
 * A crawler lies tipped forward this far (radians: nearly flat), raised a little, its feet this far behind where it is on the field:
 * so its head and hands, not its feet, are at its place, and it never reaches through the barricade.
 */
const CRAWL_TILT = 1.5, CRAWL_LIFT = 0.1, CRAWL_BACK = 1.35;
/** Seconds a body stays before it goes: into the mud, or fading away. Mom's goes sooner. Indoors they stay longer. */
const BODY_TIME = 4, GENTLE_TIME = 1.6, INDOOR_TIME = 9;
/** Seconds a body takes to fade away where the ground is hard, and it cannot sink (Scenery.indoors and hardGround). */
const FADE_TIME = 0.9;

/** Gives a body see-through copies of its materials, to fade it out. Its own are kept to put back. */
function seeThrough(root: THREE.Object3D): void {
  root.traverse(o => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || Array.isArray(m.material) || m.userData.solid) return;
    m.userData.solid = m.material;
    const copy = (m.material as THREE.Material).clone();
    copy.transparent = true;
    copy.depthWrite = false;
    m.material = copy;
  });
}
function setOpacity(root: THREE.Object3D, opacity: number): void {
  root.traverse(o => {
    const m = o as THREE.Mesh;
    if (m.isMesh && m.userData.solid) (m.material as THREE.Material).opacity = opacity;
  });
}
/**
 * Puts a faded body's own materials back. The copies are not disposed: that would drop the see-through shaders
 * compiled ahead of time, and the next body to fade would stall the game while they were built again.
 */
function solid(root: THREE.Object3D): void {
  root.traverse(o => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || !m.userData.solid) return;
    m.material = m.userData.solid as THREE.Material;
    m.userData.solid = undefined;
  });
}
/** Darker copies of the bodies' materials, for a place lit so brightly that they would look washed out (Scenery.bodies). */
const darker = new WeakMap<THREE.Material, THREE.Material>();
/** Gives a body this quality's materials, darkened by `tone` (1: as made). Safe to call again. */
function wear(root: THREE.Object3D, tone: number, low: boolean): void {
  applyMaterials(root, false);
  root.traverse(o => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || Array.isArray(m.material)) return;
    if (m.userData.asMade) { m.material = m.userData.asMade as THREE.Material; m.userData.asMade = undefined; }
    const made = m.material as THREE.MeshStandardMaterial;
    if (tone === 1 || !made.isMeshStandardMaterial) return;
    let dark = darker.get(made) as THREE.MeshStandardMaterial | undefined;
    if (!dark) { dark = made.clone(); darker.set(made, dark); }
    dark.color.copy(made.color).multiplyScalar(tone);
    m.userData.asMade = made;
    m.material = dark;
  });
  applyMaterials(root, low);
}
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
  /** Walking, jumping at the fence, falling dead, lying still, sinking away (or fading, on hard ground). Survivors flee once safe. */
  mode: 'walk' | 'lunge' | 'fall' | 'rest' | 'sink' | 'fade' | 'flee';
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
  /** A soldier's plate vest, riding on the spine; its helmet is its hood. Hidden once the armour is off. */
  vest: THREE.Object3D | null;
  hood: THREE.Mesh | null;
  /** The hood's turn and place relative to the head bone, measured once from the model's own pose. */
  hoodFix: THREE.Quaternion;
  hoodAt: THREE.Vector3;
  /** Falls without blood: Mom, and the infected who go still when a boss is beaten. */
  gentle: boolean;
  /** Just hit by a word of its phrase, 1 falling to 0: its chest jerks back. */
  flinch: number;
  /** A crawler: low along the ground. crawlT is how far through its arm-over-arm pull it is; top, where its head is. */
  crawling: boolean;
  crawlT: number;
  top: THREE.Vector3;
  /** Came from behind Rook, out of the tunnel (level 7). */
  behind: boolean;
}

/** Read by the word tags. */
export const bodies = new Map<number, Body>();

const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
const v = new THREE.Vector3(), hand = new THREE.Vector3(), headTurn = new THREE.Quaternion();
const up = new THREE.Vector3(), side = new THREE.Vector3(), head = new THREE.Vector3(), ear = new THREE.Vector3(), elbowOut = new THREE.Vector3();

export function headOf(b: Body, out: THREE.Vector3): THREE.Vector3 {
  // A crawler's word sits just over its head, low near the ground.
  if (b.crawling) return out.copy(b.top).setY(b.top.y + 0.32);
  return out.set(b.root.position.x, b.root.position.y + 1.93 * b.scale, b.root.position.z);
}
export function chestOf(b: Body, out: THREE.Vector3): THREE.Vector3 {
  if (b.crawling) return out.copy(b.top).setY(Math.max(0.25, b.top.y - 0.12));
  return out.set(b.root.position.x, 1.3 * b.scale, b.root.position.z);
}

/** Soldiers whose armour fell at once: more than this and the oldest pieces are taken up again. */
const MAX_FALLEN = 3;
/** Seconds after it was knocked off that fallen armour fades away. */
const FALLEN_TIME = 4;
interface Piece { mesh: THREE.Mesh; t: number; vel: THREE.Vector3; spin: THREE.Vector3; rest: THREE.Quaternion; ground: number; on: boolean; landed: boolean; fading: boolean }
const fwd = new THREE.Vector3(), turnBy = new THREE.Quaternion(), euler = new THREE.Euler();

/**
 * Armour knocked off a soldier: its helmet thrown up and back, its vest dropping, both tumbling to the ground, lying a
 * while, then fading away. A few of each, made once and kept in the scene hidden, so the first to fall costs nothing.
 */
class Fallen {
  readonly group = new THREE.Group();
  private readonly pieces: Piece[] = [];
  private next = 0;
  constructor() {
    for (let i = 0; i < MAX_FALLEN * 2; i++) {
      const vest = i % 2 === 1, mesh = new THREE.Mesh(vest ? vestShape : helmetShape, armourMaterial);
      mesh.castShadow = true; mesh.visible = false; mesh.frustumCulled = false;
      this.group.add(mesh);
      // How high each lies once down: the helmet on its side, the vest flat on its back.
      this.pieces.push({ mesh, t: 0, vel: new THREE.Vector3(), spin: new THREE.Vector3(), rest: new THREE.Quaternion(), ground: vest ? 0.15 : 0.12, on: false, landed: false, fading: false });
    }
  }
  /** Takes the helmet and the vest where they are on the body, and lets them fall. yaw: which way the soldier faces. */
  drop(helmet: THREE.Object3D, vest: THREE.Object3D, yaw: number) {
    const k = this.next;
    this.next = (this.next + 1) % MAX_FALLEN;
    fwd.set(Math.sin(yaw), 0, Math.cos(yaw));
    for (const [i, from] of [[0, helmet], [1, vest]] as const) {
      const p = this.pieces[k * 2 + i]!, m = p.mesh;
      this.away(p);   // the oldest, if it is still lying there
      from.updateWorldMatrix(true, false);
      from.matrixWorld.decompose(m.position, m.quaternion, m.scale);
      p.t = 0; p.on = true; p.landed = false; m.visible = true;
      const across = rand(-0.5, 0.5);
      if (i === 0) {
        // The helmet is knocked off, up and out to one side, high enough to see it go and to land where it can be seen.
        const out = across < 0 ? -1.3 : 1.3;
        p.vel.copy(fwd).multiplyScalar(-0.5).add(v.set(fwd.z * out, 2.7, -fwd.x * out));
        p.spin.set(rand(5, 8), rand(-2, 2), rand(-3, 3));
        p.rest.setFromEuler(euler.set(rand(-0.4, 0.4), yaw + rand(-1, 1), Math.random() < 0.5 ? 1.45 : -1.45, 'YXZ'));
      } else {
        // The vest's straps give: it drops forward off the chest.
        p.vel.copy(fwd).multiplyScalar(0.7).add(v.set(fwd.z * across, 0.9, -fwd.x * across));
        p.spin.set(rand(-3, -2), rand(-1, 1), 0);
        p.rest.setFromEuler(euler.set(-Math.PI / 2, yaw + rand(-0.5, 0.5), 0, 'YXZ'));
      }
    }
  }
  update(dt: number) {
    for (const p of this.pieces) {
      if (!p.on) continue;
      const m = p.mesh;
      p.t += dt;
      if (!p.landed) {
        p.vel.y -= 9.8 * dt;
        m.position.addScaledVector(p.vel, dt);
        turnBy.setFromEuler(euler.set(p.spin.x * dt, p.spin.y * dt, p.spin.z * dt));
        m.quaternion.multiply(turnBy);
        if (m.position.y <= p.ground && p.vel.y < 0) {
          p.landed = true; m.position.y = p.ground;
          // A vest's straps give way: on the ground it lies flat, front plate on back plate.
          if (m.geometry === vestShape) { m.scale.z *= 0.35; m.position.y = 0.06; }
        }
        continue;
      }
      // Down: it settles the way it lies, then after a while fades away.
      m.quaternion.slerp(p.rest, Math.min(1, dt * 12));
      if (p.t < FALLEN_TIME) continue;
      if (!p.fading) { p.fading = true; seeThrough(m); }
      const left = 1 - (p.t - FALLEN_TIME) / FADE_TIME;
      if (left <= 0) this.away(p); else setOpacity(m, left);
    }
  }
  /** Takes a piece off the ground, whole again for the next soldier. */
  private away(p: Piece) {
    if (p.fading) { solid(p.mesh); p.fading = false; }
    p.on = false; p.mesh.visible = false;
  }
  clear() { for (const p of this.pieces) this.away(p); }
}

/** fades: the dead fade away instead of sinking into the mud. tone: how dark the infected are, 1 as made (see wear). cloth: the same for gowns and uniforms, on top. */
export function Zombies({ engine, indoors, fades, tone, cloth }: { engine: GameEngine; indoors: boolean; fades: boolean; tone: number; cloth: number }) {
  /** The living, Mom and Theo keep their own colours. */
  const toneOf = (type: number) => type === LIVING || type === MOM || type === THEO ? 1 : SPITTERS.includes(type) || SOLDIERS.includes(type) ? tone * cloth : tone;
  const models = useGLTF(FILES, false, true), walks = useGLTF('/models/walks.glb', false, true);
  const lanternModel = useGLTF('/models/lantern.glb', false, true);
  const group = useRef<THREE.Group>(null);
  const warmed = useRef(false), tick = useRef(0);
  const pool = useRef<Body[]>([]), dead = useRef<Body[]>([]);
  const fallen = useRef<Fallen>(null!);
  fallen.current ??= new Fallen();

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
      // The lantern's parts joined by material, so it is a few draws, not one per part.
      const model = joinByMaterial(lanternModel.scene).clone();
      model.scale.setScalar(0.55);
      const light = new THREE.Mesh(flameShape, flame);
      light.position.y = 0.12; light.name = 'flame';
      haloMaterial ??= new THREE.SpriteMaterial({ map: softDot(), color: '#ffb066', transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
      const halo = new THREE.Sprite(haloMaterial);
      halo.position.y = 0.12; halo.scale.setScalar(0.85); halo.name = 'halo';
      lantern.add(model, light, halo);
      prepare(lantern);
    }
    let hoodAt = new THREE.Vector3(0, 0.1, -0.025);
    if (type === THEO) {
      // The costume: a brown felt trunk all over, and a crown of leaves round the face.
      inner.traverse(o => {
        const m = o as THREE.Mesh;
        if (!m.isMesh || Array.isArray(m.material) || (m.material as THREE.Material).name !== 'body') return;
        // A bark-brown costume over everything but the face: his own clothes do not show.
        const felt = (m.material as THREE.MeshStandardMaterial).clone();
        felt.map = null; felt.color.set('#243a1c'); felt.roughness = 1; felt.metalness = 0;
        m.material = felt;
      });
      hood = new THREE.Mesh(leavesShape, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, flatShading: true }));
      hoodAt = new THREE.Vector3(0, 0, 0);
    } else if (type === MOM) {
      hood = new THREE.Mesh(scarfShape, new THREE.MeshStandardMaterial({ color: '#c0281f', roughness: 0.95 }));
      hoodAt = new THREE.Vector3(0, 0, 0);
    } else if (SPITTERS.includes(type)) {
      // A patient in a worn gown: cotton print over the body (the model's own folds and shape kept), a sick face.
      inner.traverse(o => {
        const m = o as THREE.Mesh;
        if (!m.isMesh || Array.isArray(m.material)) return;
        const name = (m.material as THREE.Material).name;
        if (name === 'body') {
          const cloth = (m.material as THREE.MeshStandardMaterial).clone();
          cloth.map = gownPrint(); cloth.color.set('#ffffff'); cloth.roughness = 1; cloth.metalness = 0;
          m.material = cloth;
        } else if (name === 'head') {
          const face = (m.material as THREE.MeshStandardMaterial).clone();
          face.color.set('#b4c294');
          m.material = face;
        }
      });
      hood = new THREE.Mesh(droolShape, droolMaterial);
      hoodAt = new THREE.Vector3(0, 0, 0);
    } else if (CRAWLERS.includes(type)) {
      // Grey-white skin and filthy pale clothes, a faint glow of their own so the shape reads low in the dark.
      inner.traverse(o => {
        const m = o as THREE.Mesh;
        if (!m.isMesh || Array.isArray(m.material)) return;
        const name = (m.material as THREE.Material).name;
        if (name !== 'body' && name !== 'head') return;
        const pale = (m.material as THREE.MeshStandardMaterial).clone();
        pale.color.multiply(new THREE.Color(name === 'head' ? '#e6ead8' : '#c9c4b4')).lerp(new THREE.Color('#bfc4b0'), name === 'head' ? 0.45 : 0.3);
        pale.emissive.set('#5a6152'); pale.emissiveIntensity = 0.22;
        m.material = pale;
      });
    }
    if (SOLDIERS.includes(type)) {
      // Olive fatigues over the body, hands gloved in the same (its folds kept); the helmet is its hood.
      inner.traverse(o => {
        const m = o as THREE.Mesh;
        if (!m.isMesh || Array.isArray(m.material)) return;
        const name = (m.material as THREE.Material).name;
        if (name === 'body') {
          const cloth = (m.material as THREE.MeshStandardMaterial).clone();
          cloth.map = fatigues(); cloth.color.set('#d6d6d0'); cloth.roughness = 0.95; cloth.metalness = 0;
          m.material = cloth;
        }
      });
      hood = new THREE.Mesh(helmetShape, armourMaterial);
      hoodAt = new THREE.Vector3(0, 0, 0);
    }
    if (hood) hood.castShadow = true;
    mergeShadows(inner);
    applyMaterials(inner, useGame.getState().quality === 'low');
    const root = new THREE.Group();
    root.rotation.order = 'YXZ';
    root.add(inner);
    if (STYLE.walker.bodies.includes(type)) everyBody.add(root);
    const mixer = new THREE.AnimationMixer(inner);
    const actions: Body['actions'] = {};
    for (const [name, c] of Object.entries(clips)) actions[name] = mixer.clipAction(c);
    const bones = findBones(inner);
    const base = POSED.map(n => [bones[n]!, bones[n]!.quaternion.clone()] as [THREE.Object3D, THREE.Quaternion]);
    // The model stands upright facing +z: how the head bone sits then is how the hood sits on it.
    root.updateMatrixWorld(true);
    const hoodFix = bones.Head!.getWorldQuaternion(new THREE.Quaternion()).invert();
    if (type === THEO) {
      // The costume's trunk: a stiff tube of bark felt from his hips to his shoulders, with leaves
      // round the top. It rides on the spine, so it bends with him.
      const trunk = new THREE.Group();
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.25, 0.62, 16, 1, true),
        new THREE.MeshStandardMaterial({ map: bark(), color: '#d9b48a', roughness: 1, side: THREE.DoubleSide }));
      tube.castShadow = true;
      const leaves = new THREE.Mesh(shoulderLeaves, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, flatShading: true }));
      trunk.add(tube, leaves);
      bones.Spine1!.getWorldPosition(trunk.position);
      trunk.position.y -= 0.02;
      bones.Spine1!.attach(trunk);
    }
    let vest: THREE.Object3D | null = null;
    if (SOLDIERS.includes(type)) {
      // The vest rides on the chest, so it bends and turns with the body.
      vest = new THREE.Mesh(vestShape, armourMaterial);
      vest.castShadow = true;
      bones.Spine2!.getWorldPosition(vest.position);
      vest.position.y += VEST_LIFT; vest.position.z += VEST_FORWARD;
      bones.Spine2!.attach(vest);
    }
    hoodAt.applyQuaternion(hoodFix);
    const skeletons = new Set<THREE.Skeleton>();
    inner.traverse(o => { const m = o as THREE.SkinnedMesh; if (m.isSkinnedMesh) skeletons.add(m.skeleton); });
    return { zombie: null, root, bones, base, skeletons: [...skeletons], frozen: false, mixer, actions, type, scale: 1, phase: 0, walkSpeed: 1, mode: 'walk', t: 0, forwardFall: false, side: 1, wound: null, pooled: false, owed: 0, lantern, hood, hoodFix, hoodAt, gentle: false, flinch: 0, crawling: false, crawlT: 0, top: new THREE.Vector3(), behind: false, vest };
  }
  function take(z: Zombie): Body {
    const style = STYLE[z.kind.name as keyof typeof STYLE];
    const type = style.bodies[z.id % style.bodies.length]!;
    const at = pool.current.findIndex(b => b.type === type);
    const b = at >= 0 ? pool.current.splice(at, 1)[0]! : make(type);
    const low = useGame.getState().quality === 'low';
    wear(b.root, toneOf(type), low);
    if (b.hood) wear(b.hood, toneOf(type), low);
    const walk = style.walks[z.id % style.walks.length]!;
    b.zombie = z; b.mode = 'walk'; b.t = 0; b.pooled = false; b.owed = 0; b.gentle = type === MOM;
    b.crawling = !!z.kind.crawls; b.crawlT = rand(0, 6); b.behind = !!z.behind;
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
    // A soldier comes on in its armour, unless it already fell (a scene can put one on with it off).
    if (b.vest) { const on = z.armour?.stage !== 'off'; b.vest.visible = on; b.hood!.visible = on; }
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
    solid(b.root);
    if (b.hood) solid(b.hood);
    b.lantern?.removeFromParent();
    b.hood?.removeFromParent();
    b.root.removeFromParent();
    b.wound?.removeFromParent(); b.wound = null;
    pool.current.push(b);
  }

  useEffect(() => {
    const stop = engine.on(e => {
      if (e.type === 'boss' && e.first) {
        // Rook has gone through into the hall: what lay in the hallway stays there.
        for (const b of dead.current) release(b);
        dead.current = [];
        blood.clear();
      } else if (e.type === 'kill') {
        const b = bodies.get(e.bullet.zombie.id);
        if (!b) return;
        if (e.bullet.quiet) b.gentle = true;
        chestOf(b, v);
        if (!b.gentle) blood.burst(v, 1);
        if (useGame.getState().blood && !b.gentle) b.wound = blood.wound(b.bones.Spine2!);
        if (b.lantern) {
          // A survivor drops the lantern, and it goes out.
          light(b, false);
          b.lantern.position.set(b.root.position.x + b.side * 0.5, 0.02, b.root.position.z + 0.3);
          b.lantern.rotation.set(0, b.phase, Math.PI / 2.2);
        }
        kill(b);
      } else if (e.type === 'phraseHit') {
        // Hit, but it has more to say: it jerks back and comes on.
        const b = bodies.get(e.bullet.zombie.id);
        if (b) { b.flinch = 1; blood.burst(chestOf(b, v), 0.3); }
      } else if (e.type === 'armourOff') {
        // The armour breaks: off the body, and down onto the ground.
        const b = bodies.get(e.zombie.id);
        if (b?.vest && b.vest.visible) { fallen.current.drop(b.hood!, b.vest, b.root.rotation.y); b.vest.visible = false; b.hood!.visible = false; }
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
      fallen.current.clear();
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
    return () => { for (const b of pool.current) { b.root.removeFromParent(); b.lantern?.removeFromParent(); b.hood?.removeFromParent(); } pool.current.length = 0; everyBody.clear(); };
  }, [models, clips]);

  const { gl, camera, scene } = useThree();
  // Shaders are built for the lights in the room and the quality's shadows, so these wait until the place is in, with
  // its own lamps, and are done again when the quality changes.
  const placed = useGame(s => s.sceneryReady), quality = useGame(s => s.quality);
  // Get the GPU ready for every body as it will be drawn in play, so the first to come on does not stall: in the
  // materials of this quality (on "low" a body is given its cheap ones as it comes on, see take), and where the
  // dead fade away, seen through as well.
  const ready = (b: Body) => {
    const low = useGame.getState().quality === 'low';
    // Drawn for real only while the level loads (or in a scene or menu). In play, when automatic quality drops a step,
    // drawing every body again would swamp the GPU with work just when it is already struggling: only compile then.
    const draw = useGame.getState().phase !== 'playing';
    wear(b.root, toneOf(b.type), low); if (b.hood) wear(b.hood, toneOf(b.type), low);
    const look = new THREE.Group(), parent = b.root.parent, hoodParent = b.hood?.parent;
    look.add(b.root); if (b.hood) look.add(b.hood);
    look.position.set(0, 0, -6);
    warmUp(gl, look, camera, scene, draw);
    if (fades && !calm) {
      seeThrough(b.root); if (b.hood) seeThrough(b.hood);
      warmUp(gl, look, camera, scene, draw);
      solid(b.root); if (b.hood) solid(b.hood);
    }
    look.remove(b.root); if (b.hood) look.remove(b.hood);
    parent?.add(b.root); if (b.hood) hoodParent?.add(b.hood);
  };
  // An ending goes from place to place, and only shows infected standing or lying still: just their bodies are got ready
  // in each, so the story is not kept waiting for ones that never come. The rest follow once the game is back in its menus.
  const calm = useGame(s => {
    const scene = sceneById(s.scene?.id);
    if (scene) return !!scene.loads;
    return s.phase === 'credits';
  });
  useEffect(() => {
    if (!placed) return;
    for (const b of pool.current) if (!calm || STYLE.walker.bodies.includes(b.type)) ready(b);
  }, [calm, fades, tone, placed, quality, models, clips, gl, camera, scene]);   // eslint-disable-line react-hooks/exhaustive-deps

  // A level with spitters, crawlers or soldiers: their gowns, skin, faces and armour are new materials, so build them and get the GPU
  // ready for them before the first one comes on, or it would stall the game for a moment.
  // A story scene with soldiers in it (before the camp) gets them ready the same way.
  const sceneSoldiers = useGame(s => !!sceneById(s.scene?.id)?.shots.some(sh => sh.infected?.some(a => a.kind === 'soldier')));
  const spits = engine.plan.waves.some(w => w.spitters), crawls = engine.plan.waves.some(w => w.crawlers), armoured = engine.plan.waves.some(w => w.armoured) || sceneSoldiers;
  useEffect(() => {
    if ((!spits && !crawls && !armoured) || !placed) return;
    // The fallen armour's pieces are in the scene already, hidden: given this quality's materials with the rest.
    wear(fallen.current.group, tone * cloth, useGame.getState().quality === 'low');
    for (const type of [...(spits ? SPITTERS : []), ...(crawls ? CRAWLERS : []), ...(armoured ? SOLDIERS : [])]) {
      if (pool.current.some(b => b.type === type)) continue;
      const b = make(type);
      pool.current.push(b);
      ready(b);
    }
  }, [spits, crawls, armoured, fades, tone, placed, quality, models, clips, gl, camera, scene]);   // eslint-disable-line react-hooks/exhaustive-deps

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
      if (z.kind.still || z.kind.boss) continue;   // drawn by Barrels, Pages and Boss
      const b = bodies.get(z.id) ?? take(z);
      if (z.still) { if (!b.frozen) stopped(b, z); continue; }
      // Behind Rook: out of the tunnel Rook came down, toward Rook's back.
      const pz = z.behind ? BACK_START_Z + (BACK_END_Z - BACK_START_Z) * z.p : START_Z + (END_Z - START_Z) * z.p;
      let x = z.behind ? z.lane * BACK_WIDE : zombieX(z.lane, pz), turn = 0;
      if (b.lantern) {
        // Survivors make for the end of the fence, so they never cross the line of fire once safe.
        const k = Math.min(1, Math.max(0, (z.p - 0.6) / 0.4)) ** 2, side = z.lane < 0 ? -1 : 1;
        x += (side * BYPASS - x) * k;
        turn = side * Math.min(0.7, k * 2);
      }
      b.root.position.set(x, 0, pz);
      b.root.rotation.y = z.behind ? Math.atan2(-x, HUNTER_Z - pz) : Math.atan2(-x, 1 - pz) + turn;
      if (b.crawling) {
        const yaw = b.root.rotation.y, back = CRAWL_BACK * b.scale;
        b.root.position.x -= Math.sin(yaw) * back;
        b.root.position.z -= Math.cos(yaw) * back;
        b.root.position.y = CRAWL_LIFT;
        b.root.rotation.x = CRAWL_TILT;
        // Arm over arm while it rushes; still between rushes.
        if (z.crawl?.moving) b.crawlT += dt * 15;
        animate(b, 0);
        crawlPose(b, 1);
        b.root.updateMatrixWorld(true);
        b.bones.Head!.getWorldPosition(b.top);
        b.owed = 0;
        if (!z.doomed) carry(b);
        // While a crawler is typed at Rook aims low, at it. Something behind is not aimed at until Rook turns (see Director).
        if (z === target) { chestOf(b, stage.aim); stage.hasAim = true; }
        continue;
      }
      // Something behind is not aimed at while it is typed: Rook turns only on the cut to the view behind (Director).
      if (z === target && (!z.behind || useGame.getState().phase === 'scene')) { chestOf(b, stage.aim); stage.hasAim = true; }
      // A spitter standing to spit barely moves its feet: it sways where it stands.
      const standing = !!z.spit && z.spit.stage !== 'walk' && z.spit.stage !== 'on' && !z.doomed;
      const reeling = !!z.phrase && z.phrase.reel > 0;
      b.flinch = Math.max(0, b.flinch - dt * 3);
      // On "low", far zombies move their limbs every second frame. Nobody can see the difference.
      b.owed += z.doomed ? dt * 0.2 : standing || reeling ? dt * 0.12 : dt * b.walkSpeed;
      if (cheap && z.p < 0.45 && (tick.current + z.id) % 2) continue;
      animate(b, b.owed);
      b.owed = 0;
      if (b.lantern) hold(b); else if (b.type === THEO) cover(b); else pose(b, Math.min(1, Math.max(0, (z.p - 0.35) / 0.4)));
      if (standing) spitPose(b, z);
      if (b.flinch > 0) { const f = Math.sin(b.flinch * Math.PI * 0.9) * 0.5; b.bones.Spine2!.rotateZ(-f); b.bones.Head!.rotateZ(f * 0.7); }
      if (!z.doomed) carry(b);
      dress(b);
    }
    fallen.current.update(dt);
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
      if (b.mode === 'rest' && (b.t > (b.gentle ? GENTLE_TIME : indoors ? INDOOR_TIME : BODY_TIME) || tooMany)) {
        // A body sinks into the mud. On a floor or hard ground it stays where it fell and fades away.
        if (fades) { b.mode = 'fade'; b.t = 0; seeThrough(b.root); if (b.hood) seeThrough(b.hood); }
        else { b.mode = 'sink'; freeze(b, false); }
      }
      if (b.mode === 'fade') {
        const left = 1 - b.t / FADE_TIME;
        setOpacity(b.root, Math.max(0, left));
        if (b.hood) setOpacity(b.hood, Math.max(0, left));
        if (left <= 0) { dead.current.splice(i, 1); release(b); }
        continue;
      }
      if (b.mode === 'sink') b.root.position.y -= dt * 0.8;
      if (b.root.position.y < -0.6) { dead.current.splice(i, 1); release(b); }
    }
  }, -2);

  /** In a story scene, once the broadcast has stopped: standing where it stopped, its head down, or lying where it lay down. Posed once. */
  function stopped(b: Body, z: Zombie) {
    const { bones } = b, { pose, at } = z.still!;
    const pz = at ? at[1] : START_Z + (END_Z - START_Z) * z.p, px = at ? at[0] : zombieX(z.lane, pz), facing = at ? at[2] : Math.atan2(-px, 1 - pz);
    b.gentle = true;
    b.root.position.set(px, 0, pz);
    b.root.rotation.set(0, 0, 0);
    // Out of the walk, into the model's own upright stance, and posed from there.
    b.mixer.stopAllAction();
    if (pose === 'lies') {
      // Laid down, not shot down: flat on its back or its front, arms by its sides, a knee a little bent.
      const dir = z.id % 3 === 0 ? 1 : -1;
      b.root.rotation.x = dir * Math.PI / 2;
      b.root.position.y = (dir > 0 ? 0.13 : 0.11) * b.scale;
      for (const [l, k] of [['L', 1], ['R', -1]] as const) {
        v.set(k * 0.26, -0.03, -dir).normalize(); aimBone(bones[l + '_UpperArm']!, v);
        v.set(k * (b.side * k > 0 ? 0.3 : -0.05), -0.02, -dir).normalize(); aimBone(bones[l + '_Forearm']!, v);
        v.set(k * 0.1, b.side * k > 0 && dir < 0 ? 0.12 : 0, -dir).normalize(); aimBone(bones[l + '_Thigh']!, v);
        v.set(k * 0.12, b.side * k > 0 && dir < 0 ? -0.12 : 0, -dir).normalize(); aimBone(bones[l + '_Calf']!, v);
      }
      turnAround(bones.Head!, Z, b.side * 0.35);
    } else {
      for (const [l, k] of [['L', 1], ['R', -1]] as const) {
        v.set(k * 0.14, -1, 0.06).normalize(); aimBone(bones[l + '_UpperArm']!, v, 0.95);
        v.set(k * 0.02, -1, 0.16).normalize(); aimBone(bones[l + '_Forearm']!, v, 0.95);
        v.set(k * 0.1, -1, (b.side * k) * 0.06).normalize(); aimBone(bones[l + '_Thigh']!, v, 0.9);
        v.set(0, -1, -0.06).normalize(); aimBone(bones[l + '_Calf']!, v, 0.9);
      }
      turnAround(bones.Spine1!, X, 0.16);
      turnAround(bones.Head!, X, 0.5);
      turnAround(bones.Head!, Z, b.side * 0.1);
      // Its feet on the ground.
      b.root.updateMatrixWorld(true);
      b.root.position.y -= Math.min(bones.L_Foot!.getWorldPosition(hand).y, bones.R_Foot!.getWorldPosition(v).y) - 0.085 * b.scale;
    }
    b.root.rotation.y = facing;
    b.root.updateMatrixWorld(true);
    dress(b);
    freeze(b, true);
  }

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

  /**
   * A crawler, lying flat on its belly (CRAWL_TILT): chest pushed up on its arms, head up to look ahead, legs dragging
   * flat behind. Its hands reach out, plant on the floor and pull, one after the other, as crawlT turns; between rushes
   * they stay where they are. A knee hitches out to the side as the other arm pulls. up: 1 crawling, 0 flat on the ground.
   */
  function crawlPose(b: Body, up: number) {
    const { bones } = b, yaw = b.root.rotation.y, s = b.scale;
    const ahead = ear.set(0, 0, 1).applyAxisAngle(Y, yaw);
    side.copy(X).applyAxisAngle(Y, yaw);
    b.root.updateMatrixWorld(true);
    turnAround(bones.Spine1!, side, -0.42 * up); bones.Spine1!.updateMatrixWorld(true);
    turnAround(bones.Head!, side, -0.62 * up + 0.25 * (1 - up));
    for (const [l, k] of [['L', 1], ['R', -1]] as const) {
      // Where this hand is in its stroke: planted and pulling back for most of it, then lifted and swung forward.
      const u = ((b.crawlT / (Math.PI * 2) + (k > 0 ? 0 : 0.5)) % 1 + 1) % 1;
      let along: number, rise = 0;
      if (u < 0.62) along = 0.6 - 0.62 * (u / 0.62);
      else { const w = (u - 0.62) / 0.38; along = -0.02 + 0.62 * w; rise = Math.sin(w * Math.PI) * 0.15; }
      const upper = bones[l + '_UpperArm']!, fore = bones[l + '_Forearm']!, palm = bones[l + '_Hand']!;
      upper.getWorldPosition(hand);
      hand.addScaledVector(ahead, (0.1 + along * up) * s).addScaledVector(side, k * (0.14 + 0.12 * (1 - up)) * s);
      hand.y = (0.04 + rise * up) * s;
      // Elbows out and up, like someone dragging themselves along on their forearms.
      elbowOut.copy(side).multiplyScalar(k).addScaledVector(Y, 0.7).addScaledVector(ahead, -0.4);
      reachTo(upper, fore, palm, hand, elbowOut);
      // Legs flat behind on the floor; a knee draws up and out now and then, pushing.
      const push = Math.max(0, Math.sin(b.crawlT + (k > 0 ? Math.PI : 0))) * up;
      const thigh = bones[l + '_Thigh']!;
      thigh.getWorldPosition(hand);
      hand.addScaledVector(ahead, (-0.86 + 0.3 * push) * s).addScaledVector(side, k * (0.14 + 0.14 * push) * s);
      hand.y = 0.08 * s;
      head.copy(side).multiplyScalar(k * (0.35 + push)).addScaledVector(Y, -0.25).addScaledVector(ahead, 0.3);
      reachTo(thigh, bones[l + '_Calf']!, bones[l + '_Foot']!, hand, head);
    }
  }

  /**
   * A spitter at its stop: arms hanging, and when it spits, the head and chest pull back (the warning), then snap
   * forward as the spit leaves, and settle.
   */
  function spitPose(b: Body, z: Zombie) {
    const s = z.spit!, { bones } = b, yaw = b.root.rotation.y, c = CONFIG.spit;
    side.copy(X).applyAxisAngle(Y, yaw);
    for (const [l, k] of [['L', 1], ['R', -1]] as const) {
      v.set(k * 0.12, -1, 0.15).normalize().applyAxisAngle(Y, yaw);
      aimBone(bones[l + '_UpperArm']!, v, 0.8);
      v.set(k * 0.05, -1, 0.35).normalize().applyAxisAngle(Y, yaw);
      aimBone(bones[l + '_Forearm']!, v, 0.7);
    }
    let back = 0;
    if (s.stage === 'aim') back = Math.min(1, (1 - s.timer / c.aim) * 1.4);
    else if (s.stage === 'fly') {
      const k = 1 - s.timer / c.flight;
      back = k < 0.25 ? 1 - k / 0.25 * 1.8 : -0.8 * (1 - (k - 0.25) / 0.75);
    }
    turnAround(bones.Spine1!, side, -back * 0.28);
    turnAround(bones.Head!, side, -back * 0.55);
  }

  /** A survivor runs upright, holding the lantern up so Rook can see they are alive. */
  function hold(b: Body) {
    const yaw = b.root.rotation.y, wave = Math.sin(stage.time * 3 + b.phase) * 0.12;
    v.set(-0.35, 0.45 + wave, 0.8).normalize().applyAxisAngle(Y, yaw);
    aimBone(b.bones.R_UpperArm!, v, 0.85);
    v.set(-0.1, 0.25 + wave, 1).normalize().applyAxisAngle(Y, yaw);
    aimBone(b.bones.R_Forearm!, v, 0.8);
  }

  /** Theo, crouched small with his hands pressed over his ears, so he never hears the end of anything. */
  function cover(b: Body) {
    const { bones } = b, yaw = b.root.rotation.y, s = b.scale;
    side.copy(X).applyAxisAngle(Y, yaw);
    // Knees up in front, shins tucked under: a deep crouch.
    for (const [l, k] of [['L', 1], ['R', -1]] as const) {
      v.set(k * 0.32, 0.5, 1).normalize().applyAxisAngle(Y, yaw);
      aimBone(bones[l + '_Thigh']!, v, 1);
      v.set(k * 0.05, -1, -0.3).normalize().applyAxisAngle(Y, yaw);
      aimBone(bones[l + '_Calf']!, v, 1);
    }
    turnAround(bones.Spine1!, side, 0.4);
    turnAround(bones.Head!, side, 0.12);
    // Down onto his heels: the lower ankle rests just off the floor.
    b.root.updateMatrixWorld(true);
    const low = Math.min(bones.L_Foot!.getWorldPosition(hand).y, bones.R_Foot!.getWorldPosition(v).y);
    b.root.position.y -= low - 0.06 * s;
    // Palms flat on the ears, fingers up the side of the head, elbows out and down.
    bones.Head!.getWorldPosition(head);
    bones.Head!.getWorldQuaternion(headTurn);
    up.set(0, 1, 0).applyQuaternion(b.hoodFix).applyQuaternion(headTurn);
    for (const [l, k] of [['L', 1], ['R', -1]] as const) {
      ear.set(k * 0.1, 0.02, -0.01).applyQuaternion(b.hoodFix).applyQuaternion(headTurn);
      ear.multiplyScalar(s).add(head);
      elbowOut.copy(side).multiplyScalar(k).addScaledVector(Y, -0.6);
      reachTo(bones[l + '_UpperArm']!, bones[l + '_Forearm']!, bones[l + '_Hand']!, ear, elbowOut);
      aimHand(bones[l + '_Hand']!, up, elbowOut.copy(side).multiplyScalar(-k));
    }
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
    if (b.crawling) {
      // A crawler rears up off its hands at the barricade.
      const k = Math.sin(Math.min(1, b.t / 0.45) * Math.PI);
      b.root.rotation.x = CRAWL_TILT - k * 0.45;
      animate(b, 0);
      crawlPose(b, 1);
      if (b.t > 0.45) { b.mode = 'fall'; b.t = 0; }
      return;
    }
    animate(b, dt * 1.4);
    pose(b, 1);
    const k = Math.sin(Math.min(1, b.t / 0.45) * Math.PI);
    b.root.position.z = b.behind ? BACK_END_Z - k * 0.35 : END_Z + k * 0.35;
    b.root.rotation.x = k * 0.22;
    if (b.t > 0.45) {
      chestOf(b, v);
      if (!b.gentle) blood.burst(v, 0.6);
      b.mode = 'fall'; b.t = 0; b.forwardFall = false;
    }
  }

  /** Falls like a cut-down body: jerks from the hit, knees give, then drops with a small bounce. */
  function fall(b: Body, dt: number) {
    const k = Math.min(1, b.t / FALL_TIME);
    if (b.crawling) {
      // Already down: the arms give, the chest drops to the ground, and it lies still.
      const drop = k * k;
      b.root.rotation.x = CRAWL_TILT + drop * 0.12;
      b.root.position.y = CRAWL_LIFT * (1 - drop);
      animate(b, 0);
      crawlPose(b, 1 - drop);
      if (k >= 1 && !b.pooled) {
        b.pooled = true;
        if (!b.gentle) blood.pool(v.copy(b.top).setY(0));
      }
      return;
    }
    animate(b, dt * Math.max(0, 0.5 - k));
    const drop = k < 0.82 ? (k / 0.82) ** 2 : 1 - Math.sin(((k - 0.82) / 0.18) * Math.PI) * 0.04;
    const dir = b.forwardFall ? 1 : -1;
    b.root.rotation.x = dir * drop * 1.5;
    b.root.rotation.z = b.side * drop * 0.16;
    b.root.position.y = drop * 0.12;
    // Knocked back, away from Rook: toward the far end, or into the tunnel behind.
    if (b.t < FALL_TIME) b.root.position.z -= (b.behind ? -1 : 1) * dt * (b.forwardFall ? 0.1 : 1.1) * (1 - k);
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
      if (b.gentle) return;
      v.set(b.root.position.x, 0, b.root.position.z + (b.behind ? -dir : dir) * 1.25);
      blood.pool(v);
    }
  }

  return <group ref={group}><primitive object={fallen.current.group} /></group>;
}
