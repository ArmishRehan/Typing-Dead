import { useGLTF } from '@react-three/drei';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Bloom, EffectComposer, Noise, SMAA, ToneMapping, Vignette } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';
import { Component, Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import * as THREE from 'three';
import type { GameEngine } from '../engine/engine';
import { connectEvents } from '../game/events';
import { inMenus, sceneryOf, useGame, type Quality } from '../game/store';
import { placeOf, SCENERY } from './scenery';
import { ROOM } from './scenery/room';
import { applyMaterials } from './cheap';
import { prepare } from './speed';
import { Barrels } from './Barrels';
import { Blood } from './Blood';
import { Boss } from './Boss';
import { Hunter } from './Hunter';
import { Pages } from './Pages';
import { Spit } from './Spit';
import { live } from '../story/live';
import { behindSpot, damp, buildAll, drawAll, HUNTER_Z, rand, SETTINGS, stage, zombieX } from './shared';
import { turned } from './lookBack';
import { WordLayer } from './words';
import { onward, World } from './World';
import { Zombies } from './Zombies';

for (const n of ['hunter', 'rifle', 'walks', 'fern', 'rocks', 'stump', 'lantern', 'barrel', 'zombie1', 'zombie2', 'zombie3', 'zombie4', 'zombie5']) {
  useGLTF.preload(`/models/${n}.glb`, false, true);
}

const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const front = new THREE.Vector3(0, 1.25, -9);
const look = new THREE.Vector3(), wantPos = new THREE.Vector3(), wantLook = new THREE.Vector3();
const backPos = new THREE.Vector3(), backLook = new THREE.Vector3();

/** How much narrower the picture is in the fight with the Announcer. */
const ZOOM = 0.76;

/** Advances the game, the shared values and the camera. Runs before everything else. */
function Director({ engine }: { engine: GameEngine }) {
  const { camera, size } = useThree();
  const first = useRef(true);
  /** Rook is turned to the tunnel behind (level 7), after a shot behind. */
  const back = useRef(false);

  useEffect(() => {
    const stopEvents = connectEvents(engine);
    const stopShots = engine.on(e => {
      if (e.type === 'shot') { stage.recoil = 1; stage.flash = 1; stage.shake = Math.max(stage.shake, 0.25); }
      if (e.type === 'bite' && !e.blocked) stage.shake = 1;
      if (e.type === 'giant') stage.shake = 0.7;
      // A shot behind: where Rook turns to, on the cut to the view behind.
      if (e.type === 'shot' && e.bullet.zombie.behind) behindSpot(e.bullet.zombie.lane, e.bullet.zombie.p, stage.back, 1.1);
    });
    return () => { stopEvents(); stopShots(); };
  }, [engine]);

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05), { phase, view } = useGame.getState();
    if (phase === 'playing') engine.update(dt);
    // After a shot behind, a moment looking back: Rook turns, and the camera swings round his right shoulder to look
    // down the tunnel, then back. With reduced motion nothing turns.
    const swing = phase === 'playing' || phase === 'paused' ? turned(engine.lookBack) : 0;
    const behind = swing > 0;
    if (behind !== back.current) {
      back.current = behind;
      stage.cut++;
      stage.aim.copy(behind ? stage.back : front);
    }
    if (phase !== 'paused') stage.time += dt;
    stage.recoil = Math.max(0, stage.recoil - dt * 5);
    stage.flash = Math.max(0, stage.flash - dt * 16);
    stage.shake = Math.max(0, stage.shake - dt * 2.4);
    stage.boom = Math.max(0, stage.boom - dt * 2.2);
    if (back.current) stage.aim.copy(stage.back);
    else if (!stage.hasAim && stage.recoil <= 0) {
      const dark = engine.plan.dark && !inMenus(phase);
      if (phase === 'scene' && live.aim) look.fromArray(live.aim);
      else if (dark) look.set(zombieX(engine.beam, -9), 1.25, -9);   // where the player sweeps the flashlight
      else look.set(0, 1.25, -9);
      // On a face there is nothing to see of the light swinging over, and a slow computer would take seconds over it.
      if (phase === 'scene' && live.white) stage.aim.copy(look);
      else stage.aim.lerp(look, damp(phase === 'scene' ? 6 : dark ? 12 : 2, dt));
    }

    const cam = camera as THREE.PerspectiveCamera, aspect = size.width / size.height, tall = aspect < 1;
    const scene = phase === 'scene';
    let fov: number;
    if (scene) {
      // Scenes are framed for a wide screen. Narrower screens see a little more above and below instead of losing the sides.
      wantPos.fromArray(live.camera.pos);
      wantLook.fromArray(live.camera.look);
      const wide = Math.tan(THREE.MathUtils.degToRad(live.camera.fov) / 2) * (16 / 9);
      fov = Math.min(Math.max(live.camera.fov, THREE.MathUtils.radToDeg(2 * Math.atan(wide / aspect)) * 0.82), 74);
    } else if (inMenus(phase)) {
      wantPos.set(-1.15 + Math.sin(stage.time * 0.2) * 0.15, 1.5, -1.75);
      wantLook.set(tall ? 0 : 0.75, tall ? 1.0 : 1.35, HUNTER_Z + 0.4);
      fov = tall ? 52 : 46;
      // On the level map the text has the left of a wide screen, so Rook stands at the right of it.
      if ((phase === 'map' || phase === 'hunt') && aspect > 1.5) wantLook.x = 2.5;
    } else if (view === 'first') {
      wantPos.set(0, 1.67 + Math.sin(stage.time * 1.7) * 0.006, HUNTER_Z - 0.06);
      wantLook.set((stage.aim.x / (HUNTER_Z - stage.aim.z)) * 2.8, 1.3, -9);
      fov = tall ? 62 : 47;
    } else {
      wantPos.set(0.72, 2.08, HUNTER_Z + 2.5);
      wantLook.set(0.15 + stage.aim.x * 0.08, 1.05, -8);
      fov = tall ? 58 : 44;
    }
    // The Announcer is a long way off, behind glass: the picture comes in on him, and his window sits under his script.
    if (engine.boss && engine.plan.boss?.look === 'announcer' && !scene && !inMenus(phase)) {
      fov *= aspect > 2.6 ? ZOOM * 0.92 : ZOOM;   // a phone held sideways shows a wide, low strip
      // Looked up at just enough that the top of his window comes right under the script, on any screen.
      const half = size.height / 2, over = live.script ? live.script.y + live.script.h + 6 : size.height * 0.13;
      const down = Math.atan((half - over) / half * Math.tan(THREE.MathUtils.degToRad(fov) / 2));
      const up = Math.atan2(ROOM.top + 0.1 - wantPos.y, wantPos.z - ROOM.glass);
      wantLook.y = wantPos.y + Math.tan(up - down) * (wantPos.z - wantLook.z);
    }
    if (swing > 0) {
      // Over Rook's shoulder, looking down the tunnel behind at the one Rook shot; on the way, out round his right
      // side so the camera never passes through him.
      backPos.set(0.6, 1.95, HUNTER_Z - 1.75);
      backLook.set(stage.back.x * 0.6, 1.05, stage.back.z + 2.5);
      const out = Math.sin(swing * Math.PI);
      wantPos.lerp(backPos, swing);
      wantPos.x += out * 1.35;
      wantPos.y += out * 0.2;
      wantLook.lerp(backLook, swing);
      wantLook.y += out * 0.55;   // mid-swing, at Rook's shoulders rather than his feet
      fov += ((tall ? 64 : 50) - fov) * swing;
    }
    // Scenes move their own camera smoothly and cut between shots, so they are followed exactly; so is the swing
    // behind, which is eased already.
    const k = first.current || scene || back.current ? 1 : damp(inMenus(phase) ? 3 : 7, dt);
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
    // In a scene the infected stand where they would in a game seen through Rook's eyes, wherever the camera is.
    stage.spread = scene ? Math.tan(THREE.MathUtils.degToRad(47) / 2) * (16 / 9) : Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2) * aspect;
    stage.cameraZ = inMenus(phase) ? HUNTER_Z : scene ? HUNTER_Z - 0.06 : cam.position.z;
  }, -3);
  return null;
}

