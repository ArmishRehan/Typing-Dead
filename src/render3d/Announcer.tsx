import { useGLTF } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { GameEngine } from '../engine/engine';
import { useGame } from '../game/store';
import { live } from '../story/live';
import { aimBone, aimHand, findBones, reachTo, turnAround, type Bones } from './bones';
import { applyMaterials } from './cheap';
import { ROOM } from './scenery/room';
import { nextCrack } from './scenery/StudioGlass';
import { bossSpots, stage, warmUp } from './shared';

/*
 * The Announcer (level 10): the man who read the broadcast, at his desk behind the studio's glass, still reading it. His
 * lips move while he reads and stop between sentences; nothing he says is ever heard. Each word typed cracks the glass
 * (scenery/StudioGlass.tsx) and makes him flinch; the last one breaks it and puts him down behind his desk.
 * One Rocketbox man with a skin of his own (tools/announcer.py), posed once; only his head, jaw and back move in play.
 */

const FILE = '/models/announcer.glb';
/** Where he stands: close enough to the desk to lay both hands on it. */
const AT = new THREE.Vector3(ROOM.seat[0], ROOM.seat[1], ROOM.seat[2] + 0.12 * ROOM.big);
/** The desk's top, and his hips, up from his feet, before he is made larger. */
const DESK = 1.015, HIPS = 0.95;
const FALL = 1.05;
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);

/** The bones that move in play, and how they were posed. */
const MOVING = ['Spine1', 'Neck', 'Head', 'MJaw', 'L_UpperArm', 'R_UpperArm', 'L_Forearm', 'R_Forearm'] as const;

const ARMS = ['L_UpperArm', 'R_UpperArm', 'L_Forearm', 'R_Forearm'] as const;

/** A pair of big studio headphones, round a head at the origin that faces +z, in metres. */
function headphones(): THREE.Group {
  const shell: THREE.BufferGeometry[] = [new THREE.TorusGeometry(0.104, 0.0085, 8, 28, Math.PI).scale(1, 1.14, 2)], pads: THREE.BufferGeometry[] = [];
  for (const s of [-1, 1]) {
    shell.push(new THREE.CylinderGeometry(0.04, 0.045, 0.026, 20).rotateZ(-s * Math.PI / 2).translate(s * 0.101, -0.008, 0));
    pads.push(new THREE.CylinderGeometry(0.044, 0.044, 0.02, 20).rotateZ(Math.PI / 2).translate(s * 0.083, -0.008, 0));
  }
  return new THREE.Group().add(
    new THREE.Mesh(mergeGeometries(shell)!, new THREE.MeshStandardMaterial({ color: '#17191a', roughness: 0.5 })),
    new THREE.Mesh(mergeGeometries(pads)!, new THREE.MeshStandardMaterial({ color: '#3a2a24', roughness: 0.9 })),
  );
}

function useMan() {
  const { scene } = useGLTF(FILE, false, true);
  return useMemo(() => {
    const body = clone(scene), root = new THREE.Group();
    body.scale.setScalar(0.01);   // the model is in centimetres
    root.add(body);
    const bones = findBones(body);
    body.traverse(o => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.frustumCulled = false; mesh.castShadow = true;
      const m = mesh.material as THREE.MeshStandardMaterial;
      m.envMapIntensity = 0.45;
    });
    pose(root, bones);
    // Only what is over the desk is ever seen: his legs are folded away, or they would hang under the studio.
    for (const n of ['L_Thigh', 'R_Thigh']) bones[n]!.scale.setScalar(0.001);
    // Headphones, put on the posed head so they turn with it.
    root.updateMatrixWorld(true);
    const head = bones.Head!, on = headphones(), eyes = new THREE.Vector3(), other = new THREE.Vector3();
    bones.LEye!.getWorldPosition(eyes); bones.REye!.getWorldPosition(other);
    eyes.add(other).multiplyScalar(0.5);
    on.position.set(eyes.x, eyes.y - 0.012, eyes.z - 0.088);
    on.rotation.x = 0.14;
    root.add(on);
    on.updateMatrixWorld(true);
    head.attach(on);
    const rest = new Map(MOVING.map(n => [n, bones[n]!.quaternion.clone()]));
    return { root, bones, rest };
  }, [scene]);
}

/** Standing at the desk, leaning in to the microphone, both hands flat on the script. Posed at the origin, facing +z. */
function pose(root: THREE.Group, b: Bones): void {
  const dir = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).normalize();
  turnAround(b.Spine!, X, 0.1);
  turnAround(b.Spine1!, X, 0.12);
  turnAround(b.Spine2!, X, 0.08);
  turnAround(b.Neck!, X, -0.08);
  turnAround(b.Head!, X, -0.1);
  root.updateMatrixWorld(true);
  for (const [side, s] of [['L', 1], ['R', -1]] as const) {
    reachTo(b[`${side}_UpperArm`]!, b[`${side}_Forearm`]!, b[`${side}_Hand`]!, new THREE.Vector3(s * 0.3, DESK + 0.055, 0.44), dir(s * 0.9, -0.2, -0.6));
    root.updateMatrixWorld(true);
    aimHand(b[`${side}_Hand`]!, dir(-s * 0.2, -0.12, 1), dir(0, -1, 0));
    // Fingers a little apart and bent: gripping, not resting.
    for (let f = 1; f <= 4; f++) aimBone(b[`${side}_Finger${f}`]!, dir(s * (0.16 - f * 0.1) - s * 0.08, 0.1, 1));
    for (let f = 1; f <= 4; f++) aimBone(b[`${side}_Finger${f}1`]!, dir(s * (0.1 - f * 0.07) - s * 0.06, -0.55, 1));
  }
}

