import { useEffect, useRef, useState } from 'react';
import { useGame } from '../game/store';
import { LEVELS, levelById, starLabel } from '../levels';
import { endingsOf, storyOf } from '../story';

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const LAST = LEVELS[LEVELS.length - 1]!;
/** The level that asks what the ending depends on. */
const CHOICE = LEVELS.flatMap(level => { const c = storyOf(level.id)?.after?.choice; return c ? [{ level, choice: c.id }] : []; })[0]!;

/** Everyone in the story, and everything the game is made with. The full list, file by file, is in CREDITS.md. */
const ROLL: [string, string[]][] = [
  ['The story', ['Rook', 'Kai', 'Theo', 'Mom', 'Ines', 'Otis', 'Dale', 'The Announcer']],
  ['People and walks', ['Microsoft Rocketbox', 'Copyright (c) 2020 Microsoft', 'MIT licence']],
  ['Props and textures', ['Poly Haven', 'CC0']],
  ['Type', ['Courier Prime', 'The Courier Prime Project Authors, SIL Open Font License 1.1', 'Special Elite', 'Astigmatic, Apache License 2.0']],
  ['Made with', ['three.js', 'React', 'pmndrs postprocessing']],
];

/** How to see the ending that has not been seen yet, or that both have been. Nothing is asked of the player but the choice. */
export function OtherEnding() {
  const seen = useGame(s => s.seen), choices = useGame(s => s.choices);
  const missing = endingsOf(storyOf(LAST.id)?.after).filter(e => !seen.includes(e.scene.id)), pick = choices[CHOICE.choice]?.pick;
  if (!missing.length) return <p className="hint">You have seen both endings. Watch them again from Level {LAST.number} on the map.</p>;
  const other = missing.find(e => e.word !== pick);
  // Only the one chosen is left: finished with the story off.
  if (!other) return <p className="hint">Your ending can be watched from <b>Level {LAST.number}, {LAST.title}</b>, on the map.</p>;
  return <p className="hint">There is another ending. On the map, open <b>Level {CHOICE.level.number}, {CHOICE.level.title}</b>, press <b>Choose again</b> and type <b>{other.word.toUpperCase()}</b>.</p>;
}

/**
 * The credits: rolling up once, then the last page, which stays. Skip goes to that page, never past it: it has how to see
 * the other ending, and, when the story was just finished, the last level's stars.
 */
export function Credits() {
  const [rolling, setRolling] = useState(() => !calm());
  const result = useGame(s => s.result), toMenu = useGame.getState().toMenu;
  const main = useRef<HTMLButtonElement>(null), opened = useRef(performance.now());
  useEffect(() => { main.current?.focus({ preventScroll: true }); }, [rolling]);
  const level = result?.won && result.level === LAST.id ? levelById(result.level) : undefined;
  const people = ROLL.map(([name, lines]) => <section key={name}><h3>{name}</h3>{lines.map(l => <p key={l}>{l}</p>)}</section>);
  const made = (
    <section className="studio">
      <img src="/credits/event-horizon-studios.webp" alt="Event Horizon Studios" width="960" height="157" />
      <p>by Armish Rehan</p>
    </section>
  );
  if (rolling) return (
    <section className="credits rolling" aria-label="Credits">
      <div className="roll" onAnimationEnd={e => { if (e.target === e.currentTarget) setRolling(false); }}>
        <h1>Typing Dead</h1>
        {made}
        {people}
        <p className="last">Quiet is good.</p>
      </div>
      {/* A key held from the fight, or a press meant for the last scene's Skip, must not skip the credits too. */}
      <button ref={main} className="skip" onClick={() => { if (performance.now() - opened.current > 600) setRolling(false); }}>Skip ›</button>
    </section>
  );
  return (
    <section className="overlay credits end" aria-label="Credits">
      <p className="kicker">Story complete</p>
      <h2>Typing Dead</h2>
      <div className="by">{made}{calm() && people}</div>
      {level && (
        <ul className="rules" aria-label={`Stars for ${level.title}`}>
          {level.stars.map((rule, i) => <li key={i} className={result!.stars[i] ? 'got' : ''}><i>★</i>{starLabel(rule, level)}</li>)}
        </ul>
      )}
      {level && <p className="hint">{level.title}: <b>{result!.score.toLocaleString()}</b> points, <b>{result!.wpm} WPM</b>, <b>{result!.accuracy}%</b> accuracy</p>}
      <OtherEnding />
      <button ref={main} className="primary" onClick={toMenu}>Back to the menu</button>
      <p className="hint small">People and walks: Microsoft Rocketbox, MIT, <a href="/licenses/rocketbox-MIT.txt" target="_blank" rel="noreferrer">licence</a>. Props and textures: Poly Haven, CC0.</p>
    </section>
  );
}
