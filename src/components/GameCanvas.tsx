import { useEffect, useRef } from 'react';
import { connectEvents } from '../game/events';
import { sceneryOf, useGame } from '../game/store';
import { DAYLIT } from '../levels/types';
import { createCanvasRenderer } from '../render/canvasRenderer';

/** Flat backup version, used only when the device cannot run 3D. */
export function GameCanvas() {
  const ref = useRef<HTMLCanvasElement>(null);
  const engine = useGame(s => s.engine), day = useGame(s => DAYLIT.has(sceneryOf(s)));

  useEffect(() => {
    const renderer = createCanvasRenderer(ref.current!, engine, day);
    const stop = connectEvents(engine);
    useGame.getState().setReady(true);
    let last = performance.now(), hudIn = 0, id = 0;
    const loop = (time: number) => {
      const ms = Math.max(0, time - last), dt = Math.min(0.05, ms / 1000);
      last = time;
      const playing = useGame.getState().phase === 'playing';
      if (playing) {
        engine.update(dt);
        hudIn -= dt;
        if (hudIn <= 0) { hudIn = 0.25; useGame.getState().syncHud(); }
      }
      renderer.frame(playing ? dt : 0, ms);
      id = requestAnimationFrame(loop);
    };
    id = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(id);
      stop();
      renderer.destroy();
    };
  }, [engine, day]);

  return <canvas id="game" ref={ref} aria-label="Zombie field" />;
}
