import { useGame } from './store';

/** Letters, erase and drop from either keyboard end up here. */
export function press(key: string): void {
  const { phase, engine } = useGame.getState();
  if (phase !== 'playing') return;
  if (key === 'erase') engine.erase();
  else if (key === 'drop') engine.drop();
  else engine.type(key);
}

export function attachInput(): () => void {
  const abort = new AbortController(), { signal } = abort;
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
    const game = useGame.getState();
    if (e.key === 'Escape') {
      if (e.repeat) return;
      if (game.phase === 'save') { game.toMenu(); return; }
      if (game.phase === 'journal') { game.openMap(); return; }
      if (game.phase === 'scene') { game.endScene(); return; }
      if (game.phase === 'paused') game.resume(); else game.pause();
      return;
    }
    if (game.phase !== 'playing') return;   // menus use normal button behaviour
    if (e.key === 'Backspace') { e.preventDefault(); press('erase'); return; }
    if (e.key === 'Tab') { e.preventDefault(); if (!e.repeat) game.toggleView(); return; }
    if (e.key === ' ') { e.preventDefault(); press('drop'); return; }
    if (!/^[a-z]$/i.test(e.key)) return;
    e.preventDefault();
    if (e.repeat) return;                   // holding a key is not typing
    game.setTouch(false);                   // a real keyboard is attached
    press(e.key.toLowerCase());
  }, { signal });
  addEventListener('pointerdown', e => {
    if (e.pointerType === 'touch') useGame.getState().setTouch(true);
  }, { signal });
  const pause = () => useGame.getState().pause();
  addEventListener('blur', pause, { signal });
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); }, { signal });
  return () => abort.abort();
}
