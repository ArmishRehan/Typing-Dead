import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { CONFIG } from '../engine/config';
import type { GameEngine } from '../engine/engine';
import type { Zombie } from '../engine/types';
import { useGame } from '../game/store';
import { bodies, chestOf } from './Zombies';

/** A spit in the air: from the spitter's mouth to the face of the one it lands on, in an arc. */
interface Glob { mesh: THREE.Group; from: Zombie; to: Zombie; t: number }

const TRAIL = 4;
const a = new THREE.Vector3(), b = new THREE.Vector3(), p = new THREE.Vector3();

/** Where a body's mouth is, about: a little below the top of its head. */
function mouth(z: Zombie, out: THREE.Vector3): THREE.Vector3 | null {
  const body = bodies.get(z.id);
  if (!body) return null;
  chestOf(body, out);
  out.y = 1.58 * body.scale;
  out.x = body.root.position.x; out.z = body.root.position.z;
  return out;
}

/** Spitters' spit (level 6): a green glob and a trail of drops, flying for CONFIG.spit.flight. One draw each. */
export function Spit({ engine }: { engine: GameEngine }) {
  const group = useRef<THREE.Group>(null);
  const globs = useRef<Glob[]>([]), spare = useRef<THREE.Group[]>([]);
  const parts = useMemo(() => ({
    shape: new THREE.SphereGeometry(1, 10, 8),
    // Bright enough to see against the pale ward from across the room, on any screen.
    material: new THREE.MeshStandardMaterial({ color: '#9cc23a', emissive: '#4f6d12', emissiveIntensity: 0.9, roughness: 0.15 }),
  }), []);

  function make(): THREE.Group {
    const g = new THREE.Group();
    for (let i = 0; i < TRAIL; i++) {
      const m = new THREE.Mesh(parts.shape, parts.material);
      m.scale.setScalar(0.07 * (1 - i / (TRAIL + 1)));
      g.add(m);
    }
    return g;
  }

  useEffect(() => {
    // One out of sight from the start, so its material is ready before the first spit.
    const g = make();
    g.position.y = -60;
    g.traverse(o => { o.frustumCulled = false; });
    group.current!.add(g);
    spare.current.push(g);
    return () => { g.removeFromParent(); spare.current = []; };
  }, []);   // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const stop = engine.on(e => {
      if (e.type !== 'spit') return;
      const mesh = spare.current.pop() ?? make();
      mesh.position.set(0, 0, 0);
      group.current!.add(mesh);
      globs.current.push({ mesh, from: e.zombie, to: e.target, t: 0 });
    });
    return () => {
      stop();
      for (const g of globs.current) { g.mesh.removeFromParent(); spare.current.push(g.mesh); }
      globs.current = [];
    };
  }, [engine]);   // eslint-disable-line react-hooks/exhaustive-deps

  useFrame((_, rawDt) => {
    const dt = useGame.getState().phase === 'paused' ? 0 : Math.min(rawDt, 0.05);
    for (let i = globs.current.length - 1; i >= 0; i--) {
      const g = globs.current[i]!;
      g.t += dt / CONFIG.spit.flight;
      // Its spitter was shot while it flew: the spit is gone with it.
      const gone = g.from.doomed || g.from.spit?.stage !== 'fly' || g.t >= 1;
      if (gone || !mouth(g.from, a) || !mouth(g.to, b)) {
        g.mesh.removeFromParent();
        spare.current.push(g.mesh);
        globs.current.splice(i, 1);
        continue;
      }
      b.y += 0.12;
      const lift = Math.max(0.5, a.distanceTo(b) * 0.18);
      g.mesh.children.forEach((m, k) => {
        const t = Math.max(0, g.t - k * 0.06);
        p.lerpVectors(a, b, t);
        p.y += Math.sin(t * Math.PI) * lift;
        m.position.copy(p);
      });
    }
  }, -1);

  return <group ref={group} />;
}
