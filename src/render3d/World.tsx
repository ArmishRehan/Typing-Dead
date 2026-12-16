import { useGLTF } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { memo, Suspense, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { CONFIG } from '../engine/config';
import type { SceneryName } from '../levels';
import { inMenus, sceneryOf, useGame } from '../game/store';
import { tmp, useSurface } from './kit';
import { MovingShade } from './Shade';
import { placeOf } from './scenery';
import { BEAM } from '../engine/flashlight';
import { buildAll, drawAll, evenHeld, FENCE_Z, holdDrawing, HUNTER_Z, seeded, SETTINGS, stage, zombieX } from './shared';
import { joinByMaterial, releasePlace, SHADOW_ONLY } from './speed';
import { daySkyMaterial, NIGHT_EXPOSURE, type Daylight } from './daylight';
import { softDot } from './textures';
import { sceneById } from '../story';
import { live } from '../story/live';
import { Theo } from './Theo';
import { Upcoming } from './Upcoming';

/* ----- sky ----- */

const skyMaterial = new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false,
  uniforms: { low: { value: new THREE.Color() } },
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
function Sky({ size, fog, dark, day }: { size: number; fog: string; dark: boolean; day?: Daylight }) {
  const { gl, scene } = useThree();
  useEffect(() => {
    const material = day ? daySkyMaterial : skyMaterial;
    material.uniforms.low!.value.set(fog);
    if (day) daySkyMaterial.uniforms.sun!.value.set(...day.sun);
    const little = new THREE.Scene();
    const dome = new THREE.Mesh(new THREE.SphereGeometry(5, 32, 20), material);
    little.add(dome);
    const cube = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType });
    const pmrem = new THREE.PMREMGenerator(gl);
    let light!: THREE.WebGLRenderTarget;
    evenHeld(gl, () => {
      new THREE.CubeCamera(0.1, 20, cube).update(gl, little);
      light = pmrem.fromScene(little, 0.02);   // reflections for the rifle and wet ground
    });
    pmrem.dispose(); dome.geometry.dispose();
    scene.environment = light.texture;
    // In the dark the sky's light must not reach inside: only what the flashlight shows.
    scene.background = cube.texture;
    return () => { scene.environment = scene.background = null; light.dispose(); cube.dispose(); };
  }, [gl, scene, size, fog, day]);
  // In the dark the sky's light must not reach inside: only what the flashlight shows.
  useEffect(() => { scene.environmentIntensity = day ? day.reflect : dark ? 0.12 : 0.9; }, [scene, dark, day]);
  useEffect(() => { gl.toneMappingExposure = day?.exposure ?? NIGHT_EXPOSURE; }, [gl, day]);
  useEffect(() => { scene.fog = new THREE.FogExp2(fog, day?.density ?? 0.046); return () => { scene.fog = null; }; }, [scene, fog, day]);
  return null;
}

/* ----- lights ----- */

/** The shadow camera sees what the player sees, and the shadow-only copies of bodies (render3d/speed.ts). */
const SHADOW_CASTERS = 1 | (1 << SHADOW_ONLY);

/** Lanes the visible cone reaches past the readable beam, into the soft edge. */
const CONE = BEAM.half + BEAM.edge * 0.5;

/**
 * dark: the place has no light of its own (the flashlight shows the way in play).
 * shade: it is dark right now. The menus keep a dim room light, so Rook can be seen on the title screen.
 */
