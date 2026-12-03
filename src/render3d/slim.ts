import * as THREE from 'three';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';

const FACE = /Eye|brow|Cheek|Mouth|Lip|lip|Caninus|Masseter|Nose|Tongue|MJaw/;
const FINGERS = /Finger/;
const done = new WeakMap<THREE.Object3D, THREE.Object3D>();

/**
 * Copies a model with only the bones that move. Skin on a removed bone follows the nearest bone kept,
 * which looks the same because faces (and zombies' fingers) hold one pose.
 */
export function slim(source: THREE.Object3D, keepFingers: boolean): THREE.Object3D {
  const ready = done.get(source);
  if (ready) return ready;
  const root = clone(source);
  const drop = (name: string) => FACE.test(name) || (!keepFingers && FINGERS.test(name));
  const removed = new Set<THREE.Object3D>();
  root.traverse(o => {
    const mesh = o as THREE.SkinnedMesh;
    if (!mesh.isSkinnedMesh) return;
    const { bones, boneInverses } = mesh.skeleton;
    const kept: THREE.Bone[] = [], inverses: THREE.Matrix4[] = [], newIndex = new Map<THREE.Object3D, number>();
    bones.forEach((b, i) => {
      if (drop(b.name)) { removed.add(b); return; }
      newIndex.set(b, kept.length);
      kept.push(b);
      inverses.push(boneInverses[i]!);
    });
    const map = bones.map(b => {
      let o2: THREE.Object3D | null = b;
      while (o2 && !newIndex.has(o2)) o2 = o2.parent;
      return o2 ? newIndex.get(o2)! : 0;
    });
    const geometry = mesh.geometry.clone();
    const old = geometry.attributes.skinIndex!;
    const index = new Uint8Array(old.count * 4);
    for (let i = 0; i < old.count; i++) for (let k = 0; k < 4; k++) index[i * 4 + k] = map[old.getComponent(i, k)] ?? 0;
    geometry.setAttribute('skinIndex', new THREE.Uint8BufferAttribute(index, 4));
    mesh.geometry = geometry;
    mesh.bind(new THREE.Skeleton(kept, inverses), mesh.bindMatrix);
  });
  for (const b of removed) b.removeFromParent();
  done.set(source, root);
  return root;
}

/** A copy whose parts (head, body, hair) share one skeleton, so it is worked out once instead of three times. */
export function copyBody(slimmed: THREE.Object3D): THREE.Object3D {
  const copy = clone(slimmed);
  const shared: THREE.Skeleton[] = [];
  copy.traverse(o => {
    const mesh = o as THREE.SkinnedMesh;
    if (!mesh.isSkinnedMesh) return;
    const same = shared.find(s => s.bones.length === mesh.skeleton.bones.length && s.bones.every((b, i) => b === mesh.skeleton.bones[i])
      && s.boneInverses.every((m, i) => m.equals(mesh.skeleton.boneInverses[i]!)));
    if (same) mesh.bind(same, mesh.bindMatrix); else shared.push(mesh.skeleton);
  });
  return copy;
}
