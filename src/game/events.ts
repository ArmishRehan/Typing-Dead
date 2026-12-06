import { sound } from '../audio/sound';
import type { GameEngine } from '../engine/engine';
import { useGame } from './store';

/** Sound, vibration and HUD reactions shared by the 3D and flat versions. */
export function connectEvents(engine: GameEngine): () => void {
  return engine.on(e => {
    if (e.type === 'over' || e.type === 'won') {
      sound[e.type]();
      useGame.getState().finish();
      return;
    }
    if (e.type === 'checkpoint') useGame.getState().saveCheckpoint();
    if (e.type === 'page') useGame.getState().findPage(e.id);
    if (e.type !== 'kill') sound[e.type]();
    if (e.type === 'blast') navigator.vibrate?.(200);
    if (e.type === 'bite' || e.type === 'survivorShot') navigator.vibrate?.(120);
    if (e.type === 'shot' || e.type === 'bite' || e.type === 'miss' || e.type === 'saved' || e.type === 'survivorShot') useGame.getState().syncHud();
  });
}
