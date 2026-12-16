import { useSyncExternalStore } from 'react';
import { DAY_WAVES, streakOf, today } from '../game/daily';
import { RANKS, rankOf } from '../game/ranks';
import { useGame } from '../game/store';
import { local } from '../save/local';
import { hardLetters, totals, typingDays, type Daily, type TypingDay } from '../save/save';
import { LifetimeStats } from './SaveScreen';

const dateOf = (day: number) => new Date(day * 864e5).toLocaleDateString(undefined, { day: 'numeric', month: 'short', timeZone: 'UTC' });

/** A bar for each day there was typing, as tall as its speed. */
function SpeedChart({ days }: { days: TypingDay[] }) {
  const top = Math.max(...days.map(d => d.wpm), 20);
  return (
    <ol className="speed" aria-label="Typing speed by day">
      {days.map(d => (
        <li key={d.day} aria-label={`${dateOf(d.day)}: ${d.wpm} words a minute, ${d.accuracy}% right`}>
          <b>{d.wpm}</b><i style={{ height: `calc((100% - 36px) * ${Math.max(0.04, d.wpm / top)})` }} /><span>{dateOf(d.day)}</span>
        </li>
      ))}
    </ol>
  );
}

/** Today's hunts done: the days in a row, the longest, all of them, and which of the last two weeks counted. */
function DailyCard({ daily }: { daily: Daily }) {
  const now = today(), streak = streakOf(daily, now), done = new Set(daily.days), week = Array.from({ length: 14 }, (_, i) => now - 13 + i);
  return (
    <section className="card" aria-label="Daily hunts">
      <h3>Daily hunts</h3>
      <dl>
        <div><dt>Days in a row</dt><dd>{streak}</dd></div>
        <div><dt>Longest</dt><dd>{Math.max(daily.longest, streak)}</dd></div>
        <div><dt>Days done</dt><dd>{daily.days.length}</dd></div>
      </dl>
      <ol className="day-dots" aria-label="The last 14 days">
        {week.map(d => <li key={d} className={(done.has(d) ? 'done' : '') + (d === now ? ' today' : '')} aria-label={`${dateOf(d)}: ${done.has(d) ? 'done' : 'not done'}`}><i>{done.has(d) ? '★' : ''}</i><span>{new Date(d * 864e5).getUTCDate()}</span></li>)}
      </ol>
      <p className="hint">{done.has(now) ? 'Today is done. Come back tomorrow for the next one.' : `Today is not done yet: survive ${DAY_WAVES} waves of Today's hunt, under Endless hunt.`}</p>
    </section>
  );
}

/** The player's record: the rank every kill adds to, lifetime counts, and how the typing is going. */
export function Record() {
  const save = useSyncExternalStore(local.listen, local.get), { toMenu } = useGame.getState();
  const { kills } = totals(save), { rank, number, next, part } = rankOf(kills);
  const days = typingDays(save), hard = hardLetters(save);
  const change = days.length > 1 ? days[days.length - 1]!.wpm - days[0]!.wpm : 0;
  return (
    <section className="overlay save record" aria-label="Your record">
      <header className="map-top">
        <button className="ghost back" onClick={toMenu}>‹ Menu</button>
        <h2>Your record</h2>
      </header>
      <div className="save-main">
        <section className="card" aria-label="Rank">
          <p className="kicker">Rank {number} of {RANKS.length}</p>
          <h3>{rank.title}</h3>
          <div className="rank-bar" role="progressbar" aria-label="To the next rank" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(part * 100)}><i style={{ width: `${part * 100}%` }} /></div>
          <p className="hint">{next ? <><b>{(next.kills - kills).toLocaleString()}</b> more {next.kills - kills === 1 ? 'kill' : 'kills'} to {next.title}</> : 'The highest rank there is.'}</p>
        </section>
        <DailyCard daily={save.daily} />
        <section className="card" aria-label="Typing">
          <h3>Typing speed</h3>
          {days.length ? <>
            <SpeedChart days={days} />
            <p className="hint">Words a minute, on the last {days.length === 1 ? 'day' : `${days.length} days`} you played.{change > 0 && <> You are <b>{change} faster</b> than on the first of them.</>}</p>
          </> : <p className="hint">Play a game, and your speed for each day shows here.</p>}
        </section>
        <section className="card" aria-label="Letters to practise">
          <h3>Letters to practise</h3>
          {hard.length ? <ul className="letters">{hard.map(l => <li key={l.letter}><b>{l.letter.toUpperCase()}</b><span>missed {Math.max(1, Math.round(l.missed * 100))}%</span></li>)}</ul>
            : <p className="hint">{days.length ? 'No letter stands out yet.' : 'The letters you miss most show here after a few games.'}</p>}
        </section>
      </div>
      <LifetimeStats />
    </section>
  );
}
