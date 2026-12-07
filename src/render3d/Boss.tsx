import { useGLTF } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { GameEngine } from '../engine/engine';
import { useGame } from '../game/store';
import { levelById } from '../levels';
import { levelOfScene } from '../story';
import { live } from '../story/live';
import { applyMaterials } from './cheap';
import { HALL } from './scenery/Hall';
import { stage, warmUp } from './shared';
import { bake, conducting, PEOPLE_FILES, singing } from './people';

/** Where the boss's words are pinned, by its zombie id: above its head, and where the word-bullets land. Read by the word tags. */
export const bossSpots = new Map<number, { head: THREE.Vector3; chest: THREE.Vector3 }>();

/**
 * Draws the level's boss, by its look. Only the Choir so far; the Announcer (level 10) adds its own look here.
 * In a story scene of a level with a boss, it is there too, shown when the shot asks for it (Shot.boss).
 */
export function Boss({ engine }: { engine: GameEngine }) {
  const inScene = useGame(s => s.phase === 'scene' ? levelById(levelOfScene(s.scene?.id))?.boss?.look : undefined);
  return (engine.plan.boss?.look ?? inScene) === 'choir' ? <Choir engine={engine} /> : null;
}

/** The woman's body. Ms Rowe wears a dark concert dress; the parents wear the choir's maroon robes. */
const WOMAN = 2;
const ROBE = '#5a1a22', DRESS = '#16141a';
/**
 * Ms Rowe in front, the parents in two rows behind: [x, z, body]. Their order is the order they fall in, a phase at a time.
 * Nobody stands right behind her: from the hall their arms would look like hers, beside her raised ones.
 */
const ROWE: [number, number, number] = [0, HALL.stageFront - 1.1, WOMAN];
const PARENTS: [number, number, number][] = [
  [-3.8, -22.6, 0], [3.8, -22.6, 3], [-1.6, -22.8, 1], [2.6, -21.6, 2], [-2.6, -21.6, 3], [1.6, -22.8, 0],
];
const FALL = 0.9;

interface Singer { root: THREE.Group; down: number; falling: boolean; lead: boolean; phase: number }

/**
 * The Choir (level 5): Ms Rowe and the parent choir on the stage, singing one phrase together, swaying as one.
 * Each phase won brings some of the parents down; the last word brings down the rest, and Ms Rowe.
 * They are the real models, posed once and baked (render3d/people.ts), and only sway as a whole: a pose can never warp,
 * and eight of them cost less than a few walking infected. The stage light lights them from the front.
 */