function Lights({ shadow, low, menuLamp, dark, shade, sky: inside, day }: { shadow: number; low: boolean; menuLamp: [number, number, number]; dark: boolean; shade: boolean; sky: number; day?: Daylight }) {
  const torch = useRef<THREE.SpotLight>(null), lamp = useRef<THREE.PointLight>(null), flash = useRef<THREE.PointLight>(null);
  const cut = useRef(0);
  useFrame(() => {
    const t = torch.current!;
    t.position.copy(stage.muzzle); t.position.y += 0.1; t.position.z -= 0.15;
    t.target.position.lerp(stage.aim, dark ? 0.35 : 0.12);
    // A cut to or from the view behind Rook (level 7): the light is already where Rook turned.
    if (cut.current !== stage.cut) { cut.current = stage.cut; t.target.position.copy(stage.aim); }
    t.target.updateMatrixWorld();
    if (dark) {
      // The cone lights the same lanes the words can be read in (engine/flashlight.ts), whatever the screen.
      const depth = HUNTER_Z + 9;
      t.angle = Math.min(0.9, Math.atan(Math.abs(zombieX(CONE, -9)) / depth));
    }
    // One warm lamp does both jobs: the porch in the menu, the lantern in play. Adding and
    // removing lights would make every material rebuild.
    const { phase } = useGame.getState(), menu = inMenus(phase);
    // A story scene can borrow it too, to light a face in the dark (Theo, in the booth's doorway).
    const near = phase === 'scene' ? live.lamp : null;
    lamp.current!.color.set(near && live.white ? '#ffd3a2' : '#ff9a4a');
    if (near) lamp.current!.position.set(...near);
    else if (menu) lamp.current!.position.set(...menuLamp); else lamp.current!.position.set(-1.75, 1.45, FENCE_Z + 0.1);
    lamp.current!.intensity = (near && live.white ? 8 : menu || near ? 24 : 9) + Math.sin(stage.time * 9) * 0.7 + Math.sin(stage.time * 23) * 0.5;
    // By day the lantern is out. A scene can still light a face indoors with it, softly.
    if (day || inYard()) lamp.current!.intensity = near ? 5 : 0;
    // An explosion borrows the lamp for a moment: it is the only light that can move for free.
    if (stage.boom > 0.02) {
      lamp.current!.position.copy(stage.boomAt);
      lamp.current!.intensity = stage.boom * 140;
    }
    // Without the separate muzzle light (on "low"), the torch flares with each shot instead.
    t.intensity = (day ? 0 : near && live.white ? 11 : dark ? 30 : 9) + (flash.current ? 0 : stage.flash * 14);
    if (flash.current) {
      flash.current.position.copy(stage.muzzle);
      flash.current.intensity = stage.flash * 60;
    }
  });
  // The menus in a dark place: about half the outdoor light, enough to see Rook and the room.
  // Indoors (sky < 1) the place's own lamps do most of the lighting, so it has light and shade, not one flat wash.
  const sky = (low ? (shade ? 0.45 : dark ? 3.5 : 6.5) : shade ? 0.04 : dark ? 0.6 : 1.15) * inside;
  return (
    <>
      {day ? <Daytime day={day} shadow={shadow} low={low} /> : <>
      <hemisphereLight args={['#6d8ba3', '#1e1b16', 1.15]} intensity={sky} />
      <directionalLight key={shadow} position={[7, 11, -16]} intensity={(shade ? 0.04 : dark ? 0.5 : 1.5) * inside} color="#a9c7e6" castShadow={shadow > 0 && !dark}
        shadow-mapSize={[shadow || 1, shadow || 1]} shadow-camera-left={-13} shadow-camera-right={13} shadow-camera-top={12} shadow-camera-bottom={-16}
        shadow-camera-near={1} shadow-camera-far={50} shadow-camera-layers-mask={SHADOW_CASTERS} shadow-bias={-0.0006} shadow-normalBias={0.03} />
      </>}
      <spotLight ref={torch} position={[0, 1.5, -0.6]} angle={0.5} penumbra={dark ? 0.55 : 0.85} intensity={9} distance={34} decay={0.35} color="#f3f1e6" />
      <pointLight ref={lamp} position={[-1.75, 1.45, FENCE_Z + 0.1]} color="#ff9a4a" distance={12} decay={1.6} />
      {!low && <pointLight ref={flash} color="#ffbe70" distance={16} decay={1.6} intensity={0} />}
      {!low && !day && <directionalLight position={[-3, 6, 10]} intensity={(shade ? 0.03 : dark ? 0.6 : 0.85) * inside} color="#b4c0c8" />}
      {dark && <Beam />}
    </>
  );
}

/** The day's lights, as many as the night has: the sky, the low sun (the only one with shadows) and the soft light opposite it. */
function Daytime({ day, shadow, low }: { day: Daylight; shadow: number; low: boolean }) {
  const sun = useRef<THREE.DirectionalLight>(null);
  // The sun shines on the middle of the field, not the world's origin: its long shadows have to fit the shadow map.
  useLayoutEffect(() => { const t = sun.current!.target; t.position.set(-3, 0, -4); t.updateMatrixWorld(); }, [shadow]);
  const [x, y, z] = day.sun;
  return (
    <>
      <hemisphereLight args={[day.above, day.below, 1]} intensity={low ? day.ambient.low : day.ambient.full} />
      <directionalLight key={shadow} ref={sun} position={[x * 1.6 - 3, y * 1.6, z * 1.6 - 4]} intensity={day.sunPower} color={day.sunColor} castShadow={shadow > 0}
        shadow-mapSize={[shadow || 1, shadow || 1]} shadow-camera-left={-19} shadow-camera-right={19} shadow-camera-top={13} shadow-camera-bottom={-8}
        shadow-camera-near={1} shadow-camera-far={56} shadow-camera-layers-mask={SHADOW_CASTERS} shadow-bias={-0.0006} shadow-normalBias={0.04} />
      {!low && <directionalLight position={[-9, 6, 8]} intensity={day.fill.power} color={day.fill.color} />}
    </>
  );
}

