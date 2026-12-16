import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Lesson, STEPS, type Step } from '../game/practice';
import { canStart, practiceNext, useGame } from '../game/store';
import { live } from '../story/live';
import { MainButton } from './Screens';

interface Shown { step: Step; nearer: boolean; dropped: boolean; bitten: boolean }

function say({ step, nearer, dropped, bitten }: Shown, touch: boolean): [title: string, text: ReactNode] {
  switch (step) {
    case 'type': return ['Type the word', <>Every zombie wears a word. {touch ? 'Tap' : 'Type'} <b>RUN</b>, and the last letter fires.</>];
    case 'closest': return ['The closest one first', <>Your first letter picks the zombie. Shoot the near one, <b>DARK</b>, then the other.</>];
    case 'drop':
      if (!nearer) return ['Changing your mind', <>Start typing <b>FOREST</b>…</>];
      if (!dropped) return ['A closer one!', touch ? <>Let go of this word: tap <kbd>×</kbd> at the bottom left.</> : <>Let go of this word: press <kbd>Space</kbd>.</>];
      return ['Now shoot', <>The near one, then the other. {touch ? <><kbd>⌫</kbd></> : <kbd>Backspace</kbd>} takes back one letter.</>];
    case 'fence': return bitten ? ['It broke your fence', <>That costs one piece. Lose all 5 and the game is over. Try again.</>]
      : ['Guard your fence', <>Now they walk. Stop both before they reach you.</>];
    case 'done': return ["You're ready", <>Kills in a row build a streak, and a streak multiplies your points. A wrong letter ends it.</>];
  }
}

/** The practice for a new player: what to do now, at the top, while they do it on the field. */
export function Practice() {
  const engine = useGame(s => s.engine.plan.practice ? s.engine : null), playing = useGame(s => s.phase === 'playing'), touch = useGame(s => s.touch);
  const [shown, setShown] = useState<Shown | null>(null), box = useRef<HTMLElement>(null);
  useEffect(() => {
    setShown(null);
    if (!engine) return;
    let id = 0, lesson: Lesson | undefined, was = '';
    const tick = () => {
      id = requestAnimationFrame(tick);
      const s = useGame.getState();
      // The zombies wait for the place to be there.
      if (!lesson && canStart(s)) lesson = new Lesson(engine);
      if (!lesson) return;
      if (s.phase === 'playing') lesson.tick();
      const { step, nearer, dropped, bitten } = lesson, now = [step, nearer, dropped, bitten].join();
      if (now !== was) { was = now; setShown({ step, nearer, dropped, bitten }); }
      // Words on the field keep clear of it, as they do of the radio.
      const el = box.current;
      live.radio = el && step !== 'done' ? { x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight } : null;
    };
    tick();
    return () => { cancelAnimationFrame(id); lesson?.end(); live.radio = null; };
  }, [engine]);
  if (!engine || !playing || !shown) return null;
  const [title, text] = say(shown, touch), done = shown.step === 'done', { endPractice } = useGame.getState();
  return (
    <section id="practice" className={done ? 'done' : ''} ref={box} aria-label="Practice">
      <div role="status">
        <p className="kicker">{done ? 'Practice' : `Practice ${STEPS.indexOf(shown.step) + 1} of ${STEPS.length}`}</p>
        <h2>{title}</h2>
        <p>{text}</p>
      </div>
      {done ? <MainButton onClick={endPractice}>{practiceNext()}</MainButton>
        : <button className="ghost" onClick={endPractice}>Skip practice</button>}
    </section>
  );
}
