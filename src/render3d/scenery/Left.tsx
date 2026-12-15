import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { useGame } from '../../game/store';
import { live } from '../../story/live';
import { box, signTexture } from '../kit';
import { seeded } from '../shared';

/*
 * What level 10's endings show at Kai's relay station, and nothing else ever does: the wedge Rook put under the door
 * (Shot.wedge), or the place above the river where Rook buried him and his coat on its hook by the window (Shot.grave).
 */

/** Where Kai is buried: on the bank beside the station, its foot to the river. */
export const GRAVE = { x: -25.2, z: 5.6 };

const paintAll = (g: THREE.BufferGeometry, color: string, vary = 0) => {
  const r = seeded(5), c = new THREE.Color(), n = g.attributes.position!.count, list = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.set(color).offsetHSL(0, 0, (r() - 0.5) * vary).toArray(list, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(list, 3));
  return g;
};

/** Turned earth, river stones round it, and a board at its head. */
function graveShape() {
  const out: THREE.BufferGeometry[] = [], r = seeded(17), at = new THREE.Matrix4();
  const earth = new THREE.SphereGeometry(1, 30, 12, 0, Math.PI * 2, 0, Math.PI / 2).scale(0.48, 0.24, 1.08);
  const p = earth.attributes.position!;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), lump = Math.sin(x * 23 + z * 9) * 0.012 + Math.sin(z * 31 - x * 7) * 0.012;
    p.setXYZ(i, x * (1 + lump), p.getY(i) + lump * (p.getY(i) > 0.02 ? 1 : 0), z);
  }
  earth.computeVertexNormals();
  out.push(paintAll(earth.toNonIndexed(), '#5b4433', 0.05));
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2 + r() * 0.1, size = 0.07 + r() * 0.05;
    const stone = new THREE.DodecahedronGeometry(size, 1).scale(1.2, 0.7, 1).rotateY(r() * 6).translate(Math.cos(a) * 0.56, size * 0.3, Math.sin(a) * 1.18);
    stone.deleteAttribute('color');
    out.push(paintAll(stone, ['#8d9092', '#75797a', '#a19c92'][i % 3]!, 0.03));
  }
  for (const s of [-1, 1]) box(out, at, '#6d5a45', 0.07, 0.72, 0.05, s * 0.17, 0.3, 1.265);
  return mergeGeometries(out.map(g => { const q = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(q.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) q.deleteAttribute(k); return q; }))!;
}

