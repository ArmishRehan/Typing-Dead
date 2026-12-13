import { useGLTF, useTexture } from '@react-three/drei';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { seeded } from './shared';

/** Parts shared by every scenery: textured surfaces, instanced props, ground, trees and plants. */

export const tmp = new THREE.Object3D();
/** True where nothing may be placed: roads, buildings, the zombies' path. */
export type KeepOut = (x: number, z: number) => boolean;

type Surface = { map: THREE.Texture; normalMap: THREE.Texture; roughnessMap: THREE.Texture };
/** Each surface at each size, made once for the whole visit and shared by every place that uses it. */
const surfaces = new Map<string, Surface>();

/**
 * A surface's pictures (colour, bumps, shine) repeating at the given size. The copies are kept for the whole visit, so
 * building a place again (another level, a story scene, a new shot) never sends a picture to the graphics card twice.
 */
export function useSurface(name: string, repeatX: number, repeatY: number): Surface {
  const maps = useTexture({
    map: `/textures/${name}_diffuse.webp`, normalMap: `/textures/${name}_nor_gl.webp`, roughnessMap: `/textures/${name}_rough.webp`,
  });
  const key = `${name}|${repeatX}|${repeatY}`;
  let surface = surfaces.get(key);
  if (!surface) {
    const out: Record<string, THREE.Texture> = {};
    for (const [k, t] of Object.entries(maps)) {
      // A copy marks the picture itself changed, which would send it to the graphics card again for every place
      // using it. It has not changed: copies with the same settings share one texture there, sent once.
      const version = t.source.version, copy = t.clone();
      copy.source.version = version;
      copy.wrapS = copy.wrapT = THREE.RepeatWrapping;
      copy.repeat.set(repeatX, repeatY);
      copy.anisotropy = 4;
      if (k === 'map') copy.colorSpace = THREE.SRGBColorSpace;
      out[k] = copy;
    }
    surface = out as Surface;
    surfaces.set(key, surface);
  }
  return surface;
}

export function Instances({ geometry, matrices, shadow = false, material, children }: {
  geometry: THREE.BufferGeometry; matrices: THREE.Matrix4[]; shadow?: boolean; material?: THREE.Material; children?: React.ReactNode;
}) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const m = ref.current!;
    matrices.forEach((x, i) => m.setMatrixAt(i, x));
    m.instanceMatrix.needsUpdate = true;
    m.computeBoundingSphere();
  }, [matrices]);
  return <instancedMesh key={matrices.length} ref={ref} args={[geometry, material, matrices.length]} castShadow={shadow} receiveShadow>{children}</instancedMesh>;
}

export interface Part { geometry: THREE.BufferGeometry; material: THREE.MeshStandardMaterial }

/** Every mesh of a model file, with placement baked in, standing on the ground at the origin. */
export function useModelParts(file: string, only?: number): Part[] {
  const { scene } = useGLTF(file, false, true);
  return useMemo(() => {
    scene.updateMatrixWorld(true);
    let meshes: THREE.Mesh[] = [];
    scene.traverse(o => { if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh); });
    if (only !== undefined) meshes = [meshes[only % meshes.length]!];
    const parts = meshes.map(mesh => {
      // Files are stored with packed numbers, so unpack before moving things.
      const g = new THREE.BufferGeometry();
      for (const [name, attr] of Object.entries(mesh.geometry.attributes)) {
        const out = new Float32Array(attr.count * attr.itemSize);
        for (let i = 0; i < attr.count; i++) for (let k = 0; k < attr.itemSize; k++) out[i * attr.itemSize + k] = attr.getComponent(i, k);
        g.setAttribute(name, new THREE.BufferAttribute(out, attr.itemSize));
      }
      g.setIndex(mesh.geometry.index);
      g.applyMatrix4(mesh.matrixWorld);
      return { geometry: g, material: mesh.material as THREE.MeshStandardMaterial };
    });
    const box = new THREE.Box3();
    for (const p of parts) { p.geometry.computeBoundingBox(); box.union(p.geometry.boundingBox!); }
    const c = box.getCenter(new THREE.Vector3());
    for (const p of parts) { p.geometry.translate(-c.x, -box.min.y, -c.z); p.geometry.computeBoundingSphere(); }
    return parts;
  }, [scene, only]);
}