const turn = new THREE.Quaternion(), chain = new THREE.Quaternion(), local = new THREE.Vector3(), hips = new THREE.Vector3();

export function Announcer({ engine }: { engine: GameEngine }) {
  const group = useRef<THREE.Group>(null), { root, bones, rest } = useMan();
  const low = useGame(s => s.quality === 'low');
  const state = useRef({ flinch: 0, talk: 1, down: 0, falling: false });
  useEffect(() => applyMaterials(root, low), [root, low]);
  // Ready to draw before the fight, not when it starts.
  const { gl, camera, scene } = useThree(), playing = useGame(s => s.phase === 'playing');
  useEffect(() => { if (playing) warmUp(gl, group.current!, camera, scene); }, [playing, root, gl, camera, scene]);

  useEffect(() => {
    const s = state.current;
    s.falling = false; s.down = 0; s.flinch = 0;
    const stop = engine.on(e => {
      if (e.type !== 'kill' || !e.bullet.zombie.kind.boss) return;
      s.flinch = 1;
      // The last word lands: the glass is gone, and so is he.
      if (engine.bossDown) s.falling = true;
    });
    return () => { stop(); bossSpots.clear(); };
  }, [engine]);

  useFrame((_, rawDt) => {
    const g = group.current!, boss = engine.boss, phase = useGame.getState().phase, s = state.current;
    const inScene = phase === 'scene', shown = inScene ? !!live.boss : !!boss;
    g.visible = shown;
    if (!boss) bossSpots.clear();
    if (!shown) return;
    if (inScene) { s.falling = live.boss === 'fallen'; s.down = s.falling ? 1 : 0; s.flinch = 0; }
    const dt = phase === 'paused' ? 0 : Math.min(rawDt, 0.05), t = stage.time;
    s.flinch = Math.max(0, s.flinch - dt * 2.6);
    if (s.falling) s.down = Math.min(1, s.down + dt / FALL);
    const reading = !s.falling && !(!inScene && engine.bossResting) && !(inScene && live.control === 'dead');
    s.talk += ((reading ? 1 : 0) - s.talk) * Math.min(1, dt * 7);

    // Straight back behind the desk, turning a little. The desk hides him.
    const k = s.down * s.down;
    g.rotation.set(-k * 1.5, 0, k * 0.16);
    hips.set(0, HIPS * ROOM.big, 0);
    g.position.copy(AT).add(hips).sub(hips.applyQuaternion(g.quaternion));
    g.position.y -= k * 0.3;
    if (s.down >= 1) g.visible = false;   // on the floor behind his desk, where nobody sees him

    for (const [n, at] of rest) bones[n]!.quaternion.copy(at);
    // Speech: syllables, in words with short stops between them. Never a steady open and shut.
    const word = Math.sin(t * 2.3) + 0.6 * Math.sin(t * 3.7 + 1) > -0.95 ? 1 : 0.1;
    const open = s.talk * word * Math.min(1, Math.abs(Math.sin(t * 8.2)) * 0.7 + Math.abs(Math.sin(t * 5.3 + 0.6)) * 0.45);
    spin('MJaw', X, open * 0.3 + (s.falling ? 0.2 : 0));
    // The head nods along with the words, and hangs while he is silent. A word that lands throws it back.
    spin('Head', X, Math.sin(t * 1.7) * 0.03 * s.talk + (1 - s.talk) * 0.3 - s.flinch * 0.24);
    spin('Head', Y, Math.sin(t * 0.83) * 0.07 + s.flinch * 0.12);
    spin('Neck', Z, Math.sin(t * 0.61 + 2) * 0.05);
    spin('Spine1', X, Math.sin(t * 1.1) * 0.012 - s.flinch * 0.06);
    // His hands come off the desk and down to his sides.
    if (k > 0) for (const n of ARMS) spin(n, X, k * 0.75);

    if (!boss) return;
    let spot = bossSpots.get(boss.id);
    if (!spot) bossSpots.set(boss.id, spot = { head: new THREE.Vector3(), chest: new THREE.Vector3() });
    spot.head.set(AT.x, AT.y + 1.83 * ROOM.big, AT.z);
    // His words land on the glass, where the next crack will be.
    nextCrack(spot.chest);
  });

  /** Turns a bone about one of his own axes (x to his left, y up, z the way he faces), on top of its pose. */
  function spin(name: (typeof MOVING)[number], axis: THREE.Vector3, angle: number) {
    const bone = bones[name]!;
    chain.identity();
    for (let p = bone.parent; p && p !== root; p = p.parent) chain.premultiply(p.quaternion);
    local.copy(axis).applyQuaternion(chain.invert()).normalize();
    bone.quaternion.premultiply(turn.setFromAxisAngle(local, angle));
  }
  return <group ref={group} visible={false} position={AT} scale={ROOM.big}><primitive object={root} /></group>;
}
