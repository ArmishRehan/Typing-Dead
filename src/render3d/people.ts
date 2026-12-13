import * as THREE from 'three';
import { aimBone, findBones, turnAround, type Bones } from './bones';
import { copyBody, slim } from './slim';

/*
 * People who hold one pose: the Choir on the stage, the audience who never got up, Mom where she fell.
 * Each is the real model, posed once by its bones and then baked into plain meshes: nothing is skinned each frame,
 * so a pose can never warp, and many of them cost about as much to draw as a few walking infected.
 */

/** The models, as in Zombies.tsx: 0, 1, 3 men, 2 the woman (Mom's), 4 the big man. */
export const PEOPLE_FILES = [1, 2, 3, 4, 5].map(n => `/models/zombie${n}.glb`);

export type Pose = (bones: Bones, side: (x: number, y: number, z: number) => THREE.Vector3) => void;

export interface Baked {
  /** One mesh per material of the model, in the space the person was placed in. */
  parts: { geometry: THREE.BufferGeometry; material: THREE.Material }[];
  /** Where the head is and how it is turned, for something worn there: scaled like the person. */
  head: THREE.Matrix4;
  /**
   * For something worn round the neck (Mom's scarf), shaped like a hat with the head bone as its origin: it goes with
   * the neck, not the head, so it stays round the neck however the head is turned.
   */
  neck: THREE.Matrix4;
}

const v = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);

/**
 * Poses a model and bakes it. The model faces +z before `yaw` turns it; `pose` gets its bones and a helper that turns a
 * direction given in the model's own space (forward +z, its left +x) into the world. `place` then moves the baked person.
 */
export function bake(source: THREE.Object3D, yaw: number, scale: number, pose: Pose, place = new THREE.Matrix4()): Baked {
  const inner = copyBody(slim(source, false));
  inner.scale.setScalar(0.01);
  const root = new THREE.Group();
  root.rotation.order = 'YXZ';
  root.add(inner);
  root.updateMatrixWorld(true);
  const bones = findBones(inner);
  // How the head sits when the model stands as made: whatever is worn there is shaped for that.
  const wornFix = bones.Head!.getWorldQuaternion(new THREE.Quaternion()).invert();
  // Standing as made, upright and facing +z: something worn round the neck sits at the head bone, unturned.
  const neckStand = bones.Neck!.matrixWorld.clone().invert().multiply(new THREE.Matrix4().makeTranslation(bones.Head!.getWorldPosition(new THREE.Vector3())));
  root.rotation.y = yaw;
  root.scale.setScalar(scale);
  root.updateMatrixWorld(true);
  pose(bones, (x, y, z) => new THREE.Vector3(x, y, z).normalize().applyAxisAngle(up, yaw));
  root.updateMatrixWorld(true);

  const parts: Baked['parts'] = [];
  inner.traverse(o => {
    const mesh = o as THREE.SkinnedMesh;
    if (!mesh.isSkinnedMesh || Array.isArray(mesh.material)) return;
    mesh.skeleton.update();
    const from = mesh.geometry, count = from.attributes.position!.count, out = new Float32Array(count * 3);
    const to = new THREE.Matrix4().multiplyMatrices(place, mesh.matrixWorld);
    for (let i = 0; i < count; i++) {
      mesh.getVertexPosition(i, v);
      v.applyMatrix4(to).toArray(out, i * 3);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(out, 3));
    if (from.attributes.uv) geometry.setAttribute('uv', from.attributes.uv);
    if (from.index) geometry.setIndex(from.index);
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    parts.push({ geometry, material: mesh.material });
  });

  const headQ = bones.Head!.getWorldQuaternion(new THREE.Quaternion()).multiply(wornFix);
  const head = new THREE.Matrix4().compose(bones.Head!.getWorldPosition(new THREE.Vector3()), headQ, new THREE.Vector3(scale, scale, scale)).premultiply(place);
  const neck = bones.Neck!.matrixWorld.clone().multiply(neckStand).premultiply(place);
  return { parts, head, neck };
}

/** Standing, hands together in front, chin up: singing. */
export const singing: Pose = (b, side) => {
  for (const [s, k] of [['L', 1], ['R', -1]] as const) {
    aimBone(b[s + '_UpperArm']!, side(k * 0.18, -0.95, 0.25));
    aimBone(b[s + '_Forearm']!, side(-k * 0.55, 0.25, 0.8));
  }
  turnAround(b.Head!, side(1, 0, 0), -0.16);
};

