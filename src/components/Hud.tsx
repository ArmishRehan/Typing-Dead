import { CONFIG } from '../engine/config';
import { useGame } from '../game/store';

export function Hud() {
  const { score, multiplier, wpm, goalLabel, goal, lives, streak, streakGoal, streakMet, boss, bossHealth, bossPhase, bossPhases, bossPhaseName } = useGame(s => s.hud);
  const muted = useGame(s => s.muted);
  const phase = useGame(s => s.phase);
  const view = useGame(s => s.view);
  const { toggleMute, pause, toggleView } = useGame.getState();
  return (
    <header id="hud">
      <div className="stat"><span>Score</span><b data-testid="score">{score.toLocaleString()}</b></div>
      <div className="stat streak">
        <span>Streak</span>
        <b data-testid="streak" aria-label={streakGoal && !streakMet ? `${streak} of ${streakGoal} kills in a row for a star, score times ${multiplier}`
          : `${streak} kills in a row${streakMet ? ', star earned' : ''}, score times ${multiplier}`}>
          <span className={streakMet ? 'met' : ''}>{streak}{streakGoal && !streakMet ? <small>/{streakGoal}</small> : null}{streakMet ? <small> ★</small> : null}</span>
          <em className={multiplier > 1 ? 'hot' : ''}>x{multiplier}</em>
        </b>
      </div>
      <div className="stat"><span>WPM</span><b>{wpm}</b></div>
      {boss ? (
        // In a boss fight its health takes the place of the wave count: how much of its phrases is left, and which phase.
        <div className="stat goal boss">
          <span><em>{boss}</em> <small>{bossPhase}/{bossPhases}</small></span>
          <b data-testid="boss" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(bossHealth * 100)}
            aria-label={`${boss}: ${Math.round(bossHealth * 100)}% left, ${bossPhaseName} ${bossPhase} of ${bossPhases}`}>
            <i style={{ width: `${bossHealth * 100}%` }} />
          </b>
        </div>
      ) : <div className="stat goal"><span>{goalLabel}</span><b data-testid="goal">{goal}</b></div>}
      <div className="stat fence">
        <span>Fence</span>
        <b id="hud-lives" role="img" aria-label={`Fence strength ${lives} of ${CONFIG.lives}`}>
          {Array.from({ length: CONFIG.lives }, (_, i) => <i key={i} className={i < lives ? '' : 'lost'} />)}
        </b>
      </div>
      <button className="icon view" aria-label={view === 'first' ? 'Switch to third person' : 'Switch to first person'}
        title="Switch view (Tab)" onClick={e => { toggleView(); e.currentTarget.blur(); }}>{view === 'first' ? '1P' : '3P'}</button>
      <button className={'icon mute' + (muted ? ' off' : '')} aria-label={muted ? 'Turn sound on' : 'Mute sound'}
        onClick={e => { toggleMute(); e.currentTarget.blur(); }}>♪</button>
      <button className="icon" aria-label="Pause" disabled={phase !== 'playing'} onClick={pause}>II</button>
    </header>
  );
}
