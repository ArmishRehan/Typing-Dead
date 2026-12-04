import * as THREE from 'three';

export type Bones = Record<string, THREE.Object3D>;

export function findBones(root: THREE.Object3D): Bones {
  const bones: Bones = {};
  root.traverse(o => { if (o.name.startsWith('Bip01')) bones[o.name.replace(/^Bip01_?/, '') || 'root'] = o; });
  return bones;
}

const q = new THREE.Quaternion(), parentQ = new THREE.Quaternion(), turn = new THREE.Quaternion();
const axis = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
const matrix = new THREE.Matrix4();

/** World rotation from rotations alone: much cheaper than rebuilding every matrix on the way up. */
function worldRotation(o: THREE.Object3D, out: THREE.Quaternion): THREE.Quaternion {
  out.copy(o.quaternion);
  for (let p = o.parent; p; p = p.parent) out.premultiply(p.quaternion);
  return out;
}

/** Sets a bone's rotation in world space. weight 0 keeps it as it is, 1 moves it fully. */
export function setWorld(bone: THREE.Object3D, world: THREE.Quaternion, weight = 1): void {
  worldRotation(bone.parent!, parentQ);
  parentQ.normalize().invert().multiply(world).normalize();
  if (weight >= 1) bone.quaternion.copy(parentQ); else bone.quaternion.slerp(parentQ, weight);
}

/** Turns a bone by a rotation given in world space. */
export function turnWorld(bone: THREE.Object3D, rotation: THREE.Quaternion): void {
  worldRotation(bone, q);
  setWorld(bone, q.premultiply(rotation));
}
export function turnAround(bone: THREE.Object3D, worldAxis: THREE.Vector3, angle: number): void {
  turnWorld(bone, turn.setFromAxisAngle(worldAxis, angle));
}

/** Points a bone (its X axis runs along the limb) in a world direction. */
export function aimBone(bone: THREE.Object3D, direction: THREE.Vector3, weight = 1): void {
  worldRotation(bone, q);
  axis.set(1, 0, 0).applyQuaternion(q);
  q.premultiply(turn.setFromUnitVectors(axis, direction));
  setWorld(bone, q, weight);
}

/** Points a hand: fingers along one direction, palm facing another. */
export function aimHand(hand: THREE.Object3D, fingers: THREE.Vector3, palm: THREE.Vector3): void {
  a.copy(fingers).normalize();
  c.crossVectors(a, palm).normalize();
  b.crossVectors(c, a);
  setWorld(hand, q.setFromRotationMatrix(matrix.makeBasis(a, b, c)));
}

const shoulder = new THREE.Vector3(), elbow = new THREE.Vector3(), wrist = new THREE.Vector3();
const reach = new THREE.Vector3(), bend = new THREE.Vector3();

/** Places a hand at a point by bending the shoulder and elbow. */
export function reachTo(upper: THREE.Object3D, fore: THREE.Object3D, hand: THREE.Object3D, target: THREE.Vector3, elbowSide: THREE.Vector3): void {
  upper.getWorldPosition(shoulder); fore.getWorldPosition(elbow); hand.getWorldPosition(wrist);
  const l1 = shoulder.distanceTo(elbow), l2 = elbow.distanceTo(wrist);
  reach.copy(target).sub(shoulder);
  const d = Math.min(reach.length(), (l1 + l2) * 0.995);
  reach.normalize();
  const along = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
  const side = Math.sqrt(Math.max(0, l1 * l1 - along * along));
  bend.copy(elbowSide).addScaledVector(reach, -elbowSide.dot(reach)).normalize();
  const end = wrist.copy(shoulder).addScaledVector(reach, d);
  elbow.copy(shoulder).addScaledVector(reach, along).addScaledVector(bend, side);
  aimBone(upper, bend.copy(elbow).sub(shoulder).normalize());
  fore.getWorldPosition(elbow);
  aimBone(fore, bend.copy(end).sub(elbow).normalize());
}
