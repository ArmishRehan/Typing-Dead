import { useGLTF } from '@react-three/drei';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Bloom, EffectComposer, Noise, SMAA, ToneMapping, Vignette } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';
import { Component, Suspense, useEffect, useRef, type ReactNode } from 'react';
import * as THREE from 'three';
import type { GameEngine } from '../engine/engine';
import { connectEvents } from '../game/events';
import { useGame } from '../game/store';
import { applyMaterials } from './cheap';
import { Blood } from './Blood';
import { Hunter } from './Hunter';
import { damp, HUNTER_Z, rand, SETTINGS, stage } from './shared';
import { WordLayer } from './words';
import { World } from './World';
import { Zombies } from './Zombies';

for (const n of ['hunter', 'rifle', 'walks', 'fern', 'rocks', 'stump', 'lantern', 'zombie1', 'zombie2', 'zombie3', 'zombie4', 'zombie5']) {
  useGLTF.preload(`/models/${n}.glb`, false, true);
}

const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const look = new THREE.Vector3(), wantPos = new THREE.Vector3(), wantLook = new THREE.Vector3();

/** Advances the game, the shared values and the camera. Runs before everything else. */
function Director({ engine }: { engine: GameEngine }) {
  const { camera, size } = useThree();
  const first = useRef(true);

  useEffect(() => {
    const stopEvents = connectEvents(engine);
    const stopShots = engine.on(e => {
      if (e.type === 'shot') { stage.recoil = 1; stage.flash = 1; stage.shake = Math.max(stage.shake, 0.25); }
      if (e.type === 'bite') stage.shake = 1;
    });
    return () => { stopEvents(); stopShots(); };
  }, [engine]);

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05), { phase, view } = useGame.getState();
    if (phase === 'playing') engine.update(dt);
    if (phase !== 'paused') stage.time += dt;
    stage.recoil = Math.max(0, stage.recoil - dt * 5);
    stage.flash = Math.max(0, stage.flash - dt * 16);
    stage.shake = Math.max(0, stage.shake - dt * 2.4);
    if (!stage.hasAim && stage.recoil <= 0) stage.aim.lerp(look.set(0, 1.25, -9), damp(2, dt));

    const cam = camera as THREE.PerspectiveCamera, aspect = size.width / size.height, tall = aspect < 1;
    let fov: number;
    if (phase === 'menu') {
      wantPos.set(-1.15 + Math.sin(stage.time * 0.2) * 0.15, 1.5, -1.75);
      wantLook.set(tall ? 0 : 0.75, tall ? 1.0 : 1.35, HUNTER_Z + 0.4);
      fov = tall ? 52 : 46;
    } else if (view === 'first') {
      wantPos.set(0, 1.67 + Math.sin(stage.time * 1.7) * 0.006, HUNTER_Z - 0.06);
      wantLook.set((stage.aim.x / (HUNTER_Z - stage.aim.z)) * 2.8, 1.3, -9);
      fov = tall ? 62 : 47;
    } else {
      wantPos.set(0.72, 2.08, HUNTER_Z + 2.5);
      wantLook.set(0.15 + stage.aim.x * 0.08, 1.05, -8);
      fov = tall ? 58 : 44;
    }
    const k = first.current ? 1 : damp(phase === 'menu' ? 3 : 7, dt);
    first.current = false;
    cam.position.lerp(wantPos, k);
    look.copy(cam.userData.look ?? wantLook).lerp(wantLook, k);
    cam.userData.look = (cam.userData.look as THREE.Vector3 | undefined ?? new THREE.Vector3()).copy(look);
    cam.fov += (fov - cam.fov) * k;
    cam.lookAt(look);
    if (!calm && phase === 'playing') {
      cam.rotateX(stage.recoil ** 2 * 0.018 + rand(-1, 1) * stage.shake * 0.012);
      cam.rotateZ(rand(-1, 1) * stage.shake * 0.01);
    }
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    stage.spread = Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2) * aspect;
    stage.cameraZ = phase === 'menu' ? HUNTER_Z : cam.position.z;
  }, -3);
  return null;
}

