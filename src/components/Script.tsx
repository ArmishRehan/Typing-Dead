import { useEffect, useRef } from 'react';
import type { GameEngine } from '../engine/engine';
import { useGame } from '../game/store';
import { live } from '../story/live';

/** How far through his line he is when the panel starts to warn, and how long it says how the last line ended. */
const LATE = 0.72, TELL = 2.2;

/**
 * The Announcer's script (level 10): the sentence he is reading, to be typed a word at a time, in a panel under the HUD
 * made like the screen over his glass. Capitals and full stops are only to read: they are never typed. The bar along
 * the bottom is how far he has read. Drawn straight to the page each frame, like the word tags, not through React.
 */
export function Script() {
  const engine = useGame(s => s.engine), endless = useGame(s => s.endless);
  return !endless && engine.plan.boss?.look === 'announcer' ? <Panel engine={engine} /> : null;
}

function Panel({ engine }: { engine: GameEngine }) {
  const box = useRef<HTMLDivElement>(null), line = useRef<HTMLElement>(null), note = useRef<HTMLElement>(null), words = useRef<HTMLParagraphElement>(null), bar = useRef<HTMLElement>(null);
  useEffect(() => {
    const phases = engine.plan.boss!.phases, el = box.current!, stage = el.parentElement!;
    let raf = 0, shown = '', state = '', on = false, told = 0, last = performance.now();
    // What Theo says goes below from the moment the fight starts, its card included (style.css, .with-script).
    const below = () => stage.classList.toggle('with-script', !!engine.boss);
    const stop = engine.on(e => { if (e.type === 'bossRead') told = TELL; if (e.type === 'boss') below(); });
    below();
    const place = () => { live.script = on ? { x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight } : null; };
    const frame = (now: number) => {
      const { phase } = useGame.getState(), dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      raf = requestAnimationFrame(frame);
      if (phase !== 'paused') told = Math.max(0, told - dt);
      const show = !!engine.boss && (phase === 'playing' || phase === 'paused') && engine.startIn <= 0;
      if (show !== on) { on = show; el.hidden = !on; place(); }
      if (!on) return;
      const n = engine.bossPhase, p = phases[n - 1]!, typed = engine.target === engine.boss ? engine.typed : '';
      const key = `${n}.${engine.bossWord}.${typed}`;
      if (key !== shown) {
        const fresh = shown.split('.')[0] !== String(n);
        shown = key;
        line.current!.textContent = `Line ${n} of ${phases.length}`;
        words.current!.replaceChildren(...(p.say ?? p.phrase).split(' ').flatMap((w, i) => {
          const span = document.createElement('span');
          if (i < engine.bossWord) { span.className = 'said'; span.textContent = w; }
          else if (i === engine.bossWord) {
            span.className = 'now';
            const done = document.createElement('i');
            done.textContent = w.slice(0, typed.length);
            span.append(done, w.slice(typed.length));
          } else span.textContent = w;
          return i ? [' ', span] : [span];
        }));
        if (fresh) place();
      }
      el.classList.toggle('locked', !!typed);
      const stopped = engine.bossResting || engine.bossDown;
      const next = stopped ? 'stopped' : told > 0 ? 'read' : engine.bossRead > LATE ? 'late' : 'reading';
      if (next !== state) {
        state = next;
        el.dataset.state = next;
        note.current!.textContent = { stopped: 'You cut him off', read: 'He finished it. Fence −1', late: 'Nearly at the end', reading: 'He is reading' }[next];
      }
      bar.current!.style.transform = `scaleX(${engine.bossRead.toFixed(4)})`;
    };
    raf = requestAnimationFrame(frame);
    const resize = new ResizeObserver(place);
    resize.observe(el); resize.observe(stage);
    return () => { cancelAnimationFrame(raf); stop(); resize.disconnect(); live.script = null; el.hidden = true; stage.classList.remove('with-script'); };
  }, [engine]);
  return (
    <div id="script" ref={box} hidden>
      <p className="head"><b ref={line} /><em ref={note} /></p>
      <p className="say" ref={words} data-testid="script" />
      <div className="read" aria-hidden="true"><i ref={bar} /></div>
    </div>
  );
}