/** The flashlight's beam, seen in the dusty air: a faint cone from the rifle to where it points. One draw. */
function Beam() {
  const mesh = useRef<THREE.Mesh>(null);
  const { geometry, material } = useMemo(() => {
    // Tip at the origin, opening toward +z, one unit long and one unit wide at the end.
    const geometry = new THREE.ConeGeometry(1, 1, 28, 1, true).translate(0, -0.5, 0).rotateX(-Math.PI / 2);
    const material = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      // Brightest a little way out from the rifle, fading toward the far end, and soft at the cone's outline.
      vertexShader: `varying float along; varying float facing;
        void main(){ along = position.z; vec4 p = modelViewMatrix * vec4(position, 1.);
          facing = abs(dot(normalize(normalMatrix * normal), normalize(-p.xyz))); gl_Position = projectionMatrix * p; }`,
      fragmentShader: `varying float along; varying float facing;
        void main(){ float a = (1. - along) * (1. - along) * smoothstep(0., .3, along) * facing * facing;
          gl_FragColor = vec4(vec3(.9, .88, .8) * a * .09, 1.); }`,
    });
    return { geometry, material };
  }, []);
  useFrame(() => {
    const m = mesh.current!, length = 16;
    m.visible = !inMenus(useGame.getState().phase);
    m.position.copy(stage.muzzle);
    m.lookAt(stage.aim);
    const r = Math.abs(zombieX(CONE, -9)) / (HUNTER_Z + 9) * length;
    m.scale.set(r, r, length);
  });
  return <mesh ref={mesh} geometry={geometry} material={material} frustumCulled={false} renderOrder={5} />;
}

/* ----- fence and lantern ----- */

/** A story shot without Rook's barricade: outside Halvorsen's tower, and in the endings. */
const noFence = () => (live.room === 'yard' || live.noFence) && useGame.getState().phase === 'scene';
const inYard = () => live.room === 'yard' && useGame.getState().phase === 'scene';