/** One object out of a model file. */
export const useModelPart = (file: string, pick = 0) => useModelParts(file, pick)[0]!;

/** [x, z, turn, scale] for each copy. */
export type Spot = [number, number, number, number?];
export function matricesOf(spots: readonly Spot[], y = 0): THREE.Matrix4[] {
  return spots.map(([x, z, turn, scale = 1]) => {
    tmp.position.set(x, y, z); tmp.rotation.set(0, turn, 0); tmp.scale.setScalar(scale);
    tmp.updateMatrix();
    return tmp.matrix.clone();
  });
}

/** A model placed at several spots, drawn in one go per part. */
export function Props({ file, spots, shadow = true, tint }: { file: string; spots: readonly Spot[]; shadow?: boolean; tint?: string }) {
  const parts = useModelParts(file);
  const matrices = useMemo(() => matricesOf(spots), [spots]);
  useEffect(() => { if (tint) for (const p of parts) p.material.color.set(tint); }, [parts, tint]);
  return <>{parts.map((p, i) => <Instances key={i} geometry={p.geometry} material={p.material} matrices={matrices} shadow={shadow} />)}</>;
}

/* ----- buildings from boxes ----- */

const tint = new THREE.Color();
const euler = new THREE.Euler(), quat = new THREE.Quaternion(), pos = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), matrix = new THREE.Matrix4();

/** A box at a spot in a building's own space (x: out toward the street, z: along it), tinted by vertex colour. */
export function box(out: THREE.BufferGeometry[], at: THREE.Matrix4, color: string, w: number, h: number, d: number, x: number, y: number, z: number, rx = 0, rz = 0) {
  const g = new THREE.BoxGeometry(w, h, d);
  g.applyMatrix4(matrix.compose(pos.set(x, y, z), quat.setFromEuler(euler.set(rx, 0, rz)), one));
  g.applyMatrix4(at);
  tint.set(color);
  const c = new Float32Array(g.attributes.position!.count * 3);
  for (let i = 0; i < c.length; i += 3) { c[i] = tint.r; c[i + 1] = tint.g; c[i + 2] = tint.b; }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  out.push(g);
}

/** Texture coordinates in metres, taken from whichever way each face points, so planks stay the same size on every wall. */
export function worldUv(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const p = g.attributes.position!, n = g.attributes.normal!, uv = g.attributes.uv!;
  for (let i = 0; i < p.count; i++) {
    const nx = Math.abs(n.getX(i)), ny = Math.abs(n.getY(i)), nz = Math.abs(n.getZ(i));
    if (nx >= ny && nx >= nz) uv.setXY(i, p.getZ(i), p.getY(i));
    else if (ny >= nz) uv.setXY(i, p.getX(i), p.getZ(i));
    else uv.setXY(i, p.getX(i), p.getY(i));
  }
  return g;
}

/* ----- ground ----- */

/** Muddy ground, flat where `flat` says 1 and rolling elsewhere. */
export function Ground({ flat }: { flat: (x: number, z: number) => number }) {
  const maps = useSurface('brown_mud_leaves_01', 22, 22);
  const geometry = useMemo(() => {
    const g = new THREE.PlaneGeometry(90, 90, 70, 70);
    const p = g.attributes.position!;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = -18 - y;
      const bumpy = 1 - Math.min(1, Math.max(0, flat(x, z)));
      p.setZ(i, (Math.sin(x * 0.5) * Math.cos(y * 0.37) * 0.5 + Math.sin(x * 1.3 + y) * 0.15) * bumpy);
    }
    g.computeVertexNormals();
    return g;
  }, [flat]);
  return (
    <mesh geometry={geometry} rotation-x={-Math.PI / 2} position={[0, 0, -18]} receiveShadow>
      <meshStandardMaterial {...maps} color="#8f8a80" roughness={1} envMapIntensity={0.35} normalScale={[1.3, 1.3]} />
    </mesh>
  );
}
/** Flat where zombies walk, rolling at the sides. */
export const fieldFlat = (x: number) => 1 - (Math.abs(x) - 6) / 10;