/** Keeps the HUD and words up to date and reports when the first frame is drawn. */
function Overlay({ engine, host }: { engine: GameEngine; host: React.RefObject<HTMLDivElement | null> }) {
  const { camera, size, scene, gl } = useThree();
  useEffect(() => { if (import.meta.env.MODE === 'e2e') Object.assign(window, { stage3d: { gl, scene, camera } }); }, [gl, scene, camera]);
  const quality = useGame(s => s.quality), placed = useGame(s => s.sceneryReady);
  useEffect(() => { applyMaterials(scene, quality === 'low'); }, [scene, quality]);
  // Each place, once it is in: shadows and glass drawn without needless work (render3d/speed.ts).
  useEffect(() => { prepare(scene); }, [scene, placed]);
  const frames = useRef(0), prep = useRef({ frames: 0 });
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
    // A new shot of a story scene: once its people are on (a frame or two), its new shaders are built in the background
    // and, only if it needed any, it is drawn once, all of it, before its clock runs (story/live.ts). Drawing everything
    // costs a slow phone a long frame, so a shot made only of what was already shown skips it.
    const p = prep.current;
    if (!live.preparing) p.frames = 0;
    else if (p.frames >= 0 && ++p.frames === 3) {
      p.frames = -1;
      const before = gl.info.programs?.length ?? 0;
      const done = () => {
        if (p.frames !== -1) return;
        if ((gl.info.programs?.length ?? 0) !== before) drawAll(gl, scene, camera);
        live.preparing = false; p.frames = 0;
      };
      (onward() ? buildAll(gl, scene, camera) : gl.compileAsync(scene, camera).catch(() => {})).finally(done);
      setTimeout(done, 3000);   // never hold a scene for long
    }
    hudIn.current -= rawDt;
    if (phase === 'playing' && hudIn.current <= 0) { hudIn.current = 0.25; useGame.getState().syncHud(); }
  }, -1);
  return null;
}

