import { useGLTF } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { mergeRigidShadows, mergeShadows } from './speed';
import { inMenus, useGame } from '../game/store';
import { aimHand, findBones, reachTo, turnAround } from './bones';
import { copyBody, slim } from './slim';
import { damp, HUNTER_Z, rand, stage } from './shared';
import { muzzleFlash } from './textures';
import { live } from '../story/live';
import { turned } from './lookBack';

/* All points below are in the hunter's own space: he faces +Z, his right is -X. */
const GRIP = new THREE.Vector3(-0.3, -0.035, 0), FOREND = new THREE.Vector3(0.05, -0.03, 0), MUZZLE = new THREE.Vector3(0.62, 0.02, 0);
const UP = new THREE.Vector3(0, 1, 0);
const p = new THREE.Vector3(), q = new THREE.Vector3(), r = new THREE.Vector3(), right = new THREE.Vector3(), forward = new THREE.Vector3();

interface Shell { mesh: THREE.Mesh; v: THREE.Vector3; life: number }

export function Hunter() {
  const file = useGLTF('/models/hunter.glb', false, true), gun = useGLTF('/models/rifle.glb', false, true);
  const body = useMemo(() => ({ scene: copyBody(slim(file.scene, true)) }), [file]);
  const root = useRef<THREE.Group>(null), rifle = useRef<THREE.Group>(null), flash = useRef<THREE.Mesh>(null);
  const shells = useRef<Shell[]>([]);
  const shellGroup = useRef<THREE.Group>(null);
  const state = useRef({ yaw: 0, pitch: 0, lastRecoil: 0 });
  const flashMap = useMemo(muzzleFlash, []);
  const bones = useMemo(() => findBones(body.scene), [body]);
  const rest = useMemo(() => Object.entries(bones).map(([, b]) => [b, b.quaternion.clone()] as const), [bones]);

  useEffect(() => {
    body.scene.traverse(o => {
      const m = o as THREE.Mesh;
      if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; }
    });
    mergeShadows(body.scene);
    gun.scene.traverse(o => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.castShadow = true;
      if (m.name.includes('bullet')) m.visible = false;
    });
    mergeRigidShadows(gun.scene);
  }, [body, gun]);

  useEffect(() => {
    // Made in advance, out of sight.
    const shape = new THREE.CylinderGeometry(0.006, 0.006, 0.05, 8);
    const metal = new THREE.MeshStandardMaterial({ color: '#c08a3a', metalness: 1, roughness: 0.3 });
    for (let i = 0; i < 6; i++) {
      const mesh = new THREE.Mesh(shape, metal);
      mesh.position.y = -60;
      shellGroup.current!.add(mesh);
      shells.current.push({ mesh, v: new THREE.Vector3(), life: 0 });
    }
    const group = shellGroup.current!;
    return () => { group.clear(); shells.current = []; };
  }, []);

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05), s = state.current, g = root.current!;
    const { view, phase } = useGame.getState();
    // Story scenes can lower the rifle like the menu does, or leave Rook out of the shot.
    const scene = phase === 'scene';
    const menu = inMenus(phase) || (scene && live.rook === 'rest');
    g.visible = !(scene && live.rook === 'hidden');

    // Turn towards the target.
    const dx = stage.aim.x, dz = HUNTER_Z - stage.aim.z, dy = stage.aim.y - 1.42;
    const wantYaw = menu ? 0.35 : Math.atan2(-dx, dz), wantPitch = menu ? -0.32 : Math.atan2(dy, Math.hypot(dx, dz));
    s.yaw += (wantYaw - s.yaw) * damp(13, dt);
    s.pitch += (wantPitch - s.pitch) * damp(13, dt);
    g.rotation.y = Math.PI + s.yaw;
    const breath = Math.sin(stage.time * 1.7) * 0.006;

    // Rifle against the right shoulder.
    const gunObj = rifle.current!;
    const kick = stage.recoil;
    gunObj.position.set(menu ? -0.1 : -0.155, (menu ? 1.22 : 1.435) + breath + kick * 0.025, (menu ? 0.42 : 0.56) - kick * 0.09);
    gunObj.rotation.set(0, -Math.PI / 2, s.pitch + kick * 0.11, 'YXZ');
    if (menu) gunObj.rotation.set(0, -Math.PI / 2 - 0.5, -0.35, 'YXZ');

    // Body: start from the rest pose, then turn the chest and bring the hands to the rifle.
    for (const [b, rot] of rest) b.quaternion.copy(rot);
    g.updateMatrixWorld(true);
    right.set(-1, 0, 0).transformDirection(g.matrixWorld);
    forward.set(0, 0, 1).transformDirection(g.matrixWorld);
    turnAround(bones.Spine!, UP, -0.28); bones.Spine!.updateMatrixWorld(true);
    turnAround(bones.Spine1!, UP, -0.28); bones.Spine1!.updateMatrixWorld(true);
    turnAround(bones.Spine2!, right, -0.06 - s.pitch * 0.4); bones.Spine2!.updateMatrixWorld(true);
    turnAround(bones.Neck!, UP, 0.28); bones.Neck!.updateMatrixWorld(true);
    turnAround(bones.Head!, UP, 0.28); turnAround(bones.Head!, right, -0.1);
    turnAround(bones.L_Clavicle!, UP, -0.25); bones.L_Clavicle!.updateMatrixWorld(true);
    turnAround(bones.L_Thigh!, right, 0.18); turnAround(bones.R_Thigh!, right, -0.1);
    // Seen over the shoulder after a shot behind (level 7), Rook keeps a head.
    // A shot with no camera of its own is seen through Rook's eyes: his head would be drawn round the picture.
    const hide = scene ? live.eyes : view === 'first' && !menu && phase !== 'over' && !turned(useGame.getState().engine.lookBack);
    bones.Head!.scale.setScalar(hide ? 0.001 : 1);

    const m = gunObj.matrixWorld;
    for (const side of ['R', 'L'] as const) {
      const isRight = side === 'R';
      // Wrists sit behind and below the point the palm touches.
      p.copy(isRight ? GRIP : FOREND).applyMatrix4(m);
      p.addScaledVector(forward, -0.075).addScaledVector(UP, isRight ? -0.02 : -0.035).addScaledVector(right, isRight ? 0.025 : 0.03);
      q.copy(UP).multiplyScalar(-1).addScaledVector(right, isRight ? 0.55 : -0.5);
      const upper = bones[side + '_UpperArm']!, fore = bones[side + '_Forearm']!, hand = bones[side + '_Hand']!;
      reachTo(upper, fore, hand, p, q);
      upper.updateMatrixWorld(true);
      if (isRight) { q.copy(forward).addScaledVector(UP, -0.25); r.copy(right).multiplyScalar(-1).addScaledVector(UP, 0.15); }
      else { q.copy(forward).addScaledVector(right, 0.35).addScaledVector(UP, 0.1); r.copy(UP).addScaledVector(right, 0.35); }
      aimHand(hand, q, r);
      for (let f = 1; f <= 4; f++) for (const joint of ['', '1', '2']) {
        const bone = bones[`${side}_Finger${f}${joint}`];
        if (bone) bone.rotateZ((joint === '' ? 0.5 : 0.75) * (isRight && f === 1 ? 0.5 : 1));
      }
    }
    g.updateMatrixWorld(true);
    stage.muzzle.copy(MUZZLE).applyMatrix4(m);

    // Muzzle flash and spent shell.
    const fl = flash.current!;
    fl.scale.setScalar(stage.flash > 0.02 ? 0.25 + stage.flash * 0.5 : 0.0001);
    if (kick > 0.9 && s.lastRecoil <= 0.9) {
      fl.rotation.x = Math.random() * 6;
      ejectShell(m);
    }
    s.lastRecoil = kick;
    for (const sh of shells.current) {
      if (sh.life <= 0) continue;
      sh.life -= dt;
      sh.v.y -= 9.8 * dt;
      sh.mesh.position.addScaledVector(sh.v, dt);
      sh.mesh.rotation.x += dt * 14; sh.mesh.rotation.z += dt * 9;
      if (sh.mesh.position.y < 0.02) { sh.mesh.position.y = 0.02; sh.v.set(sh.v.x * 0.4, Math.abs(sh.v.y) * 0.25, sh.v.z * 0.4); }
      if (sh.life <= 0) sh.mesh.visible = false;
    }
  }, -1);

  function ejectShell(m: THREE.Matrix4) {
    const sh = shells.current.find(x => x.life <= 0);
    if (!sh) return;
    sh.mesh.visible = true;
    sh.mesh.position.set(-0.15, 0.06, 0).applyMatrix4(m);
    sh.v.copy(right).multiplyScalar(rand(1.3, 2)).addScaledVector(UP, rand(1.5, 2.3));
    sh.life = 2;
  }

  return (
    <>
      <group ref={root} position={[0, 0, HUNTER_Z]}>
        <primitive object={body.scene} scale={0.01} />
        <group ref={rifle}>
          <primitive object={gun.scene} />
          <mesh ref={flash} position={MUZZLE} rotation-y={Math.PI / 2}>
            <planeGeometry />
            <meshBasicMaterial map={flashMap} transparent blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} color={[2.2, 1.8, 1.3]} toneMapped={false} fog={false} />
          </mesh>
        </group>
      </group>
      <group ref={shellGroup} />
    </>
  );
}
