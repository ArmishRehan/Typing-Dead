import * as THREE from 'three';
import type { Quality } from '../game/store';

/** Where things are, in metres. The hunter looks down -Z. */
export const HUNTER_Z = 0.3;
export const FENCE_Z = -2.1;
export const START_Z = -15.5;
export const END_Z = -2.75;
/** Behind Rook (level 7): infected walk out of the tunnel at BACK_START_Z toward Rook, up to BACK_END_Z. Lane 1 is BACK_WIDE metres over. */
export const BACK_START_Z = 14, BACK_END_Z = HUNTER_Z + 1.5, BACK_WIDE = 2.2;
export const behindSpot = (lane: number, p: number, out: THREE.Vector3, y = 0) =>
  out.set(lane * BACK_WIDE, y, BACK_START_Z + (BACK_END_Z - BACK_START_Z) * p);

export interface Settings {
  dpr: number; pixels: number; shadow: number; trees: number; ferns: number; grass: number; rain: number;
  mist: number; effects: 0 | 1 | 2; bloodDrops: number; corpses: number;
}
export const SETTINGS: Record<Quality, Settings> = {
  low: { dpr: 1.15, pixels: 0.72e6, shadow: 0, trees: 34, ferns: 26, grass: 500, rain: 260, mist: 2, effects: 0, bloodDrops: 22, corpses: 3 },
  medium: { dpr: 1.5, pixels: 1.2e6, shadow: 1024, trees: 54, ferns: 60, grass: 1400, rain: 600, mist: 6, effects: 1, bloodDrops: 40, corpses: 5 },
  high: { dpr: 2, pixels: 2.4e6, shadow: 2048, trees: 80, ferns: 110, grass: 3000, rain: 1100, mist: 9, effects: 2, bloodDrops: 70, corpses: 8 },
};

/** Values the parts of the scene share every frame, without going through React. */
export const stage = {
  /** The picture goes through the effects (bloom, tone mapping...): drawn into their render target, not to the screen. */
  effects: true,
  /** Metres visible to each side, per metre away from the camera. */
  spread: 0.7,
  cameraZ: 3,
  muzzle: new THREE.Vector3(0, 1.4, -0.8),
  /** Chest position of the zombie being typed at, if any. */
  aim: new THREE.Vector3(0, 1.3, -10),
  hasAim: false,
  /** 1 right after a shot, then falls to 0. */
  recoil: 0,
  flash: 0,
  shake: 0,
  /** 1 right as a barrel explodes, then falls to 0. */
  boom: 0,
  boomAt: new THREE.Vector3(),
  time: 0,
  /** Counts the camera's cuts to and from the look behind Rook: Rook turns at once on a cut, unseen. */
  cut: 0,
  /** Where the infected behind Rook was, that Rook turned to shoot. */
  back: new THREE.Vector3(0, 1, 8),
};

/** Where the boss's words are pinned, by its zombie id: above its head, and where the word-bullets land. Read by the word tags. */
export const bossSpots = new Map<number, { head: THREE.Vector3; chest: THREE.Vector3 }>();

export function zombieX(lane: number, z: number): number {
  return lane * Math.min(9, stage.spread * (stage.cameraZ - z) * 0.84);
}
export const damp = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);
export const rand = (a: number, b: number) => a + Math.random() * (b - a);

