import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useGame } from '../game/store';
import { rand, SETTINGS, warmUp } from './shared';
import { droplet, pool as poolTexture, softDot, splat } from './textures';

const MAX_DROPS = 420, MAX_MIST = 36, SPLATS = 3, PER_SPLAT = 22, MAX_POOLS = 8;

interface Drop { p: THREE.Vector3; v: THREE.Vector3; size: number; life: number; stains: boolean }
interface Puff { p: THREE.Vector3; v: THREE.Vector3; age: number; life: number; size: number }
interface Pool { p: THREE.Vector3; age: number; size: number; turn: number }

const drops: Drop[] = [], puffs: Puff[] = [], pools: Pool[] = [];
const stains: { p: THREE.Vector3; size: number; turn: number }[] = [];
let stainsChanged = false, woundMaterial: THREE.Material | null = null, woundShape: THREE.PlaneGeometry | null = null;
const on = () => useGame.getState().blood;

export const blood = {
  /** A hit: fast drops thrown backwards and up, some towards the camera, and a fine red mist. */
  burst(at: THREE.Vector3, strength: number) {
    if (!on()) return;
    const n = SETTINGS[useGame.getState().quality].bloodDrops * strength;
    for (let i = 0; i < n && drops.length < MAX_DROPS; i++) {
      const back = Math.random() < 0.72, a = rand(0, 6.28), spread = rand(0, 1.5);
      drops.push({
        p: at.clone().add(new THREE.Vector3(rand(-0.06, 0.06), rand(-0.1, 0.14), 0)),
        v: new THREE.Vector3(Math.cos(a) * spread, Math.sin(a) * spread * 0.8 + rand(0.4, 2.6), back ? -rand(0.8, 5.2) : rand(0.4, 2.4)),
        size: rand(0.02, 0.07) * (Math.random() < 0.15 ? 1.8 : 1), life: 2.5, stains: Math.random() < 0.4,
      });
    }
    for (let i = 0; i < 7 * strength && puffs.length < MAX_MIST; i++) {
      puffs.push({ p: at.clone(), v: new THREE.Vector3(rand(-0.6, 0.6), rand(-0.1, 0.7), rand(-1.8, 0.3)), age: 0, life: rand(0.35, 0.7), size: rand(0.25, 0.6) });
    }
  },
  pool(at: THREE.Vector3) {
    if (!on()) return;
    if (pools.length >= MAX_POOLS) pools.shift();
    pools.push({ p: at.clone(), age: 0, size: rand(1.4, 2.1), turn: rand(0, 6.28) });
  },
  /** An exit wound that stays on the body. */
  wound(bone: THREE.Object3D): THREE.Mesh {
    const m = makeWound();
    // Bone space: X runs up the spine, Y points out of the chest.
    m.position.set(rand(2, 10), 14.5, rand(-5, 5));
    m.rotation.set(-Math.PI / 2, 0, 0);
    bone.add(m);
    return m;
  },
  clear() { drops.length = puffs.length = pools.length = stains.length = 0; stainsChanged = true; },
};

function makeWound(): THREE.Mesh {
  woundShape ??= new THREE.PlaneGeometry(26, 26);
  woundMaterial ??= new THREE.MeshLambertMaterial({ map: splat(6), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 });
  return new THREE.Mesh(woundShape, woundMaterial);
}

const o = new THREE.Object3D(), color = new THREE.Color();

