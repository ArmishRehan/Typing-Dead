import type { GameEngine } from '../engine/engine';

/** The big text when a wave starts. */
export function waveBanner(engine: GameEngine, wave: number): string {
  const total = engine.totalWaves;
  if (total && wave === total) return 'Final wave';
  if (engine.zombies.some(z => z.kind.giant)) return `Wave ${wave}: a giant`;
  return total ? `Wave ${wave} of ${total}` : 'Wave ' + wave;
}