/** The sharpest picture this quality level allows on this screen. */
function bestDpr(quality: Quality, width: number, height: number): number {
  const q = SETTINGS[quality];
  return Math.min(devicePixelRatio || 1, q.dpr, Math.sqrt(q.pixels / Math.max(1, width * height)));
}

/** Lowers sharpness first, then whole quality levels, when the game cannot keep up. */
/** Changes resolution through three.js directly, so the scene does not re-render through React. */
function SpeedWatch() {
  const size = useThree(s => s.size), setDpr = useThree(s => s.setDpr);
  const quality = useGame(s => s.quality), auto = useGame(s => s.qualityChoice === 'auto');
  const watch = useRef({ frames: 0, time: 0, dpr: 1, slow: 0 });
  useEffect(() => {
    const dpr = bestDpr(quality, size.width, size.height);
    watch.current = { frames: 0, time: 0, dpr, slow: 0 };
    setDpr(dpr);
  }, [quality, size.width, size.height, setDpr]);
  useFrame((_, dt) => {
    const w = watch.current;
    if (!auto || dt > 0.25 || useGame.getState().phase !== 'playing') return;
    w.time += dt;
    if (w.time <= 0) return;
    w.frames++;
    if (w.time < 1.5) return;
    const fps = w.frames / w.time;
    w.frames = w.time = 0;
    w.slow = fps < 48 ? w.slow + 1 : 0;
    if (w.slow < 2) return;   // one slow moment is not enough
    w.slow = 0;
    // Every change stalls a frame or two (shaders rebuild, the canvas resizes), so make few, large ones,
    // and do not count the moment after a change: it would look slow and start another.
    w.time = -1;
    const floor = bestDpr(quality, size.width, size.height) * 0.65;
    if (quality !== 'low') useGame.getState().lowerQuality();
    else if (w.dpr > floor) { w.dpr = floor; setDpr(floor); }
  });
  return null;
}

