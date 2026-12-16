import { stage } from '../render3d/shared';
import { sceneById } from '../story';
import { useGame } from './store';

/** Letters, erase and drop from either keyboard end up here. */
export function press(key: string): void {
  const { phase, engine, typed, typeChoice } = useGame.getState();
  if (phase === 'scene' && typed !== null) { typeChoice(key); return; }
  if (phase !== 'playing') return;
  if (key === 'erase') engine.erase();
  else if (key === 'drop') engine.drop();
  else engine.type(key);
}

/**
 * In the dark, the flashlight follows the mouse, or a finger dragged across the picture (not the keys).
 * The light goes to the lane under the pointer, nine metres out, where the beam is aimed (see zombieX).
 */
function aimLight(e: PointerEvent): void {
  const { phase, engine } = useGame.getState();
  if (phase !== 'playing' || !engine.plan.dark || !(e.target instanceof HTMLCanvasElement)) return;
  if (e.pointerType !== 'mouse' && e.type === 'pointermove' && !e.buttons && e.pressure === 0) return;
  const r = e.target.getBoundingClientRect();
  const across = (e.clientX - r.left) / r.width * 2 - 1, reach = stage.spread * (stage.cameraZ + 9);
  engine.sweep(across * reach / Math.min(9, reach * 0.84));
}

export function attachInput(): () => void {
  const abort = new AbortController(), { signal } = abort;
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
    const game = useGame.getState();
    if (e.key === 'Escape') {
      if (e.repeat) return;
      if (game.phase === 'save' || game.phase === 'hunt' || game.phase === 'record') { game.toMenu(); return; }
      if (game.phase === 'journal') { game.openMap(); return; }
      if (game.phase === 'scene') { game.skipScene(); return; }
      if (game.phase === 'paused') game.resume(); else game.pause();
      return;
    }
    if (game.phase === 'scene' && game.typed !== null) {
      // A story choice. Enter counts only once a word is typed whole, and never while it is held down from before.
      if (e.key === 'Enter' && sceneById(game.scene?.id)?.choice?.options.some(o => o.word === game.typed)) { e.preventDefault(); if (!e.repeat) game.confirmChoice(); }
      else if (e.key === 'Backspace') { e.preventDefault(); press('erase'); }
      else if (/^[a-z]$/i.test(e.key) && !e.repeat) { e.preventDefault(); game.setTouch(false); press(e.key.toLowerCase()); }
      return;
    }
    if (game.phase !== 'playing') return;   // menus use normal button behaviour
    if (e.key === 'Backspace') { e.preventDefault(); press('erase'); return; }
    if (e.key === 'Tab') { e.preventDefault(); if (!e.repeat) game.toggleView(); return; }
    if (e.key === ' ') { e.preventDefault(); press('drop'); return; }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      if (game.engine.plan.dark) game.engine.sweep(game.engine.beamGoal + (e.key === 'ArrowLeft' ? -0.4 : 0.4));
      return;
    }
    if (!/^[a-z]$/i.test(e.key)) return;
    e.preventDefault();
    if (e.repeat) return;                   // holding a key is not typing
    game.setTouch(false);                   // a real keyboard is attached
    press(e.key.toLowerCase());
  }, { signal });
  addEventListener('pointerdown', e => {
    if (e.pointerType === 'touch') useGame.getState().setTouch(true);
    aimLight(e);
  }, { signal });
  addEventListener('pointermove', aimLight, { signal });
  const pause = () => useGame.getState().pause();
  addEventListener('blur', pause, { signal });
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); }, { signal });
  return () => abort.abort();
}