/** Keeps the HUD and words up to date and reports when the first frame is drawn. */
function Overlay({ engine, host }: { engine: GameEngine; host: React.RefObject<HTMLDivElement | null> }) {
  const { camera, size, scene, gl } = useThree();
  useEffect(() => { if (import.meta.env.MODE === 'e2e') Object.assign(window, { stage3d: { gl, scene } }); }, [gl, scene]);
  const quality = useGame(s => s.quality);
  useEffect(() => { applyMaterials(scene, quality === 'low'); }, [scene, quality]);
  const frames = useRef(0);
  const layer = useRef<WordLayer | null>(null);
  const hudIn = useRef(0);
  useEffect(() => {
    layer.current = new WordLayer(host.current!, engine);
    return () => { layer.current?.destroy(); layer.current = null; };
  }, [engine, host]);
  useFrame((_, rawDt) => {
    const { phase } = useGame.getState(), dt = phase === 'paused' ? 0 : Math.min(rawDt, 0.05);
    layer.current?.update(dt, camera, size.width, size.height);
    // Ready once a few frames are drawn, when every material has been prepared.
    // The first frames draw everything, even what is off screen, so nothing is left for mid-game.
    const n = ++frames.current;
    if (n === 2 || n === 4) scene.traverse(o => {
      if (n === 2 && o.frustumCulled) { o.userData.culled = true; o.frustumCulled = false; }
      if (n === 4 && o.userData.culled) o.frustumCulled = true;
    });
    if (n === 5) useGame.getState().setReady();
    hudIn.current -= rawDt;
    if (phase === 'playing' && hudIn.current <= 0) { hudIn.current = 0.25; useGame.getState().syncHud(); }
  }, -1);
  return null;
}

/** Lowers sharpness first, then whole quality levels, when the game cannot keep up. */
function SpeedWatch() {
  const setDpr = useThree(s => s.setDpr);
  const quality = useGame(s => s.quality), auto = useGame(s => s.qualityChoice === 'auto');
  const watch = useRef({ frames: 0, time: 0, dpr: 1, slow: 0 });
  useEffect(() => {
    const dpr = Math.min(devicePixelRatio || 1, SETTINGS[quality].dpr);
    watch.current = { frames: 0, time: 0, dpr, slow: 0 };
    setDpr(dpr);
  }, [quality, setDpr]);
  useFrame((_, dt) => {
    const w = watch.current;
    if (!auto || dt > 0.25 || useGame.getState().phase !== 'playing') return;
    w.frames++; w.time += dt;
    if (w.time < 2) return;
    const fps = w.frames / w.time;
    w.frames = w.time = 0;
    w.slow = fps < 38 ? w.slow + 1 : 0;
    if (!w.slow) return;
    if (w.dpr > 0.8) { w.dpr = Math.max(0.75, w.dpr - 0.3); setDpr(w.dpr); }
    else if (w.slow >= 2) useGame.getState().lowerQuality();
  });
  return null;
}

function Effects() {
  const level = SETTINGS[useGame(s => s.quality)].effects;
  if (level === 0) return null;
  return level === 1 ? (
    <EffectComposer multisampling={0}>
      <Bloom mipmapBlur intensity={0.55} luminanceThreshold={1} levels={5} />
      <Vignette darkness={0.55} offset={0.28} />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
    </EffectComposer>
  ) : (
    <EffectComposer multisampling={0}>
      <Bloom mipmapBlur intensity={0.65} luminanceThreshold={1} levels={6} />
      <SMAA />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      <Noise premultiply opacity={0.25} />
      <Vignette darkness={0.6} offset={0.26} />
    </EffectComposer>
  );
}

class Guard extends Component<{ onFail(): void; children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  override componentDidCatch(error: unknown) { console.warn('3D failed, using the flat version.', error); this.props.onFail(); }
  override render() { return this.state.failed ? null : this.props.children; }
}

export default function Game3D({ onFail }: { onFail(): void }) {
  const engine = useGame(s => s.engine), quality = useGame(s => s.quality);
  const host = useRef<HTMLDivElement>(null);
  return (
    <Guard onFail={onFail}>
      <div id="stage3d">
        <Canvas
          shadows={{ type: THREE.PCFShadowMap }}
          dpr={Math.min(devicePixelRatio || 1, SETTINGS[quality].dpr)}
          gl={{ antialias: quality === 'low', powerPreference: 'high-performance', stencil: false }}
          camera={{ fov: 45, near: 0.05, far: 120, position: [-1.15, 1.5, -1.75] }}
          onCreated={({ gl }) => { gl.toneMapping = THREE.ACESFilmicToneMapping; gl.toneMappingExposure = 1.35; gl.debug.checkShaderErrors = import.meta.env.DEV; }}
        >
          <Suspense fallback={null}>
            <Director engine={engine} />
            <World />
            <Hunter />
            <Zombies engine={engine} />
            <Blood />
            <Overlay engine={engine} host={host} />
            <SpeedWatch />
            <Effects />
          </Suspense>
        </Canvas>
        <div id="words" ref={host} />
      </div>
    </Guard>
  );
}