function Effects() {
  const level = SETTINGS[useGame(s => s.quality)].effects, day = useGame(s => placeOf(s).day);
  stage.effects = level > 0;
  if (level === 0) return null;
  return level === 1 ? (
    <EffectComposer multisampling={0}>
      <Bloom mipmapBlur intensity={0.55} luminanceThreshold={1} levels={5} />
      <Vignette darkness={day?.corners ?? 0.55} offset={0.28} />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
    </EffectComposer>
  ) : (
    <EffectComposer multisampling={0}>
      <Bloom mipmapBlur intensity={0.65} luminanceThreshold={1} levels={6} />
      <SMAA />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      <Noise premultiply opacity={day?.grain ?? 0.25} />
      <Vignette darkness={day?.corners ?? 0.6} offset={0.26} />
    </EffectComposer>
  );
}

class Guard extends Component<{ onFail(): void; children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  override componentDidCatch(error: unknown) { console.warn('3D failed, using the flat version.', error); this.props.onFail(); }
  override render() { return this.state.failed ? null : this.props.children; }
}

/**
 * Black over the picture while a place seen by day is being built, or left: the sky, fog and lights change at once, the
 * things in it a moment later, and daylight on the last place (or night on this one) must never flash up. Going from one
 * night place to another shows no such jump, and stays as it was.
 */
function Cover() {
  const on = useGame(s => { const name = sceneryOf(s); return s.sceneryReady !== name && !!(placeOf(s).day || (s.sceneryReady && SCENERY[s.sceneryReady].day)); });
  return <div className={'place-cover' + (on ? ' on' : '')} />;
}

export default function Game3D({ onFail }: { onFail(): void }) {
  const engine = useGame(s => s.engine), quality = useGame(s => s.quality);
  const place = useGame(placeOf), indoors = !!place.indoors;
  const host = useRef<HTMLDivElement>(null);
  // The browser can take the 3D drawing away (a GPU reset, the driver under strain), leaving a black screen. The game
  // pauses at once; when the browser gives the drawing back, everything is built again on a fresh one and the player
  // resumes from the pause menu. If it does not come back soon, the game carries on in the flat version.
  const [life, setLife] = useState(0);
  const lost = useRef<{ canvas: HTMLCanvasElement; off: () => void } | null>(null);
  useEffect(() => () => lost.current?.off(), []);
  const watch = (canvas: HTMLCanvasElement) => {
    lost.current?.off();
    let timer = 0;
    const onLost = (e: Event) => {
      e.preventDefault();   // lets the browser give it back
      console.warn('The 3D view was lost: paused.');
      useGame.getState().pause();
      timer = window.setTimeout(onFail, 4000);
    };
    const onBack = () => { clearTimeout(timer); setLife(n => n + 1); };
    canvas.addEventListener('webglcontextlost', onLost);
    canvas.addEventListener('webglcontextrestored', onBack);
    lost.current = { canvas, off: () => { clearTimeout(timer); canvas.removeEventListener('webglcontextlost', onLost); canvas.removeEventListener('webglcontextrestored', onBack); } };
  };
  return (
    <Guard onFail={onFail}>
      <div id="stage3d">
        <Canvas
          key={life}
          shadows={{ type: THREE.PCFShadowMap }}
          dpr={1}
          gl={{ antialias: quality === 'low', powerPreference: 'high-performance', stencil: false }}
          camera={{ fov: 45, near: 0.05, far: 120, position: [-1.15, 1.5, -1.75] }}
          onCreated={({ gl }) => { watch(gl.domElement); gl.toneMapping = THREE.ACESFilmicToneMapping; gl.debug.checkShaderErrors = false; }}
        >
          <Suspense fallback={null}>
            <Director engine={engine} />
            <World />
            <Hunter />
            <Zombies engine={engine} indoors={indoors} fades={indoors || !!place.hardGround} tone={place.bodies ?? 1} cloth={place.cloth ?? 1} />
            <Barrels engine={engine} />
            <Pages engine={engine} />
            <Spit engine={engine} />
            <Boss engine={engine} />
            <Blood />
            <Overlay engine={engine} host={host} />
            <SpeedWatch />
            <Effects />
          </Suspense>
        </Canvas>
        <Cover />
        <div id="words" ref={host} />
      </div>
    </Guard>
  );
}
