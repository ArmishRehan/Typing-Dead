import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { live } from '../../story/live';
import { box } from '../kit';

/** A reel tape deck, facing +z: Kai's (level 9), and the control room's (level 10). Two reels that turn while a scene plays it, the tape's loose end flapping round. */
export function Deck({ at }: { at: [number, number, number] }) {
  const reels = useRef<(THREE.Group | null)[]>([]);
  const { body, reel, full, tail, dark, film, metal } = useMemo(() => {
    const parts: THREE.BufferGeometry[] = [], here = new THREE.Matrix4();
    box(parts, here, '#8f9390', 0.72, 0.5, 0.2, 0, 0.25, 0);
    box(parts, here, '#2a2c2b', 0.66, 0.1, 0.02, 0, 0.07, 0.105);
    for (let i = 0; i < 5; i++) box(parts, here, i === 2 ? '#b3241b' : '#c9c9c2', 0.07, 0.04, 0.03, -0.2 + i * 0.1, 0.07, 0.12);
    const rim = new THREE.TorusGeometry(0.135, 0.008, 6, 28), hub = new THREE.CylinderGeometry(0.04, 0.04, 0.02, 14).rotateX(Math.PI / 2);
    const spokes = [0, 1, 2].map(k => new THREE.BoxGeometry(0.03, 0.12, 0.008).translate(0, 0.075, 0).rotateZ((k / 3) * Math.PI * 2));
    return {
      body: mergeGeometries(parts)!,
      reel: mergeGeometries([rim, hub, ...spokes].map(g => g.toNonIndexed()))!,
      full: new THREE.CylinderGeometry(0.115, 0.115, 0.014, 28).rotateX(Math.PI / 2),
      tail: new THREE.BoxGeometry(0.012, 0.1, 0.012).translate(0.118, 0.04, 0),
      dark: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.2 }),
      film: new THREE.MeshStandardMaterial({ color: '#2b1c14', roughness: 0.35 }),
      metal: new THREE.MeshStandardMaterial({ color: '#a5a9a6', roughness: 0.4, metalness: 0.4 }),
    };
  }, []);
  useFrame((_, dt) => { if (live.tape) for (const r of reels.current) if (r) r.rotation.z -= Math.min(dt, 0.05) * 4.2; });
  return (
    <group position={at}>
      <mesh geometry={body} material={dark} />
      {[-0.17, 0.17].map((x, i) => (
        <group key={x} ref={g => { reels.current[i] = g; }} position={[x, 0.31, 0.12]}>
          <mesh geometry={reel} material={metal} />
          {i === 1 && <mesh geometry={full} material={film} position={[0, 0, -0.008]} />}
          {i === 1 && <mesh geometry={tail} material={film} />}
        </group>
      ))}
    </group>
  );
}
