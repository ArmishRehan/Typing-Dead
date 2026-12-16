import type { SoundGroup } from '../audio/sound';
import { tryOut } from '../audio/sound';
import { useGame } from '../game/store';

const GROUPS: [SoundGroup, string][] = [['all', 'All sound'], ['shots', 'Gunshots'], ['voices', 'Voices'], ['effects', 'Effects'], ['music', 'Music']];

/** How loud each group of sounds is. Letting go of a slider plays a short sound of its group. */
export function Volumes() {
  const volumes = useGame(s => s.volumes), muted = useGame(s => s.muted);
  const { setVolume, toggleMute } = useGame.getState();
  return (
    <fieldset className="volumes">
      <legend>Sound{muted && <> is off. <button onClick={toggleMute}>Turn it on</button></>}</legend>
      {GROUPS.map(([group, label]) => {
        const percent = Math.round(volumes[group] * 100);
        return (
          <label key={group}><span>{label}</span>
            <input type="range" min={0} max={100} step={5} value={percent} aria-label={label} aria-valuetext={`${percent}%`} style={{ '--v': `${percent}%` } as React.CSSProperties}
              onChange={e => setVolume(group, Number(e.target.value) / 100)} onPointerUp={() => tryOut(group)} onKeyUp={e => { if (e.key.startsWith('Arrow')) tryOut(group); }} />
            <output>{percent}%</output>
          </label>
        );
      })}
    </fieldset>
  );
}
