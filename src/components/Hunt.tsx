import { useEffect, useRef } from 'react';
import { MEDALS, PERKS, REWARD_EVERY, type Perk } from '../engine/endless';
import type { FoeName } from '../engine/types';
import { DAY_WAVES, streakOf, today } from '../game/daily';
import { FOES, foeOpen, mapOpen, medalsOf, randomHunt, twistOf, worthOf } from '../game/hunt';
import { canStart, useGame } from '../game/store';
import { LEVELS, levelById } from '../levels';
import { noHunt } from '../save/save';
import { MainButton } from './Screens';

/** Three medals, coloured in for each one earned. */
export function Medals({ count }: { count: number }) {
  return (
    <span className="medals" role="img" aria-label={`${count} of 3 medals`}>
      {MEDALS.map((m, i) => <i key={m.name} className={'medal ' + (i < count ? m.name : '')} />)}
    </span>
  );
}

const days = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`;

/** Today's hunt: the zombies of the day, and the days in a row. */
function Daily() {
  const hunt = useGame(s => s.hunt), daily = useGame(s => s.daily), day = hunt.day ?? today();
  const streak = streakOf(daily, day), done = daily.days.includes(day);
  return <>
    <p className="story">A new place and new zombies every day. Today: <b>{['Walkers', ...FOES.filter(f => hunt.foes.includes(f.name)).map(f => f.title.toLowerCase())].join(', ')}</b>. Every point is worth <b className="worth">×{worthOf(hunt.foes)}</b>.</p>
    <section className="mission" aria-label="Records">
      <p className="goal"><b>Best today</b><em>{daily.day === day && daily.best ? daily.best.toLocaleString() : 'None yet'}</em></p>
      <ul className="rules" aria-label="Day streak">
        <li className={done ? 'got' : ''}><i>★</i>{done ? 'Today counts' : `Survive ${DAY_WAVES} waves to make today count`}</li>
        <li>In a row: {days(streak)}</li>
        <li>Longest: {days(Math.max(daily.longest, streak))}</li>
      </ul>
    </section>
  </>;
}

/** Setting up an endless hunt: where, with which zombies, and what there is to win. Laid out like the level map. */
export function Hunt() {
  const hunt = useGame(s => s.hunt), hunts = useGame(s => s.hunts), progress = useGame(s => s.progress), ready = useGame(canStart);
  const { setHunt, startEndless, toMenu } = useGame.getState();
  const level = levelById(hunt.map)!, record = hunts[level.id] ?? noHunt(), medals = medalsOf(record);
  const won = LEVELS.reduce((n, l) => n + medalsOf(hunts[l.id]), 0);
  // On a phone the places are a strip: the chosen one is brought into view.
  const trail = useRef<HTMLOListElement>(null);
  useEffect(() => {
    const list = trail.current, stop = list?.querySelector<HTMLElement>('.chosen');
    if (list && stop) list.scrollLeft = stop.offsetLeft - (list.clientWidth - stop.offsetWidth) / 2;
  }, [hunt.map]);
  const flip = (name: FoeName) => setHunt({ foes: hunt.foes.includes(name) ? hunt.foes.filter(f => f !== name) : [...hunt.foes, name] });
  const best = hunt.own ? record.ownBest : record.best, waves = hunt.own ? record.ownWaves : record.waves;
  return (
    <section className="overlay map hunt" aria-label="Endless hunt">
      <header className="map-top">
        <button className="ghost back" onClick={toMenu}>‹ Menu</button>
        <h2>Endless hunt</h2>
        <p className="tally">Medals <b>{won}/{LEVELS.length * 3}</b></p>
      </header>
      <ol className="trail" ref={trail} aria-label="Places">
        {LEVELS.map(l => {
          const open = mapOpen(l, progress);
          return (
            <li key={l.id}>
              <button className={'stop' + (l.id === level.id ? ' chosen' : '')} disabled={!open} aria-pressed={l.id === level.id}
                aria-label={open ? `Hunt at ${l.title}` : `${l.title}, locked: clear level ${l.number}`} onClick={() => setHunt({ map: l.id })}>
                <b>{l.number}</b><span>{l.title}</span>{open ? <Medals count={medalsOf(hunts[l.id])} /> : <em>Clear level {l.number}</em>}
              </button>
            </li>
          );
        })}
      </ol>
      <article className="brief" key={level.id + (hunt.day ?? '')}>
        <h3>{level.title}</h3>
        <div className="modes kinds" role="group" aria-label="Zombies">
          <button aria-pressed={!hunt.own} onClick={() => setHunt({ own: false })}>Classic</button>
          <button aria-pressed={hunt.own && !hunt.day} onClick={() => setHunt({ own: true })}>Choose zombies</button>
          <button aria-pressed={!!hunt.day} onClick={() => setHunt({ day: today() })}>Today's hunt</button>
        </div>
        {hunt.day ? <Daily /> : <>
        {hunt.own ? <>
          <p className="story">Walkers always come. Harder ones make every point worth more: <b className="worth">×{worthOf(hunt.foes)}</b></p>
          <ul className="foes">
            {FOES.map(f => {
              const open = foeOpen(f, progress), on = hunt.foes.includes(f.name);
              return (
                <li key={f.name}>
                  <button aria-pressed={on} disabled={!open} onClick={() => flip(f.name)}>
                    <strong>{f.title}</strong>
                    <span>{open ? f.text : `Clear ${levelById(f.after)!.title}`}</span>
                    <em>{f.bonus ? `+${Math.round(f.bonus * 100)}%` : 'Helps you'}</em>
                  </button>
                </li>
              );
            })}
          </ul>
        </> : <p className="story">{twistOf(level.id).text}</p>}
        <section className="mission" aria-label="Records">
          <p className="goal"><b>Best score</b><em>{best ? best.toLocaleString() : 'None yet'}</em><span>{waves ? `${waves} ${waves === 1 ? 'wave' : 'waves'} survived` : ''}</span></p>
          {hunt.own ? <p className="hint small">Medals are won in Classic, with each place's own zombies.</p> : (
            <ul className="rules medal-rules" aria-label="Medals">
              {MEDALS.map((m, i) => <li key={m.name} className={i < medals ? 'got' : ''}><i className={'medal ' + (i < medals ? m.name : '')} />{m.title}: {m.waves} waves</li>)}
            </ul>
          )}
        </section>
        </>}
        <p className="hint small">Choose a reward after every 5 waves. A giant comes every 10.</p>
      </article>
      <div className="go">
        <MainButton onClick={startEndless} disabled={!ready}>{ready ? 'Start the hunt' : 'Loading…'}</MainButton>
        <button className="secondary" onClick={() => setHunt(randomHunt(hunt, progress))}>Random mix</button>
      </div>
    </section>
  );
}

/** An endless hunt so far, on the pause screen: the place, the wave and the rewards taken. */
export function HuntSoFar() {
  const e = useGame(s => s.engine), hunt = useGame(s => s.hunt), medals = useGame(s => medalsOf(s.hunts[s.hunt.map])), counts = useGame(s => !!s.hunt.day && s.daily.days.includes(s.hunt.day));
  const next = hunt.own ? undefined : MEDALS[medals];
  return (
    <section className="missions" aria-label="Hunt so far">
      <header>
        <p className="kicker">{hunt.day ? "Today's hunt" : 'Endless hunt'} · {levelById(hunt.map)!.title}</p>
        <h3>{e.cleared} {e.cleared === 1 ? 'wave' : 'waves'} survived</h3>
        <p className="now">{e.score.toLocaleString()} points</p>
      </header>
      <ul>
        {next && <li><i className="medal" aria-hidden="true" /><em>{next.title} medal</em><span>{e.cleared} of {next.waves} waves</span></li>}
        {hunt.day && <li className={counts ? 'got' : ''}><i aria-hidden="true">★</i><em>Today counts</em><span>{counts ? 'Done' : `${e.cleared} of ${DAY_WAVES} waves`}</span></li>}
        <PerkRows />
      </ul>
    </section>
  );
}

function PerkRows() {
  const e = useGame(s => s.engine), taken = PERKS.filter(p => e.perks[p.name]);
  const left = (p: Perk) => p.name === 'guard' ? (e.guard ? `${e.guard} left` : 'Used up') : p.name === 'revive' ? (e.revives ? 'Ready' : 'Used')
    : p.name === 'double' ? (e.doubleUntil >= e.wave + (e.cleared === e.wave ? 1 : 0) ? `Until wave ${e.doubleUntil}` : 'Over') : p.most > 1 && Number.isFinite(p.most) ? `×${e.perks[p.name]}` : p.name === 'mend' ? 'Done' : 'On';
  if (!taken.length) return <li><i aria-hidden="true">+</i><em>Next reward</em><span>After wave {(Math.floor(e.cleared / REWARD_EVERY) + 1) * REWARD_EVERY}</span></li>;
  return taken.map(p => <li key={p.name} className="got"><i aria-hidden="true">+</i><em>{p.title}</em><span>{left(p)}</span></li>);
}