/** Standing, both arms up: leading the singing. */
export const conducting: Pose = (b, side) => {
  for (const [s, k] of [['L', 1], ['R', -1]] as const) {
    aimBone(b[s + '_UpperArm']!, side(k * 0.75, 0.45, 0.5));
    aimBone(b[s + '_Forearm']!, side(k * 0.15, 0.9, 0.6));
  }
  turnAround(b.Head!, side(1, 0, 0), -0.16);
};

/** Sitting on a chair, slumped forward, head down, hands in the lap. */
export const seated: Pose = (b, side) => {
  for (const [s, k] of [['L', 1], ['R', -1]] as const) {
    aimBone(b[s + '_Thigh']!, side(k * 0.08, -0.12, 1));
    aimBone(b[s + '_Calf']!, side(k * 0.03, -1, 0.12));
    aimBone(b[s + '_UpperArm']!, side(k * 0.12, -0.9, 0.35));
    aimBone(b[s + '_Forearm']!, side(-k * 0.3, -0.35, 1));
  }
  const across = side(1, 0, 0);
  turnAround(b.Spine1!, across, 0.22);
  turnAround(b.Head!, across, 0.45);
};

/** Sitting at a desk, slumped forward over it: forearms on the desk, head down on them (the radio operator, level 8). */
export const atDesk: Pose = (b, side) => {
  for (const [s, k] of [['L', 1], ['R', -1]] as const) {
    aimBone(b[s + '_Thigh']!, side(k * 0.1, -0.1, 1));
    aimBone(b[s + '_Calf']!, side(k * 0.04, -1, 0.1));
    aimBone(b[s + '_UpperArm']!, side(k * 0.3, -0.35, 0.9));
    aimBone(b[s + '_Forearm']!, side(-k * 0.75, -0.08, 0.65));
  }
  const across = side(1, 0, 0);
  turnAround(b.Spine1!, across, 0.55);
  turnAround(b.Head!, across, 0.5);
};

/** Lying on one side on the floor, knees a little bent, as if asleep. */
export const lying: Pose = (b, side) => {
  for (const [s, k] of [['L', 1], ['R', -1]] as const) {
    aimBone(b[s + '_Thigh']!, side(k * 0.05, -0.8, 0.6));
    aimBone(b[s + '_Calf']!, side(k * 0.05, -1, -0.15));
    aimBone(b[s + '_UpperArm']!, side(k * 0.2, -0.7, 0.6));
    aimBone(b[s + '_Forearm']!, side(-k * 0.4, -0.1, 1));
  }
  turnAround(b.Head!, side(1, 0, 0), 0.25);
};

/**
 * Lying on the back, arms at the sides, legs straight, head on a pillow: a patient on a bed. Posed standing, as made;
 * `bake`'s `place` lays the person down (see the hospital's gurneys).
 */
export const resting: Pose = (b, side) => {
  for (const [s, k] of [['L', 1], ['R', -1]] as const) {
    aimBone(b[s + '_Thigh']!, side(k * 0.06, -1, 0.02));
    aimBone(b[s + '_Calf']!, side(k * 0.04, -1, -0.02));
    aimBone(b[s + '_UpperArm']!, side(k * 0.16, -1, 0.06));
    aimBone(b[s + '_Forearm']!, side(-k * 0.05, -0.9, 0.35));
  }
  turnAround(b.Head!, side(1, 0, 0), 0.12);
};

/** Where a posed person's hips are, to sit them on a seat: bakes nothing, just measures. */
export function hipsOf(source: THREE.Object3D, yaw: number, scale: number, pose: Pose): THREE.Vector3 {
  const inner = copyBody(slim(source, false));
  inner.scale.setScalar(0.01);
  const root = new THREE.Group();
  root.add(inner);
  root.rotation.y = yaw;
  root.scale.setScalar(scale);
  root.updateMatrixWorld(true);
  const bones = findBones(inner);
  pose(bones, (x, y, z) => new THREE.Vector3(x, y, z).normalize().applyAxisAngle(up, yaw));
  root.updateMatrixWorld(true);
  return bones.Pelvis!.getWorldPosition(new THREE.Vector3());
}
