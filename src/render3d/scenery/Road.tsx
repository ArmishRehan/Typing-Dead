import { useMemo } from 'react';
import * as THREE from 'three';
import type { Quality } from '../../game/store';
import { fieldFlat, Ground, Instances, Patch, Plants, Props, Trees, type Spot } from '../kit';
import { SETTINGS } from '../shared';

const ROAD = 7.4;
const flat = (x: number) => fieldFlat(x);
const keepOut = (x: number, z: number) => Math.abs(x) < ROAD / 2 + 1.2 || (z > -1 && Math.abs(x) < 8);

// Abandoned cars: beside the road near you, and piled across it far away, behind where the dead appear.
const CARS: Spot[] = [[5.6, 6.5, 0.25], [-8.4, -6.5, 1.95], [10.4, -10.5, -1.3], [-2.4, -19.5, 1.35], [2.9, -21.5, 1.8, 1.04], [-7.5, -22.5, 0.6], [8.5, -24, -0.4]];
const BARRIERS: Spot[] = [[-4.6, 1.2, 0.08], [4.2, 1.8, -0.1], [-0.8, -17.6, 0.3], [1.1, -17.9, -0.35], [-12.5, -14, 1.1]];
const TYRES: Spot[] = [[6.9, 4.6, 0.4], [-9.6, -4.6, 2.1], [11.6, -8.4, 0.9], [-3.7, -17.2, 1.4], [3.9, -18.6, 0.2]];
const LAMPS: Spot[] = [[-4.4, 3.4, Math.PI / 2], [4.5, -27, -Math.PI / 2], [-4.5, -36, Math.PI / 2]];

function Markings() {
  const matrices = useMemo(() => {
    const spots: [number, number][] = [];
    for (let z = 10; z > -60; z -= 4.5) spots.push([0, z]);
    return spots.map(([x, z]) => new THREE.Matrix4().compose(new THREE.Vector3(x, 0.02, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0)), new THREE.Vector3(1, 1, 1)));
  }, []);
  const dash = useMemo(() => new THREE.PlaneGeometry(0.14, 2), []);
  const edge = useMemo(() => new THREE.PlaneGeometry(0.12, 70), []);
  const paint = <meshStandardMaterial color="#b7a26a" roughness={0.85} polygonOffset polygonOffsetFactor={-4} />;
  return (
    <>
      <Instances geometry={dash} matrices={matrices}>{paint}</Instances>
      {[-1, 1].map(s => (
        <mesh key={s} geometry={edge} rotation-x={-Math.PI / 2} position={[s * (ROAD / 2 - 0.3), 0.02, -25]} receiveShadow>
          <meshStandardMaterial color="#8d8b84" roughness={0.9} polygonOffset polygonOffsetFactor={-4} />
        </mesh>
      ))}
    </>
  );
}

/** Level 2: a two-lane road down the ridge, choked with abandoned cars. */
export function Road({ quality }: { quality: Quality }) {
  const q = SETTINGS[quality];
  return (
    <>
      <Ground flat={flat} />
      <Patch surface="asphalt_02" x={0} z={-25} width={ROAD} depth={74} repeat={[1.6, 16]} color="#8a8a86" />
      <Markings />
      <Trees count={Math.round(q.trees * 0.85)} keepOut={keepOut} />
      <Plants ferns={q.ferns} grass={q.grass} keepOut={keepOut} />
      <Props file="/models/car.glb" spots={CARS} tint="#7f858a" />
      <Props file="/models/barrier.glb" spots={BARRIERS} />
      <Props file="/models/tyre.glb" spots={TYRES} />
      <Props file="/models/streetlamp.glb" spots={LAMPS} />
    </>
  );
}
