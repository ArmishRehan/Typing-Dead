import { useGLTF } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { GameEngine } from '../engine/engine';
import { useGame } from '../game/store';
import { END_Z, rand, stage, START_Z, zombieX } from './shared';
import { softDot } from './textures';

/** Barrels on the field by zombie id. Read by the word tags. */
export const barrels = new Map<number, THREE.Object3D>();

const MAX_FIRE = 60, MAX_SMOKE = 48, MAX_CHUNKS = 48, MAX_SCORCH = 6;
interface Puff { p: THREE.Vector3; v: THREE.Vector3; age: number; life: number; size: number; spin: number }
interface Chunk { p: THREE.Vector3; v: THREE.Vector3; r: THREE.Euler; spin: THREE.Vector3; size: number; age: number }
const fire: Puff[] = [], smoke: Puff[] = [], chunks: Chunk[] = [], scorch: { p: THREE.Vector3; size: number; turn: number; age: number }[] = [];

/** A see-through material whose opacity comes from each copy's red channel, and whose colour is fixed. */
function fading(map: THREE.Texture, rgb: string, additive: boolean): THREE.MeshBasicMaterial {
  const m = new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, fog: !additive });
  m.onBeforeCompile = s => {
    s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', additive
      ? 'diffuseColor.rgb *= vColor.rgb;'
      : `diffuseColor.a *= vColor.r; diffuseColor.rgb = ${rgb};`);
  };
  return m;
}

const o = new THREE.Object3D(), color = new THREE.Color();

function explode(at: THREE.Vector3) {
  stage.shake = 1;
  stage.boom = 1;
  stage.boomAt.copy(at).setY(1.4);
  for (let i = 0; i < 26 && fire.length < MAX_FIRE; i++) {
    const a = rand(0, 6.28), out = rand(0.5, 3.4);
    fire.push({ p: at.clone().setY(rand(0.3, 1)), v: new THREE.Vector3(Math.cos(a) * out, rand(1.5, 6), Math.sin(a) * out), age: 0, life: rand(0.35, 0.8), size: rand(0.9, 2.2), spin: rand(0, 6) });
  }
  for (let i = 0; i < 16 && smoke.length < MAX_SMOKE; i++) {
    const a = rand(0, 6.28), out = rand(0.2, 1.4);
    smoke.push({ p: at.clone().setY(rand(0.6, 1.6)), v: new THREE.Vector3(Math.cos(a) * out, rand(0.8, 2.2), Math.sin(a) * out), age: -rand(0, 0.25), life: rand(1.8, 3.2), size: rand(1.2, 2.4), spin: rand(0, 6) });
  }
  for (let i = 0; i < 14 && chunks.length < MAX_CHUNKS; i++) {
    const a = rand(0, 6.28), out = rand(1, 7);
    chunks.push({ p: at.clone().setY(0.5), v: new THREE.Vector3(Math.cos(a) * out, rand(3, 9), Math.sin(a) * out), r: new THREE.Euler(rand(0, 6), rand(0, 6), 0), spin: new THREE.Vector3(rand(-12, 12), rand(-12, 12), rand(-12, 12)), size: rand(0.05, 0.16), age: 0 });
  }
  if (scorch.length >= MAX_SCORCH) scorch.shift();
  scorch.push({ p: at.clone().setY(0.03), size: rand(3.4, 4.2), turn: rand(0, 6.28), age: 0 });
}

