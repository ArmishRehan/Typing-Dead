import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useGame, type Quality } from '../../game/store';
import { fieldFlat, Ground, Patch, Plants, Props, signTexture, Trees, useSurface, type Spot } from '../kit';
import { SETTINGS, stage } from '../shared';
import { live } from '../../story/live';

const ROAD_Z = -11;
const forecourt = (x: number, z: number) => Math.abs(x) < 12.5 && z > -3 && z < 24;
const flat = (x: number, z: number) => Math.max(fieldFlat(x), forecourt(x, z) ? 1 : 0, 1 - (Math.abs(z - ROAD_Z) - 4.5) / 4);
const keepOut = (x: number, z: number) => (Math.abs(x) < 14 && z > -4 && z < 26) || Math.abs(z - ROAD_Z) < 5;

const BARRIERS: Spot[] = [[-9.6, -1.4, 0.05], [9.4, -1.6, -0.08], [-14, -13.6, 0.1], [15, -14.2, -0.1]];
const TYRES: Spot[] = [[9.8, 13.2, 0.4], [10.3, 12.5, 1.2], [-10.6, 4.6, 2.2], [-13.4, -8, 0.6]];
const LAMPS: Spot[] = [[-11, -15.3, Math.PI / 2], [11.5, -15.3, -Math.PI / 2]];
const CAR: Spot[] = [[-8, 8.8, 0.12], [13.5, -17.5, 1.45]];

/** A roof on four posts over two pumps. Its lights are dead until the generator runs. */
function Canopy() {
  const roof = useSurface('rusty_corrugated_iron', 3, 2);
  // One material for every tube, so they all change together.
  const lights = useMemo(() => new THREE.MeshBasicMaterial({ color: '#111', toneMapped: false }), []);
  const glow = useRef(0);
  useFrame((_, dt) => {
    const { phase, result } = useGame.getState();
    const on = (phase === 'over' && result?.won === true && result.level === 'gas-station') || (phase === 'scene' && live.lights);
    glow.current += ((on ? 1 : 0) - glow.current) * Math.min(1, dt * 1.5);
    // Without power a tube sometimes catches for a moment.
    const sputter = Math.sin(stage.time * 31) > 0.97 && Math.sin(stage.time * 1.7) > 0.6 ? 0.35 : 0.04;
    const k = Math.max(sputter, glow.current * 2.2);
    lights.color.setRGB(k * 1.1, k * 1.15, k * 1.2);
  });
  const post = <meshStandardMaterial color="#9a9890" roughness={0.6} metalness={0.3} />;
  return (
    <group position={[0, 0, 7]}>
      {[[-5.2, -2.8], [5.2, -2.8], [-5.2, 2.8], [5.2, 2.8]].map(([x, z]) => (
        <mesh key={`${x},${z}`} position={[x!, 2.15, z!]} castShadow><boxGeometry args={[0.36, 4.3, 0.36]} />{post}</mesh>
      ))}
      <mesh position={[0, 4.65, 0]} castShadow receiveShadow><boxGeometry args={[13.2, 0.7, 8.4]} /><meshStandardMaterial {...roof} color="#8c8882" /></mesh>
      {[-1, 1].map(s => (
        <mesh key={s} position={[0, 4.55, s * 4.22]}><boxGeometry args={[13.24, 0.32, 0.04]} /><meshStandardMaterial color="#8e2a22" roughness={0.7} /></mesh>
      ))}
      {[-3.6, 0, 3.6].flatMap(x => [-1.6, 1.6].map(z => (
        <mesh key={`${x},${z}`} position={[x, 4.29, z]} rotation-x={Math.PI / 2} material={lights}>
          <planeGeometry args={[2, 0.4]} />
        </mesh>
      )))}
      {[-2.4, 2.4].map(x => <Pump key={x} x={x} />)}
    </group>
  );
}

function Pump({ x }: { x: number }) {
  return (
    <group position={[x, 0, 0]}>
      <mesh position={[0, 0.09, 0]} receiveShadow><boxGeometry args={[1.1, 0.18, 3.4]} /><meshStandardMaterial color="#7d7a73" roughness={0.9} /></mesh>
      <mesh position={[0, 1.03, 0]} castShadow><boxGeometry args={[0.72, 1.7, 0.5]} /><meshStandardMaterial color="#c8c2b4" roughness={0.5} metalness={0.2} /></mesh>
      <mesh position={[0, 1.96, 0]} castShadow><boxGeometry args={[0.78, 0.22, 0.56]} /><meshStandardMaterial color="#9b2a20" roughness={0.6} /></mesh>
      {[-1, 1].map(s => (
        <mesh key={s} position={[0, 1.42, s * 0.252]} rotation-y={s > 0 ? 0 : Math.PI}><planeGeometry args={[0.44, 0.3]} /><meshStandardMaterial color="#0d1512" roughness={0.2} metalness={0.4} /></mesh>
      ))}
      {[-1, 1].map(s => (
        <mesh key={s} position={[s * 0.4, 0.9, 0.1]} rotation-z={s * 0.12}><cylinderGeometry args={[0.025, 0.025, 1.1, 6]} /><meshStandardMaterial color="#151515" roughness={0.8} /></mesh>
      ))}
    </group>
  );
}

