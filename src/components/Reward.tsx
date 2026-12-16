import { useEffect, useState } from 'react';
import { MEDALS, type Perk } from '../engine/endless';
import { newMedal, useGame } from '../game/store';

/**
 * After every fifth wave of an endless hunt: three rewards, one to take, by typing its word or tapping it. The hunt
 * stands still meanwhile (GameEngine.offer). A medal earned by those waves is told here too.
 */
export function Reward() {
  const engine = useGame(s => s.engine), playing = useGame(s => s.phase === 'playing');
  const [offer, setOffer] = useState<readonly Perk[] | null>(null), [typed, setTyped] = useState('');
  // A tap meant for the game just before must not choose one.
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let id = 0, since = 0;
    const tick = (now: number) => {
      if (!engine.offer) since = 0; else since ||= now;
      setOffer(engine.offer);
      setTyped(engine.offer ? engine.typed : '');
      setReady(since > 0 && now - since > 400);
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [engine]);
  if (!playing || !offer) return null;
  const medal = newMedal(engine);
  return (
    <section id="reward" aria-label="Choose a reward">
      <p className="kicker">{engine.cleared} waves survived</p>
      {medal && <p className={'medal-won ' + medal.name}><i className="medal" aria-hidden="true" />{medal.title} medal{medal.name !== 'gold' && <small>Next: {MEDALS[MEDALS.indexOf(medal) + 1]!.waves} waves</small>}</p>}
      <h2>Choose a reward</h2>
      <ul>
        {offer.map(p => {
          const on = typed && p.word.startsWith(typed) ? typed.length : 0;
          return (
            <li key={p.name}>
              <button className={on ? 'on' : ''} disabled={!ready} aria-label={`${p.title}: ${p.text} Type ${p.word}`} onClick={() => engine.takePerk(p.name)}>
                <b className="type-word"><i>{p.word.slice(0, on)}</i>{p.word.slice(on)}</b>
                <strong>{p.title}</strong>
                <span>{p.text}</span>
              </button>
            </li>
          );
        })}
      </ul>
      <p className="hint small">Type a word, or tap one.</p>
    </section>
  );
}
