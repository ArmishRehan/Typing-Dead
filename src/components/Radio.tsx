import { useEffect, useRef } from 'react';
import { story as storySound } from '../audio/sound';
import { useGame } from '../game/store';
import { PAGES, readingTime, storyOf, type RadioLine, type RadioWhen } from '../story';
import { live } from '../story/live';

interface Said { who: string; text: string; page?: boolean; static?: number }

/** Seconds a radio line stays up: long enough to read while playing. */
const showFor = (text: string) => Math.max(3.5, readingTime(text) + 1);

/**
 * Kai on the radio during a level, as subtitles at the top of the play area. The word tags keep clear of the box,
 * so a subtitle never hides a zombie's word. Also says when a journal page is picked up.
 */
export function Radio() {
  const engine = useGame(s => s.engine), endless = useGame(s => s.endless), levelId = useGame(s => s.levelId);
  const box = useRef<HTMLDivElement>(null), who = useRef<HTMLElement>(null), text = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const lines = !endless && useGame.getState().story ? storyOf(levelId)?.radio ?? [] : [];
    const said = new Set<RadioLine>(), queue: Said[] = [];
    let current: Said | null = null, left = 0, noise = 0, shown = false, lastHold = engine.holdLeft, raf = 0, last = performance.now();

    const say = (line: Said, first = false) => {
      if (first) queue.unshift(line); else if (queue.length < 3) queue.push(line);
    };
    const fire = (match: (w: RadioWhen) => boolean) => {
      for (const l of lines) if (!said.has(l) && match(l.when)) { said.add(l); say({ who: l.who ?? 'Kai', text: l.text, static: l.static }); }
    };
    const stop = engine.on(e => {
      if (e.type === 'wave') {
        if (e.wave === 1) fire(w => w === 'start');
        fire(w => typeof w === 'object' && 'wave' in w && w.wave === e.wave);
        if (engine.totalWaves && e.wave === engine.totalWaves) fire(w => w === 'last-wave');
        const out = new Set(engine.zombies.map(z => z.tag).filter(Boolean));
        fire(w => typeof w === 'object' && 'page' in w && out.has(w.page));
      } else if (e.type === 'boss') {
        if (e.first) fire(w => w === 'boss');
        fire(w => typeof w === 'object' && 'bossPhase' in w && w.bossPhase === e.phase);
        if (e.phase === engine.plan.boss?.phases.length) fire(w => w === 'last-phase');
      } else if (e.type === 'checkpoint') { if (!engine.boss) fire(w => w === 'checkpoint'); }
      else if (e.type === 'blot') fire(w => w === 'spit');
      else if (e.type === 'behind') fire(w => w === 'behind');
      else if (e.type === 'page') {
        const page = PAGES.find(p => p.id === e.id);
        if (!page) return;
        // Picking a page up is answered at once. Kai's line comes back after, if it was cut short.
        if (current && !current.page && left > showFor(current.text) / 2) say({ ...current, static: undefined }, true);
        say({ who: 'Journal page found', text: `${page.title}. Read it from the map.`, page: true }, true);
        left = 0; noise = 0;
        current = null;
      }
    });

    const place = () => {
      const el = box.current!;
      live.radio = shown ? { x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight } : null;
    };
    const frame = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const playing = useGame.getState().phase === 'playing';
      const was = current;
      if (playing) {
        if (engine.holdLeft < lastHold) fire(w => typeof w === 'object' && 'secondsLeft' in w && engine.holdLeft <= w.secondsLeft && lastHold > w.secondsLeft);
        lastHold = engine.holdLeft;
        // A line that starts with static: the noise first, then the words.
        if (noise > 0) noise -= dt; else left -= dt;
        if (current && left <= 0) current = null;
        if (!current && queue.length) {
          current = queue.shift()!;
          left = showFor(current.text);
          noise = current.static ?? 0;
          if (noise) storySound.static(noise);
          who.current!.textContent = current.who;
          text.current!.textContent = current.text;
          box.current!.classList.toggle('page', !!current.page);
        }
      }
      const show = playing && !!current && noise <= 0;
      if (show !== shown || current !== was) {
        shown = show;
        box.current!.classList.toggle('on', show);
        place();   // a new line can change the box's size
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    const resize = () => place();
    addEventListener('resize', resize);
    return () => {
      stop();
      cancelAnimationFrame(raf);
      removeEventListener('resize', resize);
      live.radio = null;
      box.current?.classList.remove('on');
    };
  }, [engine, endless, levelId]);

  return (
    <div id="radio" ref={box} role="status" aria-live="polite">
      <b ref={who} /><span ref={text} />
    </div>
  );
}
