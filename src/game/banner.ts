import type { GameEngine } from '../engine/engine';

/** The big text when a wave starts. */
/** The big text in a boss fight: as it starts, at each phase ("Song 2 of 3"), and when a phase is won. */
export function bossBanner(engine: GameEngine, e: { type: 'boss'; phase: number; first: boolean } | { type: 'bossHurt'; phase: number }): string {
  const boss = engine.plan.boss!, all = boss.phases.length, Name = boss.phaseName[0]!.toUpperCase() + boss.phaseName.slice(1);
  if (e.type === 'bossHurt') return `${Name} ${e.phase} of ${all} stopped`;
  const which = e.phase === all ? `last ${boss.phaseName}` : `${boss.phaseName} ${e.phase} of ${all}`;
  return e.first ? `${boss.room}: ${which}` : which[0]!.toUpperCase() + which.slice(1);
}

export function waveBanner(engine: GameEngine, wave: number): string {
  const total = engine.totalWaves;
  if (total && wave === total) return 'Final wave';
  return total ? `Wave ${wave} of ${total}` : 'Wave ' + wave;
}
