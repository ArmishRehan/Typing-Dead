import { glassSound, hush, sound, story } from '../audio/sound';
import type { GameEngine } from '../engine/engine';
import { storyOf } from '../story';
import { useGame } from './store';

/** Sound, vibration and HUD reactions shared by the 3D and flat versions. */
export function connectEvents(engine: GameEngine): () => void {
  // The Announcer is behind glass: a murmur with no words in it instead of a song, and glass instead of voices.
  const glass = engine.plan.boss?.look === 'announcer';
  // While a boss is up and singing, its song goes on as one long hymn, never cut into pieces: it stops when the game
  // pauses, between songs (the boss rests) and when the boss is beaten, and starts again after.
  let chanting = false;
  const quiet = () => { if (glass) story.readerStop(); else story.choirStop(); };
  const chant = window.setInterval(() => {
    const want = !!engine.boss && !engine.bossDown && !engine.over && !engine.bossResting && useGame.getState().phase === 'playing';
    if (want && !chanting) { if (glass) story.reader(600); else story.choir(600); }
    if (!want && chanting) quiet();
    chanting = want;
  }, 250);
  // One coming from behind: Rook's heart beats, louder and faster the nearer it is, until it is shot.
  let beatIn = 0;
  const pulse = window.setInterval(() => {
    let near = -1;
    for (const z of engine.zombies) if (z.behind && !z.doomed) near = Math.max(near, Math.min(1, z.p));
    if (near < 0 || engine.over || useGame.getState().phase !== 'playing') { beatIn = 0; return; }
    beatIn -= 0.05;
    if (beatIn > 0) return;
    story.pulse(near);
    beatIn = 1.15 - near * 0.7;
  }, 50);
  const stop = engine.on(e => {
    // At the boss's door the level's boss scene plays: always on the way from the waves, and coming back from a
    // checkpoint only if it has never been seen. The game waits at the door meanwhile.
    if (e.type === 'bossAhead') {
      const s = useGame.getState(), scene = s.story && !s.endless ? storyOf(s.levelId)?.boss : undefined;
      if (scene && (!e.resumed || !s.seen.includes(scene.id))) {
        queueMicrotask(() => { if (useGame.getState().phase === 'playing' && useGame.getState().engine === engine) useGame.getState().playScene(scene.id, 'resume'); });
      }
    }
    if (e.type === 'bossDown') hush();
    if (e.type === 'over' || e.type === 'won') {
      if (engine.boss) hush();
      sound[e.type]();
      useGame.getState().finish();
      return;
    }
    if (e.type === 'cleared') { if (useGame.getState().saveMedal()) sound.medal(); else sound.cleared(); return; }
    if (e.type === 'bite' && e.blocked) { sound.blocked(); return; }
    if (e.type === 'checkpoint') useGame.getState().saveCheckpoint();
    if (e.type === 'page') useGame.getState().findPage(e.id);
    if (e.type === 'kill') { if (glass && e.bullet.zombie.kind.boss) { if (engine.bossDown) glassSound.shatter(); else glassSound.crack(); } }
    else if (glass && (e.type === 'boss' || e.type === 'bossHurt')) glassSound[e.type]();
    // His glass breaks when the last word lands, a moment after it is typed.
    else if (e.type !== 'phraseHit' && !(glass && e.type === 'bossDown')) sound[e.type]();
    if (e.type === 'blast') navigator.vibrate?.(200);
    if (e.type === 'bite' || e.type === 'survivorShot' || e.type === 'bossRead') navigator.vibrate?.(120);
    if (e.type === 'shot' || e.type === 'bite' || e.type === 'miss' || e.type === 'saved' || e.type === 'survivorShot' || e.type === 'perk' || e.type === 'giantDown' || e.type === 'revived' || e.type === 'boss' || e.type === 'bossRead' || e.type === 'bossDown') useGame.getState().syncHud();
  });
  return () => { clearInterval(chant); clearInterval(pulse); if (chanting) quiet(); stop(); };
}