/** Explosive barrels: the barrel models on the field, and the fire, smoke and metal when one goes off. */
export function Barrels({ engine }: { engine: GameEngine }) {
  const { scene } = useGLTF('/models/barrel.glb', false, true);
  const group = useRef<THREE.Group>(null);
  const fireRef = useRef<THREE.InstancedMesh>(null), smokeRef = useRef<THREE.InstancedMesh>(null);
  const chunkRef = useRef<THREE.InstancedMesh>(null), scorchRef = useRef<THREE.InstancedMesh>(null);
  const looks = useMemo(() => {
    const dot = softDot();
    return {
      fire: fading(dot, '', true),
      smoke: fading(dot, 'vec3(.035, .033, .03)', false),
      scorch: fading(dot, 'vec3(.012, .01, .008)', false),
    };
  }, []);
  useLayoutEffect(() => {
    // Every copy starts with a colour, so the material is built with colours from the first frame.
    for (const [ref, n] of [[fireRef, MAX_FIRE], [smokeRef, MAX_SMOKE], [scorchRef, MAX_SCORCH]] as const) {
      for (let i = 0; i < n; i++) ref.current!.setColorAt(i, color.setScalar(0));
      ref.current!.count = 0;
    }
    chunkRef.current!.count = 0;
  }, []);

  useEffect(() => {
    const stop = engine.on(e => {
      if (e.type !== 'kill' || !e.bullet.zombie.kind.blast) return;
      const b = barrels.get(e.bullet.zombie.id);
      if (!b) return;
      explode(b.position);
      b.removeFromParent();
      barrels.delete(e.bullet.zombie.id);
    });
    return () => {
      stop();
      for (const b of barrels.values()) b.removeFromParent();
      barrels.clear();
      fire.length = smoke.length = chunks.length = scorch.length = 0;
    };
  }, [engine]);

  useFrame(({ camera }, rawDt) => {
    const dt = useGame.getState().phase === 'paused' ? 0 : Math.min(rawDt, 0.05);
    const target = engine.target;
    for (const z of engine.zombies) {
      if (!z.kind.blast || z.doomed && !barrels.has(z.id)) continue;
      let b = barrels.get(z.id);
      if (!b) {
        b = scene.clone();
        b.rotation.y = rand(0, 6.28);
        b.traverse(m => { m.castShadow = m.receiveShadow = true; });
        group.current!.add(b);
        barrels.set(z.id, b);
      }
      const pz = START_Z + (END_Z - START_Z) * z.p;
      b.position.set(zombieX(z.lane, pz), 0, pz);
      if (z === target) { stage.aim.copy(b.position).setY(0.5); stage.hasAim = true; }
    }

    // Fire: bright, rising, gone in under a second.
    let n = 0;
    for (let i = fire.length - 1; i >= 0; i--) {
      const f = fire[i]!;
      f.age += dt;
      if (f.age > f.life) { fire.splice(i, 1); continue; }
      const k = f.age / f.life;
      f.v.multiplyScalar(1 - dt * 3); f.v.y += dt * 2;
      f.p.addScaledVector(f.v, dt);
      o.position.copy(f.p); o.quaternion.copy(camera.quaternion); o.rotateZ(f.spin + k);
      o.scale.setScalar(f.size * (0.5 + k * 1.3));
      o.updateMatrix();
      fireRef.current!.setMatrixAt(n, o.matrix);
      // White-yellow at the core for an instant, then orange, then dull red as it cools.
      const heat = (1 - k) ** 1.6 * (0.55 + (f.spin % 1) * 0.35);
      fireRef.current!.setColorAt(n++, color.setRGB(heat * 1.5, heat * (0.62 - k * 0.42), heat * 0.16 * (1 - k)));
    }
    fireRef.current!.count = n;
    if (n) { fireRef.current!.instanceMatrix.needsUpdate = true; fireRef.current!.instanceColor!.needsUpdate = true; }

    // Smoke: slow, dark, spreading.
    n = 0;
    for (let i = smoke.length - 1; i >= 0; i--) {
      const s = smoke[i]!;
      s.age += dt;
      if (s.age > s.life) { smoke.splice(i, 1); continue; }
      if (s.age < 0) continue;
      const k = s.age / s.life;
      s.v.multiplyScalar(1 - dt * 0.9); s.v.y += dt * 0.3;
      s.p.addScaledVector(s.v, dt);
      o.position.copy(s.p); o.quaternion.copy(camera.quaternion); o.rotateZ(s.spin + k * 0.6);
      o.scale.setScalar(s.size * (0.6 + k * 1.8));
      o.updateMatrix();
      smokeRef.current!.setMatrixAt(n, o.matrix);
      smokeRef.current!.setColorAt(n++, color.setScalar(Math.min(1, s.age * 5) * (1 - k) * 0.75));
    }
    smokeRef.current!.count = n;
    if (n) { smokeRef.current!.instanceMatrix.needsUpdate = true; smokeRef.current!.instanceColor!.needsUpdate = true; }

    // Torn metal: thrown up, falls, rests, sinks.
    n = 0;
    for (let i = chunks.length - 1; i >= 0; i--) {
      const c = chunks[i]!;
      c.age += dt;
      if (c.age > 5) { chunks.splice(i, 1); continue; }
      if (c.p.y > 0.02 || c.v.y > 0) {
        c.v.y -= dt * 14;
        c.p.addScaledVector(c.v, dt);
        c.r.x += c.spin.x * dt; c.r.y += c.spin.y * dt; c.r.z += c.spin.z * dt;
        if (c.p.y < 0.02) { c.p.y = 0.02; c.v.y *= -0.25; c.v.x *= 0.4; c.v.z *= 0.4; c.spin.multiplyScalar(0.3); }
      }
      o.position.copy(c.p); o.rotation.copy(c.r);
      o.position.y -= Math.max(0, c.age - 4) * 0.2;
      o.scale.set(c.size, c.size * 0.25, c.size * 0.7);
      o.updateMatrix();
      chunkRef.current!.setMatrixAt(n++, o.matrix);
    }
    chunkRef.current!.count = n;
    if (n) chunkRef.current!.instanceMatrix.needsUpdate = true;

    // Burn marks fade over half a minute.
    n = 0;
    for (let i = scorch.length - 1; i >= 0; i--) {
      const s = scorch[i]!;
      s.age += dt;
      if (s.age > 30) { scorch.splice(i, 1); continue; }
      o.position.copy(s.p); o.rotation.set(-Math.PI / 2, 0, s.turn); o.scale.setScalar(s.size * Math.min(1, s.age * 8 + 0.4));
      o.updateMatrix();
      scorchRef.current!.setMatrixAt(n, o.matrix);
      scorchRef.current!.setColorAt(n++, color.setScalar(0.92 * Math.min(1, (30 - s.age) / 8)));
    }
    scorchRef.current!.count = n;
    if (n) { scorchRef.current!.instanceMatrix.needsUpdate = true; scorchRef.current!.instanceColor!.needsUpdate = true; }
  }, -1.5);

  return (
    <>
      <group ref={group} />
      <instancedMesh ref={scorchRef} args={[undefined, looks.scorch, MAX_SCORCH]} frustumCulled={false} renderOrder={1}><planeGeometry /></instancedMesh>
      <instancedMesh ref={chunkRef} args={[undefined, undefined, MAX_CHUNKS]} frustumCulled={false} castShadow>
        <boxGeometry /><meshStandardMaterial color="#5a1a14" roughness={0.6} metalness={0.5} />
      </instancedMesh>
      <instancedMesh ref={smokeRef} args={[undefined, looks.smoke, MAX_SMOKE]} frustumCulled={false} renderOrder={3}><planeGeometry /></instancedMesh>
      <instancedMesh ref={fireRef} args={[undefined, looks.fire, MAX_FIRE]} frustumCulled={false} renderOrder={4}><planeGeometry /></instancedMesh>
    </>
  );
}
