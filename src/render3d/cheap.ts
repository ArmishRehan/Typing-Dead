import * as THREE from 'three';
import { prepare } from './speed';

const copies = new WeakMap<THREE.MeshStandardMaterial, THREE.MeshLambertMaterial>();

function cheapCopy(m: THREE.MeshStandardMaterial): THREE.MeshLambertMaterial {
  let c = copies.get(m);
  if (!c) {
    c = new THREE.MeshLambertMaterial({
      map: m.map, color: m.color, side: m.side, transparent: m.transparent, opacity: m.opacity, alphaTest: m.alphaTest,
      depthWrite: m.depthWrite, polygonOffset: m.polygonOffset, polygonOffsetFactor: m.polygonOffsetFactor,
      // Tinted per vertex (the town's buildings), or lit from within (signs).
      vertexColors: m.vertexColors, emissive: m.emissive, emissiveMap: m.emissiveMap, emissiveIntensity: m.emissiveIntensity,
    });
    copies.set(m, c);
  }
  return c;
}

/** On "low", swaps realistic materials for ones that cost far less to draw. Swaps them back otherwise. */
export function applyMaterials(root: THREE.Object3D, low: boolean): void {
  prepare(root);   // first, so the glass it splits gets its cheap copies too, and swaps back right
  root.traverse(o => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || Array.isArray(mesh.material)) return;
    if (low && (mesh.material as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
      mesh.userData.full = mesh.material;
      mesh.material = cheapCopy(mesh.material as THREE.MeshStandardMaterial);
    } else if (!low && mesh.userData.full) {
      mesh.material = mesh.userData.full as THREE.Material;
      mesh.userData.full = undefined;
    }
  });
}
