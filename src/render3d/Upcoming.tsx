import { createPortal, useThree } from '@react-three/fiber';
import { startTransition, Suspense, useEffect, useMemo, useState } from 'react';
import * as THREE from 'three';
import { useGame } from '../game/store';
import { nextScene, sceneById } from '../story';
import { applyMaterials } from './cheap';
import { sceneScenery } from './scenery';
import { buildAll, everyBody } from './shared';

/** Seconds into a scene before the next place is begun, so the scene's own start is never held up. */
const AFTER = 1.5;

/** The scene of an ending that is set somewhere else and comes next, if any. */
function upcoming(s: { phase: string; scene: { id: string } | null; choices: Readonly<Record<string, { pick: string }>> }): string {
  if (s.phase !== 'scene') return '';
  const now = sceneById(s.scene?.id);
  let next = nextScene(now, s.choices);
  while (next && now && next.scenery === now.scenery && next.light === now.light) next = nextScene(next, s.choices);
  return next?.loads ? next.id : '';
}

/** Gets a place's shaders and pictures onto the graphics card a little at a time, while the story goes on elsewhere. */
function Prepare({ room }: { room: THREE.Scene }) {
  const gl = useThree(s => s.gl), camera = useThree(s => s.camera), main = useThree(s => s.scene);
  useEffect(() => {
    let timer = 0;
    applyMaterials(room, useGame.getState().quality === 'low');
    void buildAll(gl, room, camera);
    // The people, Rook and everything else that is not the place go along to the next place, where its lights ask for shaders of their own.
    const people: THREE.Object3D[] = [...everyBody], lights = (o: THREE.Object3D) => { let any = false; o.traverse(c => { any ||= !!(c as THREE.Light).isLight; }); return any; };
    const add = (o: THREE.Object3D) => {
      if (o.name === 'place' || (o as THREE.Light).isLight || everyBody.has(o)) return;
      if (lights(o)) o.children.forEach(add); else people.push(o);
    };
    main.children.forEach(add);
    const pictures = new Set<THREE.Texture>();
    room.traverse(o => {
      for (const m of [(o as THREE.Mesh).material ?? []].flat()) for (const v of Object.values(m)) if (v instanceof THREE.Texture && v.image) pictures.add(v);
    });
    // Once more, last, for what only took its final form after a few frames (tinted copies of one shape).
    const jobs = [...people.map(p => () => void buildAll(gl, p, camera, room)), ...[...pictures].map(p => () => gl.initTexture(p)), () => void buildAll(gl, room, camera)];
    const step = () => { jobs.shift()?.(); if (jobs.length) timer = window.setTimeout(step, 60); };
    timer = window.setTimeout(step, 300);
    return () => clearTimeout(timer);
  }, [gl, camera, main, room]);
  return null;
}

/**
 * The place an ending goes to next, built out of sight while the scene before it plays, with the lights it will have: by
 * the time the story gets there its shaders are ready and hardly anything is left to wait for. It stays until the real
 * one is in, which takes the shaders over. lights: the world's own, for that place.
 */
export function Upcoming({ lights }: { lights: (place: ReturnType<typeof sceneScenery>) => React.ReactNode }) {
  const main = useThree(s => s.scene), quality = useGame(s => s.quality);
  const next = useGame(upcoming), ready = useGame(s => s.sceneryReady), here = useGame(s => s.phase === 'scene' ? s.scene?.id : '');
  const [id, setId] = useState('');
  useEffect(() => {
    // Kept while it is the place being gone to, until that one is ready.
    if (id && id === here && ready !== sceneById(id)!.scenery) return;
    if (id === next) return;
    const timer = setTimeout(() => startTransition(() => setId(next)), next ? AFTER * 1000 : 0);
    return () => clearTimeout(timer);
  }, [id, next, here, ready]);
  const place = id ? sceneScenery(sceneById(id)!) : null;
  const room = useMemo(() => new THREE.Scene(), [id]);   // eslint-disable-line react-hooks/exhaustive-deps
  if (!place) return null;
  room.fog = new THREE.FogExp2(place.fog, place.day?.density ?? 0.046);
  room.environment = main.environment; room.background = null;
  return createPortal(
    <Suspense fallback={null}>
      {lights(place)}
      <place.build quality={quality} />
      <Prepare room={room} />
    </Suspense>, room, undefined) as React.ReactNode;
}
