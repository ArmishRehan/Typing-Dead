import { memo, type PointerEvent } from 'react';
import { press } from '../game/input';
import { useGame } from '../game/store';

const ROWS = ['qwertyuiop', 'asdfghjkl', '×zxcvbnm⌫'];
const SPECIAL: Record<string, { key: string; label: string }> = {
  '×': { key: 'drop', label: 'Drop word' },
  '⌫': { key: 'erase', label: 'Backspace' },
};

function onPointerDown(e: PointerEvent) {
  const el = (e.target as Element).closest<HTMLElement>('.key');
  if (!el) return;
  e.preventDefault();
  el.classList.add('down');
  setTimeout(() => el.classList.remove('down'), 110);
  if (useGame.getState().phase === 'playing') navigator.vibrate?.(8);
  press(el.dataset.key!);
}

/** Own keyboard: no autocorrect, no layout jump, true key-down timing, two thumbs at once. */
export const TouchKeyboard = memo(function TouchKeyboard() {
  return (
    <div id="keyboard" role="group" aria-label="On-screen keyboard" onPointerDown={onPointerDown} onContextMenu={e => e.preventDefault()}>
      {ROWS.map(row => (
        <div className="row" key={row}>
          {[...row].map(ch => {
            const special = SPECIAL[ch];
            return (
              <div key={ch} role="button" className={special ? 'key wide' : 'key'} data-key={special?.key ?? ch} aria-label={special?.label}>
                <span>{ch}</span>
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
});