/** A long canvas coat on a hook, seen from the front, facing +z: its back to the wall, falling in folds, the sleeves hanging. */
function coatShape() {
  const out: THREE.BufferGeometry[] = [], at = new THREE.Matrix4();
  // The body: half a tube, narrow at the shoulders, wider at the hem. t runs down it, u round it.
  const body = new THREE.PlaneGeometry(1, 1, 48, 24), p = body.attributes.position!;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) * 2, t = 0.5 - p.getY(i), a = u * Math.PI / 2;
    const shoulder = Math.min(1, t / 0.12) ** 0.6, wide = (0.07 + 0.15 * shoulder) * (1 + t * 0.35), deep = (0.04 + 0.05 * shoulder) * (1 + t * 0.5);
    const fold = Math.sin(u * 9 + t * 1.2) * 0.016 * t + Math.sin(u * 17 + 1) * 0.006 * t;
    p.setXYZ(i, Math.sin(a) * (wide + fold), 0.02 - t * 1.02 - Math.abs(Math.sin(a)) * 0.07 * (1 - Math.min(1, t * 3)), Math.cos(a) * deep + fold);
  }
  body.computeVertexNormals();
  out.push(paintAll(body.toNonIndexed(), '#4b4a38', 0.012));
  // Sleeves, from the shoulders, hanging in front of the sides; the cuffs; the collar; the edge it buttons along.
  for (const s of [-1, 1]) {
    const path = new THREE.CatmullRomCurve3([[0.17, -0.09, 0.03], [0.235, -0.24, 0.055], [0.25, -0.45, 0.07], [0.235, -0.68, 0.085]].map(([x, y, z]) => new THREE.Vector3(s * x!, y!, z!)));
    const sleeve = new THREE.TubeGeometry(path, 18, 0.055, 12, false), q = sleeve.attributes.position!;
    for (let i = 0; i < q.count; i++) q.setZ(i, q.getZ(i) + Math.sin(q.getY(i) * 38 + s) * 0.006);
    sleeve.computeVertexNormals();
    out.push(paintAll(sleeve.toNonIndexed(), '#454434', 0.012));
    out.push(paintAll(new THREE.CylinderGeometry(0.058, 0.06, 0.06, 14, 1, true).translate(s * 0.235, -0.67, 0.085).toNonIndexed(), '#38382b'));
    out.push(paintAll(new THREE.BoxGeometry(0.1, 0.085, 0.02).rotateZ(s * 0.5).rotateX(-0.3).translate(s * 0.05, -0.045, 0.085).toNonIndexed(), '#37372a'));
    out.push(paintAll(new THREE.BoxGeometry(0.12, 0.02, 0.012).translate(s * 0.12, -0.62, 0.135).toNonIndexed(), '#3b3b2d'));
  }
  out.push(paintAll(new THREE.BoxGeometry(0.012, 0.86, 0.012).translate(0.012, -0.56, 0.128).toNonIndexed(), '#33332a'));
  for (let k = 0; k < 5; k++) out.push(paintAll(new THREE.CylinderGeometry(0.011, 0.011, 0.008, 10).rotateX(Math.PI / 2).translate(-0.012, -0.2 - k * 0.16, 0.136).toNonIndexed(), '#191913'));
  box(out, at, '#2b2f2d', 0.03, 0.09, 0.03, 0, 0.05, 0.02);
  return mergeGeometries(out.map(g => g.index ? g.toNonIndexed() : g))!;
}

export function Left({ door, hook }: { door: [number, number, number]; hook: [number, number, number] }) {
  const wedge = useRef<THREE.Mesh>(null), rest = useRef<THREE.Group>(null);
  const { block, grave, coat, board } = useMemo(() => {
    // A door wedge cut from a plank: its thin end under the door.
    const side = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(0.3, 0), new THREE.Vector2(0.3, 0.12)]);
    const block = new THREE.ExtrudeGeometry(side, { depth: 0.11, bevelEnabled: false }).translate(-0.06, 0, -0.055);
    return { block, grave: graveShape(), coat: coatShape(), board: signTexture([{ text: 'KAI', size: 150, color: '#241d16' }], 512, 256, '#a38a68') };
  }, []);
  useFrame(() => {
    const scene = useGame.getState().phase === 'scene';
    wedge.current!.visible = scene && live.wedge;
    rest.current!.visible = scene && live.grave;
  });
  return (
    <>
      <mesh ref={wedge} geometry={block} position={door} castShadow visible={false}><meshStandardMaterial color="#a8814f" roughness={0.9} /></mesh>
      <group ref={rest} visible={false}>
        <group position={[GRAVE.x, 0, GRAVE.z]} rotation-y={-0.12}>
          <mesh geometry={grave} castShadow receiveShadow><meshStandardMaterial vertexColors roughness={1} /></mesh>
          <mesh position={[0, 0.62, 1.31]} castShadow><boxGeometry args={[0.62, 0.3, 0.04]} /><meshStandardMaterial color="#8a7353" roughness={0.95} /></mesh>
          <mesh position={[0, 0.62, 1.332]}><planeGeometry args={[0.58, 0.27]} /><meshStandardMaterial map={board} roughness={0.95} /></mesh>
        </group>
        <mesh geometry={coat} position={hook}><meshStandardMaterial vertexColors roughness={0.95} side={THREE.DoubleSide} envMapIntensity={0.4} /></mesh>
      </group>
    </>
  );
}