function Choir({ engine }: { engine: GameEngine }) {
  const models = useGLTF(PEOPLE_FILES, false, true);
  const group = useRef<THREE.Group>(null);
  const flinch = useRef(0);
  // A new list comes back on every render: baking is slow, so it is done again only if a model itself changes.
  const scenes = models.map(m => m.scene);
  const singers = useMemo(() => [ROWE, ...PARENTS].map(([x, z, type], i) => make(scenes[type]!, x, z, i === 0, i)), scenes);   // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const g = group.current!;
    for (const s of singers) g.add(s.root);
    return () => { for (const s of singers) s.root.removeFromParent(); };
  }, [singers]);
  // Ready to draw before the fight, not when it starts: once the level is under way, with its own lights.
  const { gl, camera, scene } = useThree(), playing = useGame(s => s.phase === 'playing');
  useEffect(() => { if (playing) warmUp(gl, group.current!, camera, scene); }, [playing, singers, gl, camera, scene]);

  useEffect(() => {
    /** How many are down once this many phases are won: a share of the parents each phase, then everyone. */
    const down = (won: number) => {
      const phases = engine.plan.boss?.phases.length ?? 1;
      return won >= phases ? singers.length : Math.round(PARENTS.length / phases * won);
    };
    /** Brings down the first n parents (and Ms Rowe, when it is everyone): falling now, or already lying there. */
    const settle = (n: number, now: boolean) => singers.forEach((s, i) => {
      const goes = n >= singers.length || (i > 0 && i <= n);
      if (goes && !s.falling) { s.falling = true; s.down = now ? 0 : 1; }
      if (!goes) { s.falling = false; s.down = 0; }
    });
    // A fresh game: everyone stands. Coming back from a checkpoint, those who fell in earlier phases are already down.
    settle(down(Math.max(0, engine.bossPhase - 1)), false);
    const stop = engine.on(e => {
      if (e.type === 'boss' && e.first) settle(down(e.phase - 1), false);
      if (e.type === 'kill' && e.bullet.zombie.kind.boss) flinch.current = 1;
      if (e.type === 'bossHurt') settle(down(e.phase), true);
    });
    return () => { stop(); bossSpots.clear(); };
  }, [engine, singers]);

  useFrame((_, rawDt) => {
    const g = group.current!, boss = engine.boss, phase = useGame.getState().phase;
    // In a story scene, the Choir stands on the stage singing before the fight, or lies there after it.
    const shown = phase === 'scene' ? !!live.boss : !!boss;
    g.visible = shown;
    if (!boss) bossSpots.clear();
    if (!shown) return;
    if (phase === 'scene') for (const s of singers) { s.falling = live.boss === 'fallen'; s.down = s.falling ? 1 : 0; }
    const dt = phase === 'paused' ? 0 : Math.min(rawDt, 0.05), t = stage.time;
    flinch.current = Math.max(0, flinch.current - dt * 3);
    // Everyone sways together, to the same slow beat.
    const sway = Math.sin(t * 2.1) * 0.05, rest = engine.bossResting;
    for (const s of singers) {
      if (s.falling) s.down = Math.min(1, s.down + dt / FALL);
      const k = s.down * s.down;
      // Falling: backwards, a little to one side, onto the stage. Standing: swaying, and flinching at each word that lands.
      s.root.rotation.set(-k * 1.45 - (s.falling ? 0 : flinch.current * 0.1), s.root.rotation.y, s.falling ? k * (s.phase % 2 ? 0.12 : -0.12) : sway * (rest ? 0.3 : 1));
    }
    if (!boss) return;
    let spot = bossSpots.get(boss.id);
    if (!spot) bossSpots.set(boss.id, spot = { head: new THREE.Vector3(), chest: new THREE.Vector3() });
    const lead = singers[0]!.root.position;
    spot.head.set(lead.x, HALL.stageTop + 2.45, lead.z);
    spot.chest.set(lead.x, HALL.stageTop + 1.35, lead.z);
  });

  return <group ref={group} visible={false} />;
}

/** Robes and the dress, lit a little from the front by the stage light: one copy of each material, shared. */
const dressed = new Map<string, THREE.Material>();
function dress(m: THREE.Material, lead: boolean): THREE.Material {
  const key = m.uuid + (lead ? ':lead' : '');
  let out = dressed.get(key);
  if (!out) {
    const c = (m as THREE.MeshStandardMaterial).clone();
    if (m.name === 'body') c.color.set(lead ? DRESS : ROBE);
    // The footlights: enough to see faces and clothes against the bright curtain, not a glow.
    c.emissive.set('#ffe2c4'); c.emissiveMap = c.map; c.emissiveIntensity = m.name === 'body' ? 0.5 : 0.32;
    dressed.set(key, out = c);
  }
  return out;
}

/** One singer, standing on the stage facing the hall: Ms Rowe leading with her arms up, the parents with hands together. */
function make(scene: THREE.Object3D, x: number, z: number, lead: boolean, i: number): Singer {
  // Turned a little toward the middle of the hall, where Rook is.
  const yaw = Math.atan2(-x, 22) * 0.6, scale = lead ? 1 : 0.97 + (i % 3) * 0.03;
  const root = new THREE.Group();
  root.rotation.order = 'YXZ';
  for (const { geometry, material } of bake(scene, yaw, scale, lead ? conducting : singing).parts) {
    const mesh = new THREE.Mesh(geometry, dress(material, lead));
    mesh.castShadow = true;
    root.add(mesh);
  }
  applyMaterials(root, useGame.getState().quality === 'low');
  root.position.set(x, HALL.stageTop, z);
  return { root, down: 0, falling: false, lead, phase: i };
}