function Shop() {
  const wall = useSurface('rusty_corrugated_iron', 5, 2), shutter = useSurface('painted_metal_shutter', 2, 1.4);
  return (
    <group position={[3, 0, 19]}>
      <mesh position={[0, 1.9, 0]} castShadow receiveShadow><boxGeometry args={[11, 3.8, 7]} /><meshStandardMaterial {...wall} color="#b9b2a4" /></mesh>
      <mesh position={[0, 3.95, 0]} castShadow><boxGeometry args={[11.6, 0.3, 7.6]} /><meshStandardMaterial color="#3d3a36" roughness={0.9} /></mesh>
      <mesh position={[2.6, 1.4, -3.52]}><planeGeometry args={[4.2, 2.6]} /><meshStandardMaterial {...shutter} color="#a6aaa6" side={THREE.DoubleSide} /></mesh>
      {/* The shop window, lit from inside by an emergency lamp */}
      <mesh position={[-2.4, 1.5, -3.52]} rotation-y={Math.PI}><planeGeometry args={[3.4, 1.7]} /><meshBasicMaterial color={[0.9, 0.62, 0.32]} toneMapped={false} side={THREE.DoubleSide} /></mesh>
      {[-4.1, -2.4, -0.7].map(x => <mesh key={x} position={[x, 1.5, -3.55]}><boxGeometry args={[0.08, 1.8, 0.06]} /><meshStandardMaterial color="#2c2a27" /></mesh>)}
      <mesh position={[-2.4, 2.38, -3.55]}><boxGeometry args={[3.5, 0.08, 0.06]} /><meshStandardMaterial color="#2c2a27" /></mesh>
    </group>
  );
}

function Generator() {
  return (
    <group position={[-6.6, 0, 14]} rotation-y={0.2}>
      <mesh position={[0, 0.65, 0]} castShadow receiveShadow><boxGeometry args={[1.9, 1.3, 1.1]} /><meshStandardMaterial color="#4f5a3c" roughness={0.65} metalness={0.3} /></mesh>
      <mesh position={[0.6, 1.6, 0.2]} castShadow><cylinderGeometry args={[0.07, 0.07, 0.7, 8]} /><meshStandardMaterial color="#2a2623" roughness={0.5} metalness={0.6} /></mesh>
      <mesh position={[-0.4, 0.8, -0.56]}><planeGeometry args={[0.5, 0.3]} /><meshStandardMaterial color="#d9c35a" roughness={0.7} /></mesh>
    </group>
  );
}

function Sign() {
  const texture = useMemo(() => signTexture([
    { text: 'HOLLIS', size: 92, color: '#f0e6d0' }, { text: 'FUEL · 24 HR', size: 54, color: '#e05a3a' },
  ]), []);
  const panel = useMemo(() => new THREE.MeshBasicMaterial({ map: texture, toneMapped: false }), [texture]);
  useFrame(() => {
    // Running on a dying battery.
    const k = 0.55 + (Math.sin(stage.time * 23) > 0.9 ? -0.4 : 0) + Math.sin(stage.time * 3.1) * 0.04;
    panel.color.setScalar(k);
  });
  return (
    <group position={[-10.5, 0, 1.5]} rotation-y={0.5}>
      <mesh position={[0, 3.2, 0]} castShadow><boxGeometry args={[0.28, 6.4, 0.28]} /><meshStandardMaterial color="#5f5d58" roughness={0.6} metalness={0.4} /></mesh>
      <mesh position={[0, 6.6, 0]} castShadow><boxGeometry args={[2.8, 1.5, 0.3]} /><meshStandardMaterial color="#26282a" /></mesh>
      {[-1, 1].map(s => (
        <mesh key={s} position={[0, 6.6, s * 0.155]} rotation-y={s > 0 ? 0 : Math.PI} material={panel}><planeGeometry args={[2.6, 1.3]} /></mesh>
      ))}
    </group>
  );
}

/** Level 3: a roadside fuel station. You hold the forecourt while the generator warms up. */
export function Station({ quality }: { quality: Quality }) {
  const q = SETTINGS[quality];
  return (
    <>
      <Ground flat={flat} />
      <Patch surface="dirty_concrete" x={0} z={10.5} width={25} depth={27} repeat={[5, 5.4]} color="#8d8a84" />
      <Patch surface="asphalt_02" x={0} z={ROAD_Z} width={80} depth={7.2} repeat={[17, 1.6]} color="#6c6c69" />
      <Trees count={Math.round(q.trees * 0.8)} keepOut={keepOut} />
      <Plants ferns={Math.round(q.ferns * 0.7)} grass={q.grass} keepOut={keepOut} />
      <Canopy />
      <Shop />
      <Generator />
      <Sign />
      <Props file="/models/car.glb" spots={CAR} tint="#6f7a80" />
      <Props file="/models/barrier.glb" spots={BARRIERS} />
      <Props file="/models/tyre.glb" spots={TYRES} />
      <Props file="/models/streetlamp.glb" spots={LAMPS} />
    </>
  );
}
