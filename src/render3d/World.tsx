import { useGLTF, useTexture } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CONFIG } from '../engine/config';
import { useGame } from '../game/store';
import { FENCE_Z, seeded, SETTINGS, stage } from './shared';
import { softDot } from './textures';

const FOG = '#16242e';
const tmp = new THREE.Object3D();

function useSurface(name: string, repeatX: number, repeatY: number) {
  const maps = useTexture({
    map: `/textures/${name}_diffuse.webp`, normalMap: `/textures/${name}_nor_gl.webp`, roughnessMap: `/textures/${name}_rough.webp`,
  });
  return useMemo(() => {
    const out: Record<string, THREE.Texture> = {};
    for (const [k, t] of Object.entries(maps)) {
      const copy = t.clone();
      copy.wrapS = copy.wrapT = THREE.RepeatWrapping;
      copy.repeat.set(repeatX, repeatY);
      copy.anisotropy = 4;
      if (k === 'map') copy.colorSpace = THREE.SRGBColorSpace;
      copy.needsUpdate = true;
      out[k] = copy;
    }
    return out as { map: THREE.Texture; normalMap: THREE.Texture; roughnessMap: THREE.Texture };
  }, [maps, repeatX, repeatY]);
}

/* ----- sky ----- */

const skyMaterial = new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false,
  uniforms: { low: { value: new THREE.Color(FOG) } },
  vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: `
    varying vec3 d; uniform vec3 low;
    float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
      return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
    float fbm(vec2 p){ float v = 0., a = .5; for (int i = 0; i < 4; i++) { v += a*n(p); p *= 2.1; a *= .5; } return v; }
    void main(){
      vec3 v = normalize(d);
      vec3 moonDir = normalize(vec3(.34, .36, -1.));
      float m = dot(v, moonDir);
      vec3 col = mix(low, vec3(.008, .016, .03), smoothstep(.0, .5, v.y));
      vec2 p = v.xz / max(v.y + .22, .08);
      float c = smoothstep(.36, .8, fbm(p * 1.5));
      col += vec3(.16, .21, .26) * c * smoothstep(.02, .3, v.y) * (.18 + .95 * pow(max(m, 0.), 10.));
      col += vec3(.5, .6, .68) * pow(max(m, 0.), 90.) * .5;
      float disc = smoothstep(.99875, .9991, m);
      float craters = .78 + .3 * fbm(v.xy * 48.);
      col = mix(col, vec3(1.5, 1.46, 1.3) * craters, disc * (1. - c * .65));
      gl_FragColor = vec4(col, 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});

/** The sky is painted once into a picture. Painting it every frame is too slow for weak graphics chips. */
function Sky({ size }: { size: number }) {
  const { gl, scene } = useThree();
  useEffect(() => {
    const little = new THREE.Scene();
    const dome = new THREE.Mesh(new THREE.SphereGeometry(5, 32, 20), skyMaterial);
    little.add(dome);
    const cube = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType });
    new THREE.CubeCamera(0.1, 20, cube).update(gl, little);
    const pmrem = new THREE.PMREMGenerator(gl);
    const light = pmrem.fromScene(little, 0.02);   // reflections for the rifle and wet ground
    pmrem.dispose(); dome.geometry.dispose();
    scene.environment = light.texture;
    scene.environmentIntensity = 0.9;
    scene.background = cube.texture;
    return () => { scene.environment = scene.background = null; light.dispose(); cube.dispose(); };
  }, [gl, scene, size]);
  useEffect(() => { scene.fog = new THREE.FogExp2(FOG, 0.046); return () => { scene.fog = null; }; }, [scene]);
  return null;
}

/* ----- lights ----- */

function Lights({ shadow, low }: { shadow: number; low: boolean }) {
  const torch = useRef<THREE.SpotLight>(null), lamp = useRef<THREE.PointLight>(null), flash = useRef<THREE.PointLight>(null);
  useFrame(() => {
    const t = torch.current!;
    t.position.copy(stage.muzzle); t.position.y += 0.1; t.position.z -= 0.15;
    t.target.position.lerp(stage.aim, 0.12);
    t.target.updateMatrixWorld();
    // One warm lamp does both jobs: the porch in the menu, the lantern in play. Adding and
    // removing lights would make every material rebuild.
    const menu = useGame.getState().phase === 'menu';
    if (menu) lamp.current!.position.set(2.4, 2.1, 4.3); else lamp.current!.position.set(-1.75, 1.45, FENCE_Z + 0.1);
    lamp.current!.intensity = (menu ? 24 : 9) + Math.sin(stage.time * 9) * 0.7 + Math.sin(stage.time * 23) * 0.5;
    if (flash.current) {
      flash.current.position.copy(stage.muzzle);
      flash.current.intensity = stage.flash * 60;
    } else t.intensity = 9 + stage.flash * 14;
  });
  return (
    <>
      <hemisphereLight args={['#6d8ba3', '#1e1b16', 1.15]} intensity={low ? 6.5 : 1.15} />
      <directionalLight key={shadow} position={[7, 11, -16]} intensity={1.5} color="#a9c7e6" castShadow={shadow > 0}
        shadow-mapSize={[shadow || 1, shadow || 1]} shadow-camera-left={-13} shadow-camera-right={13} shadow-camera-top={12} shadow-camera-bottom={-16}
        shadow-camera-near={1} shadow-camera-far={50} shadow-bias={-0.0006} shadow-normalBias={0.03} />
      <spotLight ref={torch} position={[0, 1.5, -0.6]} angle={0.5} penumbra={0.85} intensity={9} distance={34} decay={0.35} color="#f3f1e6" />
      <pointLight ref={lamp} position={[-1.75, 1.45, FENCE_Z + 0.1]} color="#ff9a4a" distance={12} decay={1.6} />
      {!low && <pointLight ref={flash} color="#ffbe70" distance={16} decay={1.6} intensity={0} />}
      {!low && <directionalLight position={[-3, 6, 10]} intensity={0.85} color="#b4c0c8" />}
    </>
  );
}

/* ----- ground and plants ----- */

function Ground() {
  const maps = useSurface('brown_mud_leaves_01', 22, 22);
  const geometry = useMemo(() => {
    const g = new THREE.PlaneGeometry(90, 90, 70, 70);
    const p = g.attributes.position!;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i);
      const open = Math.min(1, Math.max(0, (Math.abs(x) - 6) / 10));   // flat where zombies walk
      p.setZ(i, (Math.sin(x * 0.5) * Math.cos(y * 0.37) * 0.5 + Math.sin(x * 1.3 + y) * 0.15) * open);
    }
    g.computeVertexNormals();
    return g;
  }, []);
  return (
    <mesh geometry={geometry} rotation-x={-Math.PI / 2} position={[0, 0, -18]} receiveShadow>
      <meshStandardMaterial {...maps} color="#8f8a80" roughness={1} envMapIntensity={0.35} normalScale={[1.3, 1.3]} />
    </mesh>
  );
}

/** Trees stay out of the zombies' way: at the sides, or far behind. */
function forestSpot(r: () => number): [number, number] {
  for (;;) {
    const x = (r() - 0.5) * 56, z = 6 - r() * 44;
    const side = Math.abs(x);
    if (z > -24 ? side > 5.2 + Math.max(0, -z) * 0.3 && (z < 0 || side > 7) : true) return [x, z];
  }
}

function treeGeometry(seed: number): THREE.BufferGeometry {
  const r = seeded(seed), parts: THREE.BufferGeometry[] = [];
  const up = new THREE.Vector3(0, 1, 0);
  const grow = (from: THREE.Vector3, dir: THREE.Vector3, length: number, radius: number, depth: number) => {
    const to = from.clone().addScaledVector(dir, length);
    const sides = depth === 0 ? 9 : depth === 1 ? 6 : 4;
    const g = new THREE.CylinderGeometry(radius * 0.68, radius, length * 1.03, sides, depth === 0 ? 3 : 1, true);
    const uv = g.attributes.uv!;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * Math.max(1, Math.round(radius * 9)), uv.getY(i) * length * 1.3);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, dir));
    g.translate((from.x + to.x) / 2, (from.y + to.y) / 2, (from.z + to.z) / 2);
    parts.push(g);
    if (depth >= 4 || radius < 0.012) return;
    const kids = depth === 0 ? 2 : depth < 3 ? 3 : 2;
    for (let i = 0; i < kids; i++) {
      const spread = depth === 0 ? 0.32 : 0.75;
      const d = dir.clone().add(new THREE.Vector3((r() - 0.5) * 2 * spread, (r() - 0.35) * spread, (r() - 0.5) * 2 * spread)).normalize();
      const start = i === 0 ? to : from.clone().lerp(to, 0.5 + r() * 0.5);
      grow(start, d, length * (depth === 0 ? 0.7 : 0.62 + r() * 0.2), radius * (i === 0 ? 0.66 : 0.45), depth + 1);
    }
  };
  grow(new THREE.Vector3(0, -0.3, 0), new THREE.Vector3((r() - 0.5) * 0.12, 1, (r() - 0.5) * 0.12).normalize(), 3.1 + r() * 1.4, 0.2 + r() * 0.07, 0);
  return mergeGeometries(parts)!;
}

function Trees({ count }: { count: number }) {
  const maps = useSurface('pine_bark', 1, 1);
  const shapes = useMemo(() => [11, 27, 58, 83].map(treeGeometry), []);
  const groups = useMemo(() => {
    const r = seeded(5), out: THREE.Matrix4[][] = shapes.map(() => []);
    for (let i = 0; i < count; i++) {
      const [x, z] = forestSpot(r);
      tmp.position.set(x, 0, z); tmp.rotation.set(0, r() * 6.28, 0); tmp.scale.setScalar(0.85 + r() * 0.75);
      tmp.updateMatrix();
      out[i % shapes.length]!.push(tmp.matrix.clone());
    }
    return out;
  }, [count, shapes]);
  return <>{shapes.map((g, i) => (
    <Instances key={i} geometry={g} matrices={groups[i]!} shadow><meshStandardMaterial {...maps} color="#8d8580" roughness={1} /></Instances>
  ))}</>;
}

function Instances({ geometry, matrices, shadow = false, material, children }: {
  geometry: THREE.BufferGeometry; matrices: THREE.Matrix4[]; shadow?: boolean; material?: THREE.Material; children?: React.ReactNode;
}) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const m = ref.current!;
    matrices.forEach((x, i) => m.setMatrixAt(i, x));
    m.instanceMatrix.needsUpdate = true;
    m.computeBoundingSphere();
  }, [matrices]);
  return <instancedMesh key={matrices.length} ref={ref} args={[geometry, material, matrices.length]} castShadow={shadow} receiveShadow>{children}</instancedMesh>;
}

/** One object out of a model file, with its own placement baked in. */
function useModelPart(file: string, pick = 0) {
  const { scene } = useGLTF(file, false, true);
  return useMemo(() => {
    scene.updateMatrixWorld(true);
    const meshes: THREE.Mesh[] = [];
    scene.traverse(o => { if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh); });
    const mesh = meshes[pick % meshes.length]!;
    // Files are stored with packed numbers, so unpack before moving things.
    const g = new THREE.BufferGeometry();
    for (const [name, attr] of Object.entries(mesh.geometry.attributes)) {
      const out = new Float32Array(attr.count * attr.itemSize);
      for (let i = 0; i < attr.count; i++) for (let k = 0; k < attr.itemSize; k++) out[i * attr.itemSize + k] = attr.getComponent(i, k);
      g.setAttribute(name, new THREE.BufferAttribute(out, attr.itemSize));
    }
    g.setIndex(mesh.geometry.index);
    g.applyMatrix4(mesh.matrixWorld);
    g.computeBoundingBox();
    const b = g.boundingBox!, c = b.getCenter(new THREE.Vector3());
    g.translate(-c.x, -b.min.y, -c.z);
    return { geometry: g, material: mesh.material as THREE.MeshStandardMaterial };
  }, [scene, pick]);
}

function Plants({ ferns, grass }: { ferns: number; grass: number }) {
  const fern = useModelPart('/models/fern.glb', 0), rock = useModelPart('/models/rocks.glb', 1), stump = useModelPart('/models/stump.glb');
  const place = (seed: number, count: number, scale: () => [number, number], spot: (r: () => number) => [number, number], sink = 0) => {
    const r = seeded(seed), [lo, hi] = scale();
    return Array.from({ length: count }, () => {
      const [x, z] = spot(r);
      tmp.position.set(x, sink, z); tmp.rotation.set(0, r() * 6.28, 0); tmp.scale.setScalar(lo + r() * (hi - lo));
      tmp.updateMatrix();
      return tmp.matrix.clone();
    });
  };
  const near = (r: () => number): [number, number] => {
    const z = 3 - r() * 29, side = r() < 0.5 ? -1 : 1;
    return [side * (3.4 + Math.max(0, -z) * 0.16 + r() * 11), z];
  };
  const any = (r: () => number): [number, number] => [(r() - 0.5) * 30, 2 - r() * 28];
  const fernSpots = useMemo(() => place(3, ferns, () => [0.8, 1.7], near), [ferns]);
  const rockSpots = useMemo(() => place(8, 14, () => [0.16, 0.42], near, -0.08), []);
  const stumpSpots = useMemo(() => place(21, 5, () => [0.6, 1], near, -0.1), []);
  const grassSpots = useMemo(() => place(4, grass, () => [0.6, 1.5], any), [grass]);
  const tuft = useMemo(() => {
    const r = seeded(2), v: number[] = [];
    for (let i = 0; i < 7; i++) {
      const a = r() * 6.28, d = r() * 0.1, x = Math.cos(a) * d, z = Math.sin(a) * d, h = 0.1 + r() * 0.17, w = 0.008, lx = (r() - 0.5) * 0.16, lz = (r() - 0.5) * 0.16;
      v.push(x - w, 0, z, x + w, 0, z, x + lx, h, z + lz);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(v.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    return g;
  }, []);
  useEffect(() => {
    fern.material.alphaTest = 0.4; fern.material.transparent = false; fern.material.side = THREE.DoubleSide; fern.material.color.set('#7d8a70');
    rock.material.color.set('#5c605c');
  }, [fern, rock]);
  return (
    <>
      <Instances geometry={fern.geometry} material={fern.material} matrices={fernSpots} />
      <Instances geometry={rock.geometry} material={rock.material} matrices={rockSpots} shadow />
      <Instances geometry={stump.geometry} material={stump.material} matrices={stumpSpots} shadow />
      <Instances geometry={tuft} matrices={grassSpots}><meshStandardMaterial color="#4a5138" roughness={1} side={THREE.DoubleSide} envMapIntensity={0.3} /></Instances>
    </>
  );
}

/* ----- fence, lantern, cabin ----- */

const PLANKS = 46, GAP = 0.36;
function Fence() {
  const maps = useSurface('weathered_planks', 0.16, 1);
  const lantern = useGLTF('/models/lantern.glb', false, true);
  const ref = useRef<THREE.InstancedMesh>(null);
  const placed = useRef(false);
  const tilt = useRef(new Float32Array(PLANKS));
  const geometry = useMemo(() => {
    const s = new THREE.Shape();
    s.moveTo(-0.07, -0.2); s.lineTo(0.07, -0.2); s.lineTo(0.07, 0.83); s.lineTo(0, 0.95); s.lineTo(-0.07, 0.83); s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.025, bevelEnabled: false });
    const p = g.attributes.position!, uv = g.attributes.uv!;
    for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) * 7, p.getY(i));
    return g;
  }, []);
  useFrame((_, dt) => {
    const health = useGame.getState().hud.lives / CONFIG.lives;
    // Only work while planks are moving.
    let moving = !placed.current;
    for (let i = 0; i < PLANKS && !moving; i++) moving = Math.abs((((i * 37) % 100) / 100 >= health ? 1 : 0) - tilt.current[i]!) > 0.002;
    if (!moving) return;
    placed.current = true;
    const r = seeded(17);
    for (let i = 0; i < PLANKS; i++) {
      const weak = ((i * 37) % 100) / 100, lean = (r() - 0.5) * 0.1, h = r() * 0.12;
      const goal = weak >= health ? 1 : 0;
      tilt.current[i]! += (goal - tilt.current[i]!) * Math.min(1, dt * 7);
      const t = tilt.current[i]!;
      tmp.position.set((i - PLANKS / 2 + 0.5) * GAP, -h - t * 0.06, FENCE_Z + t * 0.12);
      tmp.rotation.set(t * 1.25 * (i % 2 ? 1 : -0.5), t * (r() - 0.5), lean + t * (r() - 0.5) * 0.9);
      tmp.scale.setScalar(1);
      tmp.updateMatrix();
      ref.current!.setMatrixAt(i, tmp.matrix);
    }
    ref.current!.instanceMatrix.needsUpdate = true;
  });
  const material = <meshStandardMaterial {...maps} color="#8a7a68" roughness={0.9} />;
  return (
    <>
      <instancedMesh ref={ref} args={[geometry, undefined, PLANKS]} castShadow receiveShadow frustumCulled={false}>{material}</instancedMesh>
      {[0.25, 0.62].map(y => <mesh key={y} position={[0, y, FENCE_Z - 0.03]} castShadow><boxGeometry args={[PLANKS * GAP, 0.07, 0.04]} />{material}</mesh>)}
      {[-5.4, -1.75, 1.95, 5.4].map(x => <mesh key={x} position={[x, 0.5, FENCE_Z - 0.04]} castShadow><boxGeometry args={[0.13, 1.25, 0.13]} />{material}</mesh>)}
      <primitive object={lantern.scene} position={[-1.75, 1.12, FENCE_Z - 0.04]} scale={0.75} />
      <mesh position={[-1.75, 1.28, FENCE_Z - 0.04]}><sphereGeometry args={[0.035, 10, 8]} /><meshBasicMaterial color={[6, 2.6, 0.8]} toneMapped={false} /></mesh>
    </>
  );
}

function Cabin() {
  const wall = useSurface('weathered_planks', 4, 2), roof = useSurface('weathered_planks', 6, 2);
  return (
    <group position={[1.6, 0, 8.2]}>
      <mesh position={[0, 1.5, 0]} castShadow receiveShadow><boxGeometry args={[7.4, 3, 4]} /><meshStandardMaterial {...wall} color="#a08c74" /></mesh>
      <mesh position={[0, 3.45, -1.5]} rotation-x={-0.5} castShadow><boxGeometry args={[8.4, 0.12, 3.6]} /><meshStandardMaterial {...roof} color="#4a443e" /></mesh>
      <mesh position={[0, 0.1, -2.7]}><boxGeometry args={[7.4, 0.2, 1.6]} /><meshStandardMaterial {...wall} color="#5d5145" /></mesh>
      {[-3.4, 3.4].map(x => <mesh key={x} position={[x, 1.4, -3.3]} castShadow><boxGeometry args={[0.16, 2.8, 0.16]} /><meshStandardMaterial {...wall} color="#5d5145" /></mesh>)}
      <mesh position={[0.4, 1.05, -2.02]}><boxGeometry args={[0.95, 2, 0.06]} /><meshStandardMaterial {...wall} color="#3f342a" /></mesh>
      {[-2, 2.4].map(x => (
        <group key={x} position={[x, 1.6, -2.03]}>
          <mesh><planeGeometry args={[1.05, 0.9]} /><meshBasicMaterial color={[2.1, 1.05, 0.38]} toneMapped={false} side={THREE.DoubleSide} /></mesh>
          <mesh position-z={-0.02}><boxGeometry args={[0.06, 0.9, 0.04]} /><meshStandardMaterial color="#2a221b" /></mesh>
          <mesh position-z={-0.02}><boxGeometry args={[1.05, 0.06, 0.04]} /><meshStandardMaterial color="#2a221b" /></mesh>
        </group>
      ))}
    </group>
  );
}

/* ----- rain and mist ----- */

function Rain({ count }: { count: number }) {
  const material = useMemo(() => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false,
    uniforms: { time: { value: 0 } },
    vertexShader: `attribute float tip; uniform float time; varying float a;
      void main(){ vec3 p = position; p.y = mod(p.y - time * 11., 9.); p.x += p.y * .08;
        p.y += tip * .32; p.x += tip * .026; a = tip;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }`,
    fragmentShader: 'varying float a; void main(){ gl_FragColor = vec4(.62, .72, .82, .05 + .11 * a); }',
  }), []);
  const geometry = useMemo(() => {
    const r = seeded(9), p: number[] = [], tip: number[] = [];
    for (let i = 0; i < count; i++) {
      const x = (r() - 0.5) * 20, y = r() * 9, z = 3 - r() * 18;
      p.push(x, y, z, x, y, z); tip.push(0, 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute('tip', new THREE.Float32BufferAttribute(tip, 1));
    return g;
  }, [count]);
  useFrame(() => { material.uniforms.time!.value = stage.time; });
  return <lineSegments geometry={geometry} material={material} frustumCulled={false} />;
}

function Mist({ count }: { count: number }) {
  const map = useMemo(softDot, []);
  const group = useRef<THREE.Group>(null);
  useFrame(() => {
    group.current!.children.forEach((m, i) => { m.position.x = ((i * 5.3 + stage.time * (0.25 + (i % 3) * 0.12)) % 34) - 17; });
  });
  return (
    <group ref={group}>
      {Array.from({ length: count }, (_, i) => (
        <mesh key={i} position={[0, 0.7, -5 - i * 2.4]} scale={[13, 2.6, 1]}>
          <planeGeometry />
          <meshBasicMaterial map={map} transparent opacity={0.1} depthWrite={false} color="#8fa6b5" fog={false} />
        </mesh>
      ))}
    </group>
  );
}

export function World() {
  const quality = useGame(s => s.quality);
  const q = SETTINGS[quality];
  return (
    <>
      <Sky size={quality === 'high' ? 1024 : 768} />
      <Lights shadow={q.shadow} low={quality === 'low'} />
      <Ground />
      <Trees count={q.trees} />
      <Plants ferns={q.ferns} grass={q.grass} />
      <Fence />
      <Cabin />
      <Rain count={q.rain} />
      <Mist count={q.mist} />
    </>
  );
}