/** A flat textured patch (road, concrete), lying just above the ground. */
export function Patch({ surface, x, z, width, depth, repeat, color, y = 0.015 }: {
  surface: string; x: number; z: number; width: number; depth: number; repeat: [number, number]; color: string; y?: number;
}) {
  const maps = useSurface(surface, repeat[0], repeat[1]);
  return (
    <mesh rotation-x={-Math.PI / 2} position={[x, y, z]} receiveShadow>
      <planeGeometry args={[width, depth]} />
      <meshStandardMaterial {...maps} color={color} roughness={1} envMapIntensity={0.5} polygonOffset polygonOffsetFactor={-2} />
    </mesh>
  );
}

/* ----- trees and plants ----- */

/** Trees stay out of the zombies' way: at the sides, or far behind. */
function forestSpot(r: () => number, keepOut?: KeepOut): [number, number] {
  for (let tries = 0; ; tries++) {
    const x = (r() - 0.5) * 56, z = 6 - r() * 44;
    const side = Math.abs(x);
    const field = z > -24 ? side > 5.2 + Math.max(0, -z) * 0.3 && (z < 0 || side > 7) : true;
    if (field && (!keepOut?.(x, z) || tries > 200)) return [x, z];
  }
}

export function treeGeometry(seed: number): THREE.BufferGeometry {
  const r = seeded(seed), parts: THREE.BufferGeometry[] = [];
  const up = new THREE.Vector3(0, 1, 0);
  const grow = (from: THREE.Vector3, dir: THREE.Vector3, length: number, radius: number, depth: number) => {
    const to = from.clone().addScaledVector(dir, length);
    const sides = depth === 0 ? 9 : depth === 1 ? 6 : 4;
    const g = new THREE.CylinderGeometry(radius * 0.68, radius, length * 1.03, sides, depth === 0 ? 3 : 1, true);
    const uv = g.attributes.uv!;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * Math.max(1, Math.round(radius * 9)), uv.getY(i) * length * 1.3);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, dir));
    g.translate((from.x + to.x) / 2, (from.y + to.y) / 2, (from.z + to.z) / 2);
    parts.push(g);
    if (depth >= 4 || radius < 0.012) return;
    const kids = depth === 0 ? 2 : depth < 3 ? 3 : 2;
    for (let i = 0; i < kids; i++) {
      const spread = depth === 0 ? 0.32 : 0.75;
      const d = dir.clone().add(new THREE.Vector3((r() - 0.5) * 2 * spread, (r() - 0.35) * spread, (r() - 0.5) * 2 * spread)).normalize();
      const start = i === 0 ? to : from.clone().lerp(to, 0.5 + r() * 0.5);
      grow(start, d, length * (depth === 0 ? 0.7 : 0.62 + r() * 0.2), radius * (i === 0 ? 0.66 : 0.45), depth + 1);
    }
  };
  grow(new THREE.Vector3(0, -0.3, 0), new THREE.Vector3((r() - 0.5) * 0.12, 1, (r() - 0.5) * 0.12).normalize(), 3.1 + r() * 1.4, 0.2 + r() * 0.07, 0);
  return mergeGeometries(parts)!;
}

export function Trees({ count, keepOut }: { count: number; keepOut?: KeepOut }) {
  const maps = useSurface('pine_bark', 1, 1);
  const shapes = useMemo(() => [11, 27, 58, 83].map(treeGeometry), []);
  const groups = useMemo(() => {
    const r = seeded(5), out: THREE.Matrix4[][] = shapes.map(() => []);
    for (let i = 0; i < count; i++) {
      const [x, z] = forestSpot(r, keepOut);
      tmp.position.set(x, 0, z); tmp.rotation.set(0, r() * 6.28, 0); tmp.scale.setScalar(0.85 + r() * 0.75);
      tmp.updateMatrix();
      out[i % shapes.length]!.push(tmp.matrix.clone());
    }
    return out;
  }, [count, shapes, keepOut]);
  return <>{shapes.map((g, i) => (
    <Instances key={i} geometry={g} matrices={groups[i]!} shadow><meshStandardMaterial {...maps} color="#8d8580" roughness={1} /></Instances>
  ))}</>;
}