/** Same numbers every time, so the forest never changes between visits. */
export function seeded(seed: number): () => number {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

/**
 * Gets the GPU ready to draw something that is hidden for now (a boss, a room shown later), so it does not stall the
 * game the first time it appears. Its hidden parts are shown just long enough to be found, then hidden again.
 */
export function warmUp(gl: THREE.WebGLRenderer, object: THREE.Object3D, camera: THREE.Camera, scene: THREE.Scene, draw = false): void {
  const hidden: THREE.Object3D[] = [], before = gl.getRenderTarget();
  object.traverse(o => { if (!o.visible) { hidden.push(o); o.visible = true; } });
  // With effects the game draws into their render target, without them (on "low") straight to the screen, and shaders
  // differ between the two: warm up the ones it will really use.
  gl.setRenderTarget(stage.effects ? (warmTarget ??= new THREE.WebGLRenderTarget(1, 1)) : null);
  try {
    gl.compileAsync(object, camera, scene).catch(() => {});
    // Compiling is not always enough: on Windows the browser (ANGLE, over Direct3D) builds a body's skinned shaders
    // again the first time one is really drawn, for a quarter of a second each. With `draw`, it is drawn once now, in
    // the scene with its lights and shadows (skinned meshes are drawn even out of view), so that happens here.
    if (draw) {
      const parent = object.parent;
      scene.add(object);
      gl.render(scene, camera);
      if (parent) parent.add(object); else scene.remove(object);
    }
  } finally {
    gl.setRenderTarget(before);
    for (const o of hidden) o.visible = false;
  }
}
let warmTarget: THREE.WebGLRenderTarget | null = null;

type Holding = THREE.WebGLRenderer & { held?: THREE.WebGLRenderer['render'] };
/** Draws something that is not the picture on screen (the sky, painted once) even while drawing is held. */
export function evenHeld(gl: THREE.WebGLRenderer, draw: () => void): void {
  const now = gl.render;
  gl.render = (gl as Holding).held ?? now;
  try { draw(); } finally { gl.render = now; }
}
/**
 * Draws nothing until the function it returns is called, or `most` milliseconds have gone. For the change from one place to
 * another while the screen is covered: the half-built place in between has its own lights, so drawing it would build
 * every shader for a picture nobody sees.
 */
export function holdDrawing(gl: THREE.WebGLRenderer, most: number): () => void {
  const held = gl as Holding;
  if (held.held) return () => {};
  const render = held.held = gl.render;
  gl.render = () => {};
  const go = () => { if (!held.held) return; clearTimeout(late); delete held.held; gl.render = render; };
  const late = setTimeout(go, most);
  return go;
}

/** Every infected's body made so far, on the field or put away: their shaders are got ready for a place before they are in it. */
export const everyBody = new Set<THREE.Object3D>();

/** Builds every shader of what is in the scene side by side, in the background, in the form the game will draw them. lit: the place whose lights they are for, if not its own. */
export function buildAll(gl: THREE.WebGLRenderer, scene: THREE.Object3D, camera: THREE.Camera, lit?: THREE.Scene): Promise<unknown> {
  const before = gl.getRenderTarget();
  gl.setRenderTarget(stage.effects ? (warmTarget ??= new THREE.WebGLRenderTarget(1, 1)) : null);
  try { return gl.compileAsync(scene, camera, lit).catch(() => {}); } finally { gl.setRenderTarget(before); }
}

/**
 * Draws all of a place once, hidden and out-of-view parts too, while it loads: on Windows the browser finishes building
 * a shader only the first time it is really drawn, which otherwise stalls the first moments a place is shown (the start
 * of a story scene set somewhere new, a room shown later). Drawn where the game will draw it: into the effects' picture,
 * or straight to the screen without them.
 */
export function drawAll(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera): void {
  const hidden: THREE.Object3D[] = [], culled: THREE.Object3D[] = [], before = gl.getRenderTarget();
  scene.traverse(o => {
    if (!o.visible) { hidden.push(o); o.visible = true; }
    if (o.frustumCulled) { culled.push(o); o.frustumCulled = false; }
  });
  gl.setRenderTarget(stage.effects ? (warmTarget ??= new THREE.WebGLRenderTarget(1, 1)) : null);
  try {
    gl.render(scene, camera);
  } finally {
    gl.setRenderTarget(before);
    for (const o of hidden) o.visible = false;
    for (const o of culled) o.frustumCulled = true;
  }
}
