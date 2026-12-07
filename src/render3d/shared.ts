import * as THREE from 'three';
import type { Quality } from '../game/store';

/** Where things are, in metres. The hunter looks down -Z. */
export const HUNTER_Z = 0.3;
export const FENCE_Z = -2.1;
export const START_Z = -15.5;
export const END_Z = -2.75;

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
};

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
export function warmUp(gl: THREE.WebGLRenderer, object: THREE.Object3D, camera: THREE.Camera, scene: THREE.Scene): void {
  const hidden: THREE.Object3D[] = [], before = gl.getRenderTarget();
  object.traverse(o => { if (!o.visible) { hidden.push(o); o.visible = true; } });
  // The game draws into the effects' render target, not straight to the screen, and shaders differ between the two.
  gl.setRenderTarget(warmTarget ??= new THREE.WebGLRenderTarget(1, 1));
  try { gl.compileAsync(object, camera, scene).catch(() => {}); } finally {
    gl.setRenderTarget(before);
    for (const o of hidden) o.visible = false;
  }
}
let warmTarget: THREE.WebGLRenderTarget | null = null;
