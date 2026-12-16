import { useEffect, useState } from 'react';
import { CONFIG } from '../engine/config';
import { levelById, partsOf } from '../levels';
import { DAY_WAVES } from '../game/daily';
import { twistOf } from '../game/hunt';
import { useGame } from '../game/store';

/**
 * At the start of a level, and of a boss fight after its scene: where Rook is and what to do, while the game
 * counts down from three (engine.startIn). Nothing moves and typing waits until it is gone, so play never starts
 * by surprise straight out of a story scene.
 */
export function StartCard() {
  const engine = useGame(s => s.engine), playing = useGame(s => s.phase === 'playing'), levelId = useGame(s => s.endless ? '' : s.levelId);
  const [left, setLeft] = useState(0), [atBoss, setAtBoss] = useState(false);
  useEffect(() => {
    let id = 0;
    const tick = () => {
      // Any longer than the count is time to look around first, with no card.
      setLeft(engine.startIn > CONFIG.getReady ? 0 : Math.ceil(engine.startIn));
      setAtBoss(!!engine.boss);
      id = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(id);
  }, [engine]);
  const hunt = useGame(s => s.endless ? s.hunt : null);
  const level = levelById(levelId);
  if (playing && left > 0 && hunt) return (
    <div id="start-card" role="status" aria-label={hunt.day ? "Today's hunt" : 'Endless hunt'}>
      <p className="eyebrow">{hunt.day ? "Today's hunt" : 'Endless hunt'}</p>
      <h2>{levelById(hunt.map)!.title}</h2>
      <p className="goal">{hunt.day ? `Survive ${DAY_WAVES} waves to make today count` : hunt.own ? 'Survive as many waves as you can' : twistOf(hunt.map).text}</p>
      <b className="count" aria-hidden="true" key={left}>{left}</b>
    </div>
  );
  if (!playing || left <= 0 || !level) return null;
  const parts = partsOf(level), part = parts.length ? (atBoss ? 1 : 0) : -1;
  return (
    <div id="start-card" role="status" aria-label={part >= 0 ? `Part ${part + 1} of ${parts.length}: ${parts[part]!.name}` : level.title}>
      <p className="eyebrow">Level {level.number}{part >= 0 ? ` · Part ${part + 1} of ${parts.length}` : ''}</p>
      <h2>{part >= 0 ? parts[part]!.name : level.title}</h2>
      <p className="goal">{part >= 0 ? parts[part]!.goal : level.goal}</p>
      <b className="count" aria-hidden="true" key={left}>{left}</b>
    </div>
  );
}
