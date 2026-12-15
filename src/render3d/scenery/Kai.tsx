import { useFrame } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { useGame } from '../../game/store';
import { live } from '../../story/live';
import { aimBone, turnWorld, type Bones } from '../bones';
import { applyMaterials } from '../cheap';
import { stage } from '../shared';

/*
 * Kai, turned, in his relay station (level 9): the first time he is seen. He stands at the window that faces the tower,
 * then looks round at Rook. Only there while a scene shows him (Shot.kai). He was put together from two Rocketbox
 * people, a body and a head, so he has two skeletons, which are always posed the same.
 */

const turned = (x: number, y: number, z: number) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z));
const dir = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).normalize();

/** Every bone's rotation in one pose. Posed with Kai standing at the origin, facing +z. */
function pose(bones: Bones, rest: Map<string, THREE.Quaternion>, look: 'window' | 'turned' | 'gone'): Map<string, THREE.Quaternion> {
  for (const [n, q] of rest) bones[n]!.quaternion.copy(q);
  const turn = (n: string, x: number, y: number, z: number) => turnWorld(bones[n]!, turned(x, y, z));
  const aim = (n: string, x: number, y: number, z: number) => aimBone(bones[n]!, dir(x, y, z));
  turn('Spine1', 0.14, 0, 0.03);
  turn('Spine2', 0.14, 0.04, 0.03);
  if (look === 'window') {
    turn('Neck', 0.04, 0.02, 0.08);
    turn('Head', -0.1, 0.05, 0.14);
    // One hand out, on the desk; the other hanging.
    aim('L_UpperArm', 0.3, -1, 0.42); aim('L_Forearm', 0, -0.62, 1); aim('L_Hand', 0, -0.35, 1);
    aim('R_UpperArm', -0.2, -1, 0.04); aim('R_Forearm', -0.02, -1, 0.34); aim('R_Hand', 0.02, -1, 0.2);
  } else if (look === 'gone') {
    // Where he stood all week, gone still: head down, both arms hanging.
    turn('Neck', 0.3, 0, 0.03);
    turn('Head', 0.42, 0.02, 0.05);
    aim('L_UpperArm', 0.16, -1, 0.1); aim('L_Forearm', 0.01, -1, 0.14); aim('L_Hand', 0, -1, 0.08);
    aim('R_UpperArm', -0.16, -1, 0.06); aim('R_Forearm', -0.01, -1, 0.14); aim('R_Hand', 0, -1, 0.08);
  } else {
    turn('Neck', 0.02, 0.06, 0.1);
    turn('Head', -0.08, 0.12, 0.16);
    aim('L_UpperArm', 0.2, -1, 0.06); aim('L_Forearm', 0.02, -1, 0.4); aim('L_Hand', 0, -1, 0.25);
    aim('R_UpperArm', -0.2, -1, 0.02); aim('R_Forearm', -0.03, -1, 0.3); aim('R_Hand', 0, -1, 0.2);
  }
  aim('L_Thigh', 0.1, -1, 0.1); aim('L_Calf', 0.03, -1, -0.1);
  return new Map([...rest.keys()].map(n => [n, bones[n]!.quaternion.clone()]));
}

const PLACES = {
  window: { at: [-18.35, 0.05, 6.98], yaw: Math.PI - 0.08 },
  turned: { at: [-18.3, 0.05, 7.05], yaw: 0.72 },
} as const;

/** When his head goes down, in the shot that shows it, and how long it takes: seconds. */
const GOES = { at: 3.2, over: 3 };

function useKai() {
  const { scene } = useGLTF('/models/kai.glb', false, true);
  return useMemo(() => {
    const body = clone(scene);
    body.position.set(0, 0, 0);
    const skeletons = ['kai_bodyroot', 'kai_headroot'].map(n => {
      const bones: Bones = {};
      // Both skeletons use the same bone names, so the loader numbers the second one's: the file's own name is kept in userData.
      body.getObjectByName(n)!.traverse(o => {
        const name = String(o.userData.name ?? o.name);
        if (/^Bip01/.test(name)) bones[name.replace(/^Bip01[ _]?/, '').replaceAll(' ', '_') || 'root'] = o;
      });
      const rest = new Map(Object.entries(bones).map(([k, o]) => [k, o.quaternion.clone()]));
      return { bones, poses: { window: pose(bones, rest, 'window'), turned: pose(bones, rest, 'turned'), gone: pose(bones, rest, 'gone') } };
    });
    body.traverse(o => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = true;
      const m = mesh.material as THREE.MeshStandardMaterial;
      m.envMapIntensity = 0.45;   // the sky's light does not stop at a roof by itself
      // His hair is part painted on the head, part cards: both matt and as dark as each other, or it reads as a cap.
      if (m.name === 'head') m.roughness = 0.95;
      if (m.name === 'neck') m.color.set('#68715f');
      if (m.name === 'hair') {
        m.color.setScalar(0.8);
        // Hair cards are lit by the way the hair faces, whichever side of the card is seen.
        m.onBeforeCompile = s => {
          s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>',
            THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'));
        };
        m.customProgramCacheKey = () => 'kai-hair';
      }
    });
    return { body, skeletons };
  }, [scene]);
}

const sway = new THREE.Quaternion(), axis = new THREE.Vector3();

export function Kai() {
  const group = useRef<THREE.Group>(null);
  const { body, skeletons } = useKai();
  const low = useGame(s => s.quality === 'low');
  useEffect(() => applyMaterials(body, low), [body, low]);
  useFrame(() => {
    const g = group.current!, show = useGame.getState().phase === 'scene' ? live.kai : null;
    g.visible = !!show;
    if (!show) return;
    // How far he has gone still: over a few seconds, as the sun comes in, in the shot where it happens.
    const gone = show === 'gone' ? 1 : show === 'still' ? Math.min(1, Math.max(0, (live.local - GOES.at) / GOES.over)) : 0, down = gone * gone * (3 - 2 * gone);
    const look = show === 'turned' ? 'turned' : 'window', place = PLACES[look], t = stage.time;
    g.position.set(place.at[0], place.at[1], place.at[2]);
    g.rotation.y = place.yaw;
    for (const { bones, poses } of skeletons) {
      for (const [n, q] of poses[look]) bones[n]!.quaternion.copy(q);
      if (down) for (const [n, q] of poses.gone) bones[n]!.quaternion.slerp(q, down);
      // He sways a little, and his head slowly tips and comes back.
      const move = (n: string, x: number, z: number) => {
        axis.set(x, 0, z); const a = axis.length(); if (a < 1e-5) return;
        bones[n]!.quaternion.multiply(sway.setFromAxisAngle(axis.divideScalar(a), a));
      };
      move('Spine1', 0, Math.sin(t * 0.9) * 0.018 * (1 - down));
      move('Head', 0, Math.sin(t * 0.55 + 1) * 0.05 * (1 - down));
    }
  });
  return <group ref={group} visible={false}><primitive object={body} /></group>;
}
