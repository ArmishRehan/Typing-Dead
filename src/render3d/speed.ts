import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/*
 * Ways around two places where three.js redoes work every frame without anything changing on screen.
 *
 * 1. Shadows. three.js draws every shadow caster with one shared depth material. When the next caster is of another
 *    kind (a plain mesh, an instanced one, a skinned body) that material needs another shader, and three.js works out
 *    which one again, from scratch, on every switch: dozens of times a frame with a field of infected. Each kind gets
 *    its own depth material here, so each keeps its shader. Shadows come out exactly the same.
 * 2. See-through glass seen from both sides (lantern and lamp glass, the rifle's sights, the muzzle flash, the
 *    flashlight beam). three.js draws its back faces, then its front faces, by changing the material's side and marking
 *    it changed, twice a frame, so its shader is worked out again twice a frame. Here the glass draws its back faces and
 *    a copy just behind it in the drawing order draws the front faces: the same two passes, in the same order.
 */

/** One depth material per kind of shadow caster. Plain meshes keep three.js's own. */
const skinDepth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
const instanceDepth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
skinDepth.name = 'shadow depth, skinned';
instanceDepth.name = 'shadow depth, instanced';

/** True when three.js would give this material a depth material of its own anyway (cut-outs and the like). */
function ownDepth(m: THREE.Material): boolean {
  const s = m as THREE.MeshStandardMaterial;
  return m.alphaTest > 0 || m.alphaToCoverage || (!!s.displacementMap && s.displacementScale !== 0) || (m.clippingPlanes?.length ?? 0) > 0;
}

const sides = new WeakMap<THREE.Material, [back: THREE.Material, front: THREE.Material]>();
/** The two-sided material each half came from. */
const unsplit = new WeakMap<THREE.Material, THREE.Material>();
function split(m: THREE.Material): [THREE.Material, THREE.Material] {
  let pair = sides.get(m);
  if (!pair) {
    const back = m.clone(), front = m.clone();
    back.side = THREE.BackSide; front.side = THREE.FrontSide;
    back.name = front.name = m.name;
    pair = [back, front];
    sides.set(m, pair);
    unsplit.set(back, m); unsplit.set(front, m);
  }
  return pair;
}

/**
 * Gets everything under `root` ready to draw without the extra work above. Safe to call again: what is done stays done.
 * Call it when something is built or added: a scenery, a body, a prop.
 */
export function prepare(root: THREE.Object3D): void {
  const glass: THREE.Mesh[] = [];
  root.traverse(o => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || Array.isArray(mesh.material)) return;
    const m = mesh.material;
    if (mesh.castShadow && mesh.customDepthMaterial === undefined && !ownDepth(m)) {
      if ((mesh as THREE.SkinnedMesh).isSkinnedMesh) mesh.customDepthMaterial = skinDepth;
      else if ((mesh as THREE.InstancedMesh).isInstancedMesh) mesh.customDepthMaterial = instanceDepth;
    }
    if (m.transparent && m.side === THREE.DoubleSide && !m.forceSinglePass && !mesh.userData.twoSided && !(mesh as THREE.SkinnedMesh).isSkinnedMesh) glass.push(mesh);
  });
  for (const mesh of glass) {
    const [back, front] = split(mesh.material as THREE.Material);
    mesh.material = back;
    // A child at the same spot: drawn right after, as it is made later (three.js draws equally far glass by age).
    let copy: THREE.Mesh;
    if ((mesh as THREE.InstancedMesh).isInstancedMesh) {
      const inst = mesh as THREE.InstancedMesh, twin = new THREE.InstancedMesh(inst.geometry, front, inst.count);
      twin.instanceMatrix = inst.instanceMatrix;
      if (inst.instanceColor) twin.instanceColor = inst.instanceColor;
      twin.boundingSphere = inst.boundingSphere;
      twin.onBeforeRender = () => { twin.count = inst.count; };
      copy = twin;
    } else copy = new THREE.Mesh(mesh.geometry, front);
    copy.renderOrder = mesh.renderOrder;
    copy.frustumCulled = mesh.frustumCulled;
    copy.receiveShadow = mesh.receiveShadow;
    copy.layers.mask = mesh.layers.mask;
    copy.name = mesh.name + ' (front)';
    mesh.userData.twoSided = copy.userData.twoSided = true;
    mesh.add(copy);
  }
}

