import { useEffect, useRef, useState } from 'react';
import { useGame } from '../game/store';
import { levelById } from '../levels';
import { PAGES, STORIES } from '../story';

/** Journal pages picked up on the field, readable any time from the map. */
export function Journal() {
  const found = useGame(s => s.pages);
  const { openMap } = useGame.getState();
  const [openId, setOpenId] = useState(() => PAGES.find(p => found.includes(p.id))?.id ?? null);
  const page = PAGES.find(p => p.id === openId && found.includes(p.id));
  const reader = useRef<HTMLElement>(null), back = useRef<HTMLButtonElement>(null);
  useEffect(() => { back.current?.focus({ preventScroll: true }); }, []);
  const open = (id: string) => {
    setOpenId(id);
    // On a narrow screen the page is below the list.
    requestAnimationFrame(() => reader.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }));
  };
  const count = PAGES.filter(p => found.includes(p.id)).length;
  return (
    <section className="overlay journal" aria-label="Journal">
      <header className="map-top">
        <button ref={back} className="ghost back" onClick={openMap}>‹ Map</button>
        <h2>Journal</h2>
        <p className="hint">{count} of {PAGES.length} pages found</p>
      </header>
      <nav className="pages" aria-label="Pages">
        {STORIES.filter(s => s.journal?.length).map(s => {
          const level = levelById(s.level);
          return (
            <div key={s.level} className="page-group">
              <h3>{level ? `${level.number} · ${level.title}` : s.level}</h3>
              <ul>
                {s.journal!.map(p => found.includes(p.id) ? (
                  <li key={p.id}><button className={'page-link' + (p.id === page?.id ? ' open' : '')} aria-pressed={p.id === page?.id} onClick={() => open(p.id)}>{p.title}</button></li>
                ) : (
                  <li key={p.id}><span className="page-link missing">Not found yet</span></li>
                ))}
              </ul>
            </div>
          );
        })}
      </nav>
      <article className="paper" ref={reader} aria-live="polite">
        {page ? <>
          <h3>{page.title}</h3>
          <p className="by">{page.by}</p>
          {page.text.map((t, i) => <p key={i}>{t}</p>)}
        </> : <p className="empty">Pages lie out on the field in each level. Type the word written on one to pick it up.</p>}
      </article>
    </section>
  );
}
