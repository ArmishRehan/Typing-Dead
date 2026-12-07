import { hush, sound, story } from '../audio/sound';
import type { GameEngine } from '../engine/engine';
import { useGame } from './store';

/** Sound, vibration and HUD reactions shared by the 3D and flat versions. */
export function connectEvents(engine: GameEngine): () => void {
  // While a boss is up, its singing goes round once every ten seconds, so it soon stops when the game pauses or ends.
  const sing = () => {
    if (engine.boss && !engine.bossDown && !engine.over && useGame.getState().phase === 'playing') story.choir(10.2);
  };
  const chant = setInterval(sing, 10_000);
  const stop = engine.on(e => {
    if (e.type === 'boss' && e.first) sing();
    if (e.type === 'bossDown') hush();
    if (e.type === 'over' || e.type === 'won') {
      if (engine.boss) hush();
      sound[e.type]();
      useGame.getState().finish();
      return;
    }
    if (e.type === 'checkpoint') useGame.getState().saveCheckpoint();
    if (e.type === 'page') useGame.getState().findPage(e.id);
    if (e.type !== 'kill') sound[e.type]();
    if (e.type === 'blast') navigator.vibrate?.(200);
    if (e.type === 'bite' || e.type === 'survivorShot') navigator.vibrate?.(120);
    if (e.type === 'shot' || e.type === 'bite' || e.type === 'miss' || e.type === 'saved' || e.type === 'survivorShot' || e.type === 'boss' || e.type === 'bossDown') useGame.getState().syncHud();
  });
  return () => { clearInterval(chant); stop(); };
}