export function Plants({ ferns, grass, keepOut }: { ferns: number; grass: number; keepOut?: KeepOut }) {
  const fern = useModelPart('/models/fern.glb', 0), rock = useModelPart('/models/rocks.glb', 1), stump = useModelPart('/models/stump.glb');
  const place = (seed: number, count: number, [lo, hi]: [number, number], spot: (r: () => number) => [number, number], sink = 0) => {
    const r = seeded(seed), out: THREE.Matrix4[] = [];
    for (let i = 0; i < count * 3 && out.length < count; i++) {
      const [x, z] = spot(r), turn = r() * 6.28, size = lo + r() * (hi - lo);
      if (keepOut?.(x, z)) continue;
      tmp.position.set(x, sink, z); tmp.rotation.set(0, turn, 0); tmp.scale.setScalar(size);
      tmp.updateMatrix();
      out.push(tmp.matrix.clone());
    }
    return out;
  };
  const near = (r: () => number): [number, number] => {
    const z = 3 - r() * 29, side = r() < 0.5 ? -1 : 1;
    return [side * (3.4 + Math.max(0, -z) * 0.16 + r() * 11), z];
  };
  const any = (r: () => number): [number, number] => [(r() - 0.5) * 30, 2 - r() * 28];
  const fernSpots = useMemo(() => place(3, ferns, [0.8, 1.7], near), [ferns, keepOut]);
  const rockSpots = useMemo(() => place(8, 14, [0.16, 0.42], near, -0.08), [keepOut]);
  const stumpSpots = useMemo(() => place(21, 5, [0.6, 1], near, -0.1), [keepOut]);
  const grassSpots = useMemo(() => place(4, grass, [0.6, 1.5], any), [grass, keepOut]);
  const tuft = useMemo(() => {
    const r = seeded(2), v: number[] = [];
    for (let i = 0; i < 7; i++) {
      const a = r() * 6.28, d = r() * 0.1, x = Math.cos(a) * d, z = Math.sin(a) * d, h = 0.1 + r() * 0.17, w = 0.008, lx = (r() - 0.5) * 0.16, lz = (r() - 0.5) * 0.16;
      v.push(x - w, 0, z, x + w, 0, z, x + lx, h, z + lz);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(v.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    return g;
  }, []);
  useEffect(() => {
    fern.material.alphaTest = 0.4; fern.material.transparent = false; fern.material.side = THREE.DoubleSide; fern.material.color.set('#7d8a70');
    rock.material.color.set('#5c605c');
  }, [fern, rock]);
  return (
    <>
      <Instances geometry={fern.geometry} material={fern.material} matrices={fernSpots} />
      <Instances geometry={rock.geometry} material={rock.material} matrices={rockSpots} shadow />
      <Instances geometry={stump.geometry} material={stump.material} matrices={stumpSpots} shadow />
      <Instances geometry={tuft} matrices={grassSpots}><meshStandardMaterial color="#4a5138" roughness={1} side={THREE.DoubleSide} envMapIntensity={0.3} /></Instances>
    </>
  );
}

/** A glowing panel with text, for signs. */
export function signTexture(lines: { text: string; size: number; color: string }[], width = 512, height = 256, background = '#101418'): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = width; c.height = height;
  const g = c.getContext('2d')!;
  g.fillStyle = background; g.fillRect(0, 0, width, height);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  let y = (height - lines.reduce((n, l) => n + l.size * 1.15, 0)) / 2;
  for (const l of lines) {
    g.font = `700 ${l.size}px "Arial Narrow", Arial, sans-serif`;
    g.fillStyle = l.color;
    g.fillText(l.text, width / 2, y + l.size * 0.575);
    y += l.size * 1.15;
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
