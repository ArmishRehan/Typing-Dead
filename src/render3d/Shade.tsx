import { useFrame } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useGame } from '../game/store';
import type { Spot } from './kit';
import { END_Z, HUNTER_Z, START_Z, zombieX } from './shared';

/*
 * Soft dark patches on the ground, for "low" quality by day: it casts no shadows, and in full light anything without one
 * looks as if it floats. (At night nobody misses them.)
 */

/** A dark patch, fading to nothing at its edge. round: how square its corners are, 2 for an ellipse. */
function material(round: number, strength: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -3,
    uniforms: { round: { value: round }, strength: { value: strength } },
    vertexShader: 'varying vec2 at; void main(){ at = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec2 at; uniform float round, strength;
      void main(){ vec2 p = pow(abs(at), vec2(round)); gl_FragColor = vec4(.02, .03, .05, strength * smoothstep(1., .25, p.x + p.y)); }`,
  });
}
const flat = () => new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);

/** Under things that never move: [x, z, turn], each `size` wide and long. */
export function StillShade({ spots, size }: { spots: readonly Spot[]; size: readonly [number, number] }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const shape = useMemo(flat, []), dark = useMemo(() => material(5, 0.62), []);
  useLayoutEffect(() => {
    const o = new THREE.Object3D();
    spots.forEach(([x, z, turn], i) => { o.position.set(x, 0.03, z); o.rotation.y = turn; o.scale.set(size[0], 1, size[1]); o.updateMatrix(); ref.current!.setMatrixAt(i, o.matrix); });
    ref.current!.instanceMatrix.needsUpdate = true;
    ref.current!.computeBoundingSphere();
  }, [spots, size]);
  return <instancedMesh ref={ref} args={[shape, dark, spots.length]} />;
}

const MOST = 32, place = new THREE.Matrix4();

/** Under Rook and everyone on the field, following them. One draw. */
export function MovingShade() {
  const ref = useRef<THREE.InstancedMesh>(null);
  const shape = useMemo(flat, []), dark = useMemo(() => material(2, 0.55), []);
  useFrame(() => {
    const m = ref.current!, { engine } = useGame.getState();
    let n = 0;
    const put = (x: number, z: number, size: number) => { place.makeScale(size, 1, size * 0.8).setPosition(x, 0.034, z); m.setMatrixAt(n++, place); };
    put(0, HUNTER_Z, 1.1);
    for (const z of engine.zombies) {
      if (z.doomed || n >= MOST) continue;
      const at = START_Z + (END_Z - START_Z) * z.p;
      put(zombieX(z.lane, at), at, z.kind.giant ? 1.9 : z.kind.name === 'brute' ? 1.35 : z.kind.still ? 0.9 : 1.05);
    }
    m.count = n;
    m.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh ref={ref} args={[shape, dark, MOST]} frustumCulled={false} />;
}