/*
 * 3. A body's shadow. A body is drawn in parts (head, body, hair), each its own draw, and the shadow pass drew each again.
 *    A shadow needs no colours, so the parts that move together are merged into one shadow-only copy on its own layer,
 *    seen by the light's shadow camera but not by the player's: one draw in the shadow pass instead of three.
 */

/** The layer of shadow-only copies. The shadow camera of the light that casts shadows must see it (see World). */
export const SHADOW_ONLY = 1;

const shadowMaterials = new Map<THREE.Side, THREE.MeshBasicMaterial>();
const mergedShapes = new Map<string, THREE.BufferGeometry>();
/** Shapes kept for the whole visit, never freed with a place. */
const kept = new WeakSet<THREE.BufferGeometry>();

function shadowShape(parts: THREE.SkinnedMesh[]): THREE.BufferGeometry {
  const key = parts.map(p => p.geometry.uuid).join();
  let merged = mergedShapes.get(key);
  if (!merged) {
    const pieces = parts.map(p => {
      const g = new THREE.BufferGeometry();
      for (const name of ['position', 'skinIndex', 'skinWeight'] as const) {
        const a = p.geometry.getAttribute(name);
        // Unpacked to plain numbers, so parts stored differently can be joined.
        const out = new Float32Array(a.count * a.itemSize);
        for (let i = 0; i < a.count; i++) for (let k = 0; k < a.itemSize; k++) out[i * a.itemSize + k] = a.getComponent(i, k);
        g.setAttribute(name, new THREE.BufferAttribute(out, a.itemSize));
      }
      if (p.geometry.index) g.setIndex(p.geometry.index.clone());
      return g;
    });
    merged = mergeGeometries(pieces)!;
    for (const g of pieces) g.dispose();
    mergedShapes.set(key, merged);
    kept.add(merged);
  }
  return merged;
}

/** Merges the shadows of a body's parts that share a skeleton and a place. Safe to call again. */
export function mergeShadows(root: THREE.Object3D): void {
  const groups = new Map<string, THREE.SkinnedMesh[]>();
  root.traverse(o => {
    const m = o as THREE.SkinnedMesh;
    if (!m.isSkinnedMesh || !m.castShadow || m.userData.shadowMerged || Array.isArray(m.material) || ownDepth(m.material) || m.morphTargetInfluences) return;
    const mat = m.material as THREE.Material;
    // Parts that cast alike: same skeleton, parent, place and binding, and the same faces turned to the light.
    const key = [m.skeleton.uuid, m.parent?.uuid, m.matrix.elements.join(), m.bindMatrix.elements.join(), m.bindMode, mat.side, mat.shadowSide].join('|');
    (groups.get(key) ?? groups.set(key, []).get(key)!).push(m);
  });
  for (const parts of groups.values()) {
    if (parts.length < 2) continue;
    const first = parts[0]!, side = (first.material as THREE.Material).side;
    let material = shadowMaterials.get(side);
    if (!material) {
      material = new THREE.MeshBasicMaterial({ side, colorWrite: false });
      material.shadowSide = (first.material as THREE.Material).shadowSide;
      shadowMaterials.set(side, material);
    }
    const proxy = new THREE.SkinnedMesh(shadowShape(parts), material);
    proxy.name = 'shadow';
    proxy.position.copy(first.position); proxy.quaternion.copy(first.quaternion); proxy.scale.copy(first.scale);
    proxy.bindMode = first.bindMode;
    proxy.bind(first.skeleton, first.bindMatrix);
    proxy.castShadow = true;
    proxy.frustumCulled = first.frustumCulled;
    proxy.layers.set(SHADOW_ONLY);
    proxy.customDepthMaterial = skinDepth;
    proxy.userData.shadowMerged = true;
    for (const p of parts) { p.castShadow = false; p.userData.shadowMerged = true; }
    first.parent!.add(proxy);
  }
}

/*
 * 4. Leaving a place. Sceneries build their shapes and paint their signs in code, and three.js keeps those on the
 *    graphics card until told otherwise, so every level visited added to memory for good. When a place is taken down,
 *    its shapes and painted pictures are freed. Its materials and the loaded image textures are kept: they are shared,
 *    and freeing them would only mean building shaders and sending pictures again on the way back.
 */

/**
 * What a place built for itself, collected while it is still whole. Call the result to free it, once the place is out of
 * the scene. Anything still used elsewhere is simply sent to the graphics card again.
 */