export function Blood() {
  const dropRef = useRef<THREE.InstancedMesh>(null), mistRef = useRef<THREE.InstancedMesh>(null), poolRef = useRef<THREE.InstancedMesh>(null);
  const stainRefs = useRef<(THREE.InstancedMesh | null)[]>([]);
  const maps = useMemo(() => ({ dot: softDot(), drop: droplet(), pool: poolTexture(), splats: [1, 2, 3].map(splat) }), []);

  const mistMaterial = useMemo(() => {
    const m = new THREE.MeshLambertMaterial({ map: maps.dot, transparent: true, depthWrite: false, opacity: 0.8 });
    m.onBeforeCompile = s => {
      s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', 'diffuseColor.a *= vColor.r; diffuseColor.rgb = vec3(.15, .006, .005);');
    };
    return m;
  }, [maps]);
  useLayoutEffect(() => {
    for (let i = 0; i < MAX_MIST; i++) mistRef.current!.setColorAt(i, color.setScalar(0));
    mistRef.current!.count = dropRef.current!.count = 0;
  }, []);

  useFrame(({ camera }, rawDt) => {
    const dt = useGame.getState().phase === 'paused' ? 0 : Math.min(rawDt, 0.05);

    for (let i = drops.length - 1; i >= 0; i--) {
      const d = drops[i]!;
      d.life -= dt; d.v.y -= 9.8 * dt; d.v.multiplyScalar(1 - dt * 0.5);
      d.p.addScaledVector(d.v, dt);
      if (d.p.y <= 0.02 || d.life <= 0) {
        if (d.stains && d.p.y <= 0.02) {
          if (stains.length >= SPLATS * PER_SPLAT) stains.shift();
          stains.push({ p: d.p.clone(), size: d.size * rand(5, 11), turn: rand(0, 6.28) });
          stainsChanged = true;
        }
        drops.splice(i, 1);
      }
    }
    const dm = dropRef.current!;
    dm.count = drops.length;
    drops.forEach((d, i) => {
      // Stretch along the direction of flight, like a real drop.
      const speed = d.v.length();
      o.position.copy(d.p); o.quaternion.copy(camera.quaternion);
      o.scale.set(d.size, d.size * (1 + Math.min(2.4, speed * 0.35)), 1);
      o.rotateZ(Math.atan2(d.v.y, d.v.x) - Math.PI / 2);
      o.updateMatrix(); dm.setMatrixAt(i, o.matrix);
    });
    if (dm.count) dm.instanceMatrix.needsUpdate = true;

    for (let i = puffs.length - 1; i >= 0; i--) {
      const p = puffs[i]!;
      p.age += dt; p.p.addScaledVector(p.v, dt); p.v.multiplyScalar(1 - dt * 3);
      if (p.age >= p.life) puffs.splice(i, 1);
    }
    const mm = mistRef.current!;
    mm.count = puffs.length;
    puffs.forEach((p, i) => {
      const k = p.age / p.life;
      o.position.copy(p.p); o.quaternion.copy(camera.quaternion); o.scale.setScalar(p.size * (0.4 + k * 1.2));
      o.updateMatrix(); mm.setMatrixAt(i, o.matrix);
      mm.setColorAt(i, color.setScalar((1 - k) ** 1.5));   // used as see-through amount
    });
    if (mm.count) mm.instanceMatrix.needsUpdate = true;
    if (mm.count && mm.instanceColor) mm.instanceColor.needsUpdate = true;

    if (stainsChanged) {
      stainsChanged = false;
      const counts = [0, 0, 0];
      stains.forEach((s, i) => {
        const k = i % SPLATS, m = stainRefs.current[k]!;
        o.position.set(s.p.x, 0.012 + (i % 20) * 0.0006, s.p.z); o.rotation.set(-Math.PI / 2, 0, s.turn); o.scale.setScalar(s.size);
        o.updateMatrix(); m.setMatrixAt(counts[k]!++, o.matrix);
      });
      stainRefs.current.forEach((m, k) => { if (m) { m.count = counts[k]!; m.instanceMatrix.needsUpdate = true; } });
    }

    const pm = poolRef.current!;
    while (pools.length && pools[0]!.age > 16) pools.shift();
    pm.count = pools.length;
    pools.forEach((p, i) => {
      p.age += dt;
      const k = (1 - Math.exp(-p.age * 0.8)) * Math.min(1, Math.max(0, (16 - p.age) / 4));   // soaks into the mud at the end
      o.position.set(p.p.x, 0.026 + i * 0.001, p.p.z); o.rotation.set(-Math.PI / 2, 0, p.turn); o.scale.setScalar(0.001 + p.size * k);
      o.updateMatrix(); pm.setMatrixAt(i, o.matrix);
    });
    if (pm.count) pm.instanceMatrix.needsUpdate = true;
  }, -1);

  const wet = { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 } as const;
  const spare = useMemo(makeWound, []);   // keeps the wound material prepared
  // Shaders depend on the lights in the place: once it is in (and when the quality changes), get the blood ready for
  // them, or the first kill there would stall the game while its mist is built.
  const group = useRef<THREE.Group>(null), { gl, camera, scene } = useThree();
  const placed = useGame(s => s.sceneryReady), quality = useGame(s => s.quality);
  useEffect(() => { if (placed) warmUp(gl, group.current!, camera, scene); }, [placed, quality, gl, camera, scene]);
  return (
    <group ref={group}>
      <primitive object={spare} position={[0, -60, 0]} />
      <instancedMesh ref={dropRef} args={[undefined, undefined, MAX_DROPS]} frustumCulled={false}>
        <planeGeometry /><meshStandardMaterial map={maps.drop} alphaTest={0.5} color="#5c0604" roughness={0.45} side={THREE.DoubleSide} />
      </instancedMesh>
      <instancedMesh ref={mistRef} args={[undefined, undefined, MAX_MIST]} frustumCulled={false}>
        <planeGeometry /><primitive object={mistMaterial} attach="material" />
      </instancedMesh>
      {maps.splats.map((map, i) => (
        <instancedMesh key={i} ref={m => { stainRefs.current[i] = m; }} args={[undefined, undefined, PER_SPLAT]} count={0} frustumCulled={false} receiveShadow>
          <planeGeometry /><meshStandardMaterial {...wet} map={map} roughness={0.75} envMapIntensity={0.3} />
        </instancedMesh>
      ))}
      <instancedMesh ref={poolRef} args={[undefined, undefined, MAX_POOLS]} count={0} frustumCulled={false} receiveShadow>
        <planeGeometry /><meshStandardMaterial {...wet} map={maps.pool} roughness={0.7} envMapIntensity={0.3} />
      </instancedMesh>
    </group>
  );
}
