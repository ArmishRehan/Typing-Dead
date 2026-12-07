import { hush, sound, story } from '../audio/sound';
import type { GameEngine } from '../engine/engine';
import { storyOf } from '../story';
import { useGame } from './store';

/** Sound, vibration and HUD reactions shared by the 3D and flat versions. */
export function connectEvents(engine: GameEngine): () => void {
  // While a boss is up, its singing goes round once every ten seconds, so it soon stops when the game pauses or ends.
  // Each round ends as the next begins: two never play over each other, which would clip.
  let chant = 0;
  const sing = () => {
    clearTimeout(chant);
    chant = window.setTimeout(sing, 10_000);
    if (engine.boss && !engine.bossDown && !engine.over && useGame.getState().phase === 'playing') story.choir(10);
  };
  chant = window.setTimeout(sing, 10_000);
  const stop = engine.on(e => {
    if (e.type === 'boss' && e.first) sing();
    // At the boss's door the level's boss scene plays: always on the way from the waves, and coming back from a
    // checkpoint only if it has never been seen. The game waits at the door meanwhile.
    if (e.type === 'bossAhead') {
      const s = useGame.getState(), scene = s.story && !s.endless ? storyOf(s.levelId)?.boss : undefined;
      if (scene && (!e.resumed || !s.seen.includes(scene.id))) {
        queueMicrotask(() => { if (useGame.getState().phase === 'playing' && useGame.getState().engine === engine) useGame.getState().playScene(scene.id, 'resume'); });
      }
    }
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
  return () => { clearTimeout(chant); stop(); };
}