const PLANKS = 46, GAP = 0.36;
function Fence({ sink, out }: { sink: number; out: boolean }) {
  const maps = useSurface('weathered_planks', 0.16, 1);
  const lantern = useGLTF('/models/lantern.glb', false, true);
  const lanternModel = useMemo(() => joinByMaterial(lantern.scene).clone(), [lantern]);   // one draw per material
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
  // Only a story scene is ever seen without it (level 10).
  const all = useRef<THREE.Group>(null);
  useFrame(() => { all.current!.visible = !noFence(); });
  return (
    <group ref={all}>
      {/* Lowered where something crawls (the subway), so it never hides them. The lantern stays where it is. */}
      <group position-y={-sink}>
        <instancedMesh ref={ref} args={[geometry, undefined, PLANKS]} castShadow receiveShadow frustumCulled={false}>{material}</instancedMesh>
        {[0.25, 0.62].map(y => <mesh key={y} position={[0, y, FENCE_Z - 0.03]} castShadow><boxGeometry args={[PLANKS * GAP, 0.07, 0.04]} />{material}</mesh>)}
        {[-5.4, -1.75, 1.95, 5.4].map(x => <mesh key={x} position={[x, x === -1.75 ? 0.5 + sink / 2 : 0.5, FENCE_Z - 0.04]} castShadow scale-y={x === -1.75 ? 1 + sink / 1.25 : 1}><boxGeometry args={[0.13, 1.25, 0.13]} />{material}</mesh>)}
      </group>
      <primitive object={lanternModel} position={[-1.75, 1.12, FENCE_Z - 0.04]} scale={0.75} />
      <mesh position={[-1.75, 1.28, FENCE_Z - 0.04]}><sphereGeometry args={[0.035, 10, 8]} /><meshBasicMaterial color={out ? [0.1, 0.07, 0.05] : [6, 2.6, 0.8]} toneMapped={false} /></mesh>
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

/**
 * Drifting mist: soft sheets across the field, one draw for all of them. Kept far to near, the order three.js would sort
 * separate sheets into, so they blend the same.
 */
function Mist({ count }: { count: number }) {
  const map = useMemo(softDot, []);
  const ref = useRef<THREE.InstancedMesh>(null);
  useFrame(() => {
    const m = ref.current!;
    for (let k = 0; k < count; k++) {
      const i = count - 1 - k;   // the farthest first
      tmp.position.set(((i * 5.3 + stage.time * (0.25 + (i % 3) * 0.12)) % 34) - 17, 0.7, -5 - i * 2.4);
      tmp.rotation.set(0, 0, 0);
      tmp.scale.set(13, 2.6, 1);
      tmp.updateMatrix();
      m.setMatrixAt(k, tmp.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh key={count} ref={ref} args={[undefined, undefined, count]} frustumCulled={false}>
      <planeGeometry />
      <meshBasicMaterial map={map} transparent opacity={0.1} depthWrite={false} color="#8fa6b5" fog={false} />
    </instancedMesh>
  );
}

/** Holds one place's scenery, and frees what it built when the place is left (render3d/speed.ts). */
function Place({ children }: { children: React.ReactNode }) {
  const group = useRef<THREE.Group>(null);
  useLayoutEffect(() => {
    const root = group.current!;
    return () => {
      const free = releasePlace(root);   // listed now, while the place is whole
      setTimeout(free);                  // freed once it is out of the scene
    };
  }, []);
  return <group ref={group} name="place">{children}</group>;
}

/** An ending is on its way to another place, behind a black screen with a line of the story on it. */
export const onward = () => { const s = useGame.getState(); return s.phase === 'scene' && !!sceneById(s.scene?.id)?.loads; };

/** Tells the menus the scenery can be shown, once every material in it is prepared. */
function Ready({ name, release }: { name: SceneryName; release: React.RefObject<(() => void) | null> }) {
  const { gl, scene, camera } = useThree();
  useEffect(() => {
    let live = true;
    const done = () => {
      if (!live) return;
      live = false;
      release.current?.();
      drawAll(gl, scene, camera);
      useGame.getState().setSceneryReady(name);
    };
    // For a level they are built as they look straight on the screen too: play changes to that if it drops to "low", and
    // must not stop to build them then. An ending only needs them as they are drawn now.
    if (onward()) void buildAll(gl, scene, camera).finally(done);
    else gl.compileAsync(scene, camera).catch(() => {}).finally(done);
    // If the browser never says they are built, they are built as they are drawn: slower, but the game goes on.
    const late = setTimeout(done, 20000);
    return () => { live = false; clearTimeout(late); };
  }, [gl, scene, camera, name]);
  return null;
}

/** How far the barricade is lowered in an endless hunt with crawlers, in a place made without them. */
const LOW_FENCE = 0.38;

/** Takes nothing from the game, so a new game (each shot of a story scene) does not build it again. */
export const World = memo(function World() {
  const quality = useGame(s => s.quality), name = useGame(sceneryOf), menu = useGame(s => inMenus(s.phase));
  const crawls = useGame(s => (s.endless || s.phase === 'hunt') && s.engine.plan.waves.some(w => w.crawlers));
  const theo = useGame(s => s.phase === 'scene' && !!sceneById(s.scene?.id)?.shots.some(sh => sh.theo));
  const gl = useThree(s => s.gl), release = useRef<(() => void) | null>(null);
  useLayoutEffect(() => {
    if (!onward() || useGame.getState().sceneryReady === name) return;
    const go = release.current = holdDrawing(gl, 25000);
    return go;
  }, [gl, name]);
  const q = SETTINGS[quality], place = useGame(placeOf), shade = !!place.dark && !menu;
  return (
    <>
      <Sky size={quality === 'high' ? 1024 : 768} fog={place.fog} dark={shade} day={place.day} />
      <Lights shadow={q.shadow} low={quality === 'low'} menuLamp={place.menuLamp} dark={!!place.dark} shade={shade} sky={place.sky ?? 1} day={place.day} />
      <Upcoming lights={next => <><Lights shadow={q.shadow} low={quality === 'low'} menuLamp={next.menuLamp} dark={!!next.dark} shade={!!next.dark} sky={next.sky ?? 1} day={next.day} /><Fence sink={next.lowFence ?? 0} out={!!next.day} /></>} />
      <Fence sink={place.lowFence ?? (crawls ? LOW_FENCE : 0)} out={!!place.day} />
      {place.day && quality === 'low' && <MovingShade />}
      {!place.indoors && !place.day && <Rain count={q.rain} />}
      {!place.indoors && !place.noMist && <Mist count={q.mist} />}
      {/* Each level's scenery loads on its own, so the rest keeps running meanwhile. */}
      <Suspense key={name} fallback={null}>
        <Place><place.build quality={quality} /></Place>
        {/* Not part of the place: the next one may need him too, and leaving this one must not take his model away. */}
        {theo && <Theo />}
        <Ready name={name} release={release} />
      </Suspense>
    </>
  );
});