export function releasePlace(root: THREE.Object3D): () => void {
  const geometries = new Set<THREE.BufferGeometry>(), pictures = new Set<THREE.Texture>();
  root.traverse(o => {
    const mesh = o as THREE.Mesh;
    if (mesh.geometry && !kept.has(mesh.geometry)) geometries.add(mesh.geometry);
    for (const m of mesh.material ? [mesh.material].flat() : []) {
      for (const v of Object.values(m)) if (v instanceof THREE.CanvasTexture) pictures.add(v);
    }
  });
  return () => {
    for (const g of geometries) g.dispose();
    for (const t of pictures) t.dispose();
  };
}

/*
 * 5. Small models in many parts (the lantern: frame, door, handle, two panes of glass). Parts that share a material are
 *    joined into one shape, placed as they were: one draw per material instead of one per part.
 */
const joined = new WeakMap<THREE.Object3D, THREE.Group>();

/** A copy of a model that never changes shape, with its parts joined by material. Made once per model; clone it to place it. */
export function joinByMaterial(model: THREE.Object3D): THREE.Group {
  let out = joined.get(model);
  if (out) return out;
  model.updateMatrixWorld(true);
  const toModel = new THREE.Matrix4().copy(model.matrixWorld).invert();
  const byMaterial = new Map<THREE.Material, THREE.BufferGeometry[]>();
  model.traverse(o => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || Array.isArray(mesh.material) || (mesh as THREE.SkinnedMesh).isSkinnedMesh) return;
    // Glass already split in two (see prepare) is joined as the glass it was, and split again once joined.
    if (mesh.userData.twoSided && mesh.parent?.userData.twoSided) return;   // the front half
    const material = unsplit.get(mesh.material) ?? mesh.material;
    const g = (mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone()).applyMatrix4(new THREE.Matrix4().multiplyMatrices(toModel, mesh.matrixWorld));
    (byMaterial.get(material) ?? byMaterial.set(material, []).get(material)!).push(g);
  });
  out = new THREE.Group();
  for (const [material, list] of byMaterial) {
    // Only what every part has (position, normal, texture coordinates...), so they can be joined.
    const names = Object.keys(list[0]!.attributes).filter(n => list.every(g => g.attributes[n]));
    for (const g of list) for (const n of Object.keys(g.attributes)) if (!names.includes(n)) g.deleteAttribute(n);
    const geometry = mergeGeometries(list)!;
    for (const g of list) g.dispose();
    kept.add(geometry);
    out.add(new THREE.Mesh(geometry, material));
  }
  joined.set(model, out);
  return out;
}

/**
 * The shadow of a rigid model in many parts (the rifle), cast by one shadow-only copy of its parts joined together, on
 * the layer only the shadow camera sees: one draw in the shadow pass instead of one per part. The parts must not move
 * against each other. Safe to call again.
 */
export function mergeRigidShadows(root: THREE.Object3D): void {
  root.updateMatrixWorld(true);
  const toRoot = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const bySide = new Map<THREE.Side, THREE.Mesh[]>();
  root.traverse(o => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || !m.castShadow || !m.visible || m.userData.shadowMerged || (m as THREE.SkinnedMesh).isSkinnedMesh || (m as THREE.InstancedMesh).isInstancedMesh) return;
    if (Array.isArray(m.material) || ownDepth(m.material) || (m.material as THREE.Material).shadowSide !== null) return;
    const side = (m.material as THREE.Material).side;
    (bySide.get(side) ?? bySide.set(side, []).get(side)!).push(m);
  });
  for (const [side, parts] of bySide) {
    if (parts.length < 2) continue;
    const shapes = parts.map(p => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', p.geometry.getAttribute('position').clone());
      if (p.geometry.index) g.setIndex(p.geometry.index.clone());
      return (g.index ? g.toNonIndexed() : g).applyMatrix4(new THREE.Matrix4().multiplyMatrices(toRoot, p.matrixWorld));
    });
    const geometry = mergeGeometries(shapes)!;
    kept.add(geometry);
    let material = shadowMaterials.get(side);
    if (!material) { material = new THREE.MeshBasicMaterial({ side, colorWrite: false }); shadowMaterials.set(side, material); }
    const proxy = new THREE.Mesh(geometry, material);
    proxy.name = 'shadow';
    proxy.castShadow = true;
    proxy.layers.set(SHADOW_ONLY);
    proxy.userData.shadowMerged = true;
    for (const p of parts) { p.castShadow = false; p.userData.shadowMerged = true; }
    root.add(proxy);
  }
}
