import { useGLTF } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useGame } from '../game/store';
import { live } from '../story/live';
import { aimBone, aimHand, reachTo, turnAround, type Bones } from './bones';
import { applyMaterials } from './cheap';
import { stage } from './shared';
import { copyBody, slim } from './slim';

/*
 * Theo in his own clothes, a blue jumper and jeans, only in level 10's endings (Shot.theo). In the school play he wore
 * the tree costume (Zombies.tsx). He holds the handset he talked to Kai on.
 */

/** A third-grader, beside Rook: the model is a bigger boy, so he is made smaller, his head not as much. */
const SIZE = 0.0088, HEAD = 1.07;
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0);
const v = new THREE.Vector3(), w = new THREE.Vector3(), elbow = new THREE.Vector3(), side = new THREE.Vector3(), ahead = new THREE.Vector3();

export function Theo() {
  const { scene } = useGLTF('/models/theo.glb', false, true);
  const group = useRef<THREE.Group>(null), radio = useRef<THREE.Group>(null);
  const low = useGame(s => s.quality === 'low');
  const { body, bones, rest } = useMemo(() => {
    const body = copyBody(slim(scene, true)), bones: Bones = {};
    body.traverse(o => {
      if (o.name.startsWith('Bip02')) bones[o.name.replace(/^Bip02_?/, '') || 'root'] = o;
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.frustumCulled = false; m.castShadow = m.receiveShadow = true;
      (m.material as THREE.MeshStandardMaterial).envMapIntensity = 0.6;
    });
    body.scale.setScalar(SIZE);
    return { body, bones, rest: Object.values(bones).map(b => [b, b.quaternion.clone()] as const) };
  }, [scene]);
  useEffect(() => applyMaterials(body, low), [body, low]);

  useFrame(() => {
    const g = group.current!, show = useGame.getState().phase === 'scene' ? live.theo : null;
    g.visible = !!show;
    if (!show) return;
    const t = stage.time, [x, z, facing] = show.at;
    g.position.set(x, 0, z); g.rotation.y = facing;
    for (const [b, q] of rest) b.quaternion.copy(q);
    bones.Head!.scale.setScalar(HEAD);
    side.copy(X).applyAxisAngle(Y, facing); ahead.set(0, 0, 1).applyAxisAngle(Y, facing);
    const to = (bone: string, k: number, down: number, front: number) =>
      aimBone(bones[bone]!, v.copy(side).multiplyScalar(k).addScaledVector(Y, down).addScaledVector(ahead, front).normalize());
    // His weight on one leg, breathing.
    turnAround(bones.Spine1!, side, 0.05 + Math.sin(t * 1.9) * 0.008);
    to('L_Thigh', 0.09, -1, 0.06); to('L_Calf', 0.02, -1, -0.04);
    to('R_Thigh', -0.1, -1, 0); to('R_Calf', -0.02, -1, -0.06);
    to('L_UpperArm', 0.16, -1, 0.02); to('L_Forearm', 0.04, -1, 0.22); to('L_Hand', 0, -1, 0.15);
    // The handset in his right hand: at his mouth, or held in front of him.
    const down = show.pose === 'radio' ? 0 : show.pose === 'booth' ? 1 : Math.min(1, Math.max(0, (live.local - 1.2) / 1));
    const k = down * down * (3 - 2 * down);
    // Looks up at whoever he talks to; down at the set while he turns it off, then up again.
    const looking = show.pose === 'off' ? k * 0.5 * (1 - Math.min(1, Math.max(0, (live.local - 3.6) / 1.2))) : show.pose === 'booth' ? -0.16 : 0;
    turnAround(bones.Head!, side, looking);
    turnAround(bones.Head!, Y, Math.sin(t * 0.5) * 0.04);
    g.updateMatrixWorld(true);
    bones.Head!.getWorldPosition(w);
    w.addScaledVector(side, -0.1 - k * 0.02).addScaledVector(ahead, 0.17 + k * 0.05).addScaledVector(Y, -0.03 - k * 0.33);
    elbow.copy(side).multiplyScalar(-0.6).addScaledVector(Y, -1);
    reachTo(bones.R_UpperArm!, bones.R_Forearm!, bones.R_Hand!, w, elbow);
    aimHand(bones.R_Hand!, v.copy(Y).multiplyScalar(0.9).addScaledVector(ahead, 0.5 + k * 0.4).addScaledVector(side, 0.25), elbow.copy(side).addScaledVector(ahead, 0.25));
    for (let f = 1; f <= 4; f++) for (const joint of ['', '1', '2']) bones[`R_Finger${f}${joint}`]?.rotateZ(joint === '' ? 0.6 : 0.75);
    // The set follows the hand, upright, a little in from the palm.
    bones.R_Hand!.updateMatrixWorld(true);
    bones.R_Hand!.getWorldPosition(v);
    g.worldToLocal(v);
    radio.current!.position.set(v.x + 0.025, v.y + 0.055, v.z + 0.035);
    radio.current!.rotation.set(0.25 + k * 0.35, 0.15, 0);
  });
  return (
    <group ref={group} visible={false}>
      <primitive object={body} />
      <group ref={radio}>
        <mesh castShadow><boxGeometry args={[0.052, 0.125, 0.032]} /><meshStandardMaterial color="#c9a233" roughness={0.55} /></mesh>
        <mesh position={[0, 0.012, 0.017]}><boxGeometry args={[0.038, 0.05, 0.003]} /><meshStandardMaterial color="#23241f" roughness={0.7} /></mesh>
        <mesh position={[0.016, 0.115, 0]}><cylinderGeometry args={[0.004, 0.005, 0.11, 8]} /><meshStandardMaterial color="#1d1f1e" roughness={0.6} /></mesh>
      </group>
    </group>
  );
}
