import * as THREE from 'three';
import { SETTINGS } from '../shared';
import { fieldFlat, Ground, Plants, Trees, useSurface } from '../kit';
import type { Quality } from '../../game/store';

const flat = (x: number) => fieldFlat(x);

function House() {
  const wall = useSurface('weathered_planks', 4, 2), roof = useSurface('weathered_planks', 6, 2);
  return (
    <group position={[1.6, 0, 8.2]}>
      <mesh position={[0, 1.5, 0]} castShadow receiveShadow><boxGeometry args={[7.4, 3, 4]} /><meshStandardMaterial {...wall} color="#a08c74" /></mesh>
      <mesh position={[0, 3.45, -1.5]} rotation-x={-0.5} castShadow><boxGeometry args={[8.4, 0.12, 3.6]} /><meshStandardMaterial {...roof} color="#4a443e" /></mesh>
      <mesh position={[0, 0.1, -2.7]}><boxGeometry args={[7.4, 0.2, 1.6]} /><meshStandardMaterial {...wall} color="#5d5145" /></mesh>
      {[-3.4, 3.4].map(x => <mesh key={x} position={[x, 1.4, -3.3]} castShadow><boxGeometry args={[0.16, 2.8, 0.16]} /><meshStandardMaterial {...wall} color="#5d5145" /></mesh>)}
      <mesh position={[0.4, 1.05, -2.02]}><boxGeometry args={[0.95, 2, 0.06]} /><meshStandardMaterial {...wall} color="#3f342a" /></mesh>
      {[-2, 2.4].map(x => (
        <group key={x} position={[x, 1.6, -2.03]}>
          <mesh><planeGeometry args={[1.05, 0.9]} /><meshBasicMaterial color={[2.1, 1.05, 0.38]} toneMapped={false} side={THREE.DoubleSide} /></mesh>
          <mesh position-z={-0.02}><boxGeometry args={[0.06, 0.9, 0.04]} /><meshStandardMaterial color="#2a221b" /></mesh>
          <mesh position-z={-0.02}><boxGeometry args={[1.05, 0.06, 0.04]} /><meshStandardMaterial color="#2a221b" /></mesh>
        </group>
      ))}
    </group>
  );
}

/** Level 1: Rook's cabin in the pines. */
export function Cabin({ quality }: { quality: Quality }) {
  const q = SETTINGS[quality];
  return (
    <>
      <Ground flat={flat} />
      <Trees count={q.trees} />
      <Plants ferns={q.ferns} grass={q.grass} />
      <House />
    </>
  );
}
