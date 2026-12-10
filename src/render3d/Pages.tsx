import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { GameEngine } from '../engine/engine';
import { useGame } from '../game/store';
import { END_Z, stage, START_Z, zombieX } from './shared';
import { applyMaterials } from './cheap';

/** Journal pages on the field by zombie id. Read by the word tags. */
export const pages = new Map<number, THREE.Object3D>();

/** Journal pages: a sheet of paper nailed to a stake, flapping in the wind, until its word is typed. */
export function Pages({ engine }: { engine: GameEngine }) {
  const group = useRef<THREE.Group>(null);
  const parts = useMemo(() => {
    const sheet = new THREE.PlaneGeometry(0.36, 0.46, 3, 1);
    sheet.translate(0.2, 0, 0);   // hinged on the nail at its left edge
    return {
      sheet,
      stake: new THREE.BoxGeometry(0.06, 1.15, 0.06),
      // A little light of its own, so it reads in the dark among the dead.
      paper: new THREE.MeshStandardMaterial({ color: '#e9e1c9', emissive: '#5c5544', roughness: 0.95, side: THREE.DoubleSide }),
      wood: new THREE.MeshStandardMaterial({ color: '#4d3c2c', roughness: 0.9 }),
    };
  }, []);

  function make(): THREE.Group {
    const g = new THREE.Group(), stake = new THREE.Mesh(parts.stake, parts.wood), sheet = new THREE.Mesh(parts.sheet, parts.paper);
    stake.position.y = 0.5; stake.rotation.z = 0.06;
    sheet.position.set(0.02, 0.86, 0.04); sheet.name = 'sheet';
    stake.castShadow = sheet.castShadow = true;
    g.add(stake, sheet);
    // In the quality's materials, like the spare warmed up below: otherwise on "low" the first page would build new shaders.
    applyMaterials(g, useGame.getState().quality === 'low');
    return g;
  }

  useEffect(() => {
    // One spare out of sight, so its materials are ready before a page first appears.
    const spare = make();
    spare.position.y = -60;
    spare.traverse(o => { o.frustumCulled = false; });
    group.current!.add(spare);
    return () => { spare.removeFromParent(); };
  }, []);

  useEffect(() => {
    const stop = engine.on(e => {
      if (e.type !== 'kill' || !e.bullet.zombie.kind.pickup) return;
      pages.get(e.bullet.zombie.id)?.removeFromParent();
      pages.delete(e.bullet.zombie.id);
    });
    return () => {
      stop();
      for (const p of pages.values()) p.removeFromParent();
      pages.clear();
    };
  }, [engine]);

  useFrame(() => {
    if (useGame.getState().phase === 'paused') return;
    const target = engine.target;
    for (const z of engine.zombies) {
      if (!z.kind.pickup) continue;
      let p = pages.get(z.id);
      if (!p) { p = make(); group.current!.add(p); pages.set(z.id, p); }
      const pz = START_Z + (END_Z - START_Z) * z.p;
      p.position.set(zombieX(z.lane, pz), 0, pz);
      p.rotation.y = Math.atan2(-p.position.x, 1 - pz);
      const sheet = p.getObjectByName('sheet')!, t = stage.time + z.id;
      sheet.rotation.y = -0.35 + Math.sin(t * 2.6) * 0.3 + Math.sin(t * 6.1) * 0.08;
      sheet.rotation.z = Math.sin(t * 1.7) * 0.05;
      if (z === target) { stage.aim.copy(p.position).setY(0.85); stage.hasAim = true; }
    }
  }, -1.5);

  return <group ref={group} />;
}
