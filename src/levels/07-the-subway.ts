import type { LevelDef } from './types';

export default {
  id: 'the-subway',
  number: 7,
  title: 'The Subway',
  place: 'Kessler Avenue station, the City Line',
  story: "The city is overrun above ground. The only way across is under it, along the tracks of the City Line. An evacuation train for Camp Ardent stopped here on Sunday night and never left.",
  brief: "Follow the tracks east, Rook. Some of them crawl now, and down there they can come from behind.",
  goal: 'Cross Kessler Avenue',
  scenery: 'subway',
  objective: { type: 'waves' },
  // Crawlers in every wave (never the first one out, at most three at once: CONFIG.crawl). From wave 2, some come from
  // behind, out of the tunnel Rook came down: one at a time, shown in the Behind bar (CONFIG.behind).
  waves: [
    { count: 7, mix: { walker: 1 }, crawlers: 2, speed: 0.9 },
    { count: 8, mix: { walker: 1, runner: 0.3 }, crawlers: 2, behind: 1, speed: 0.95 },
    { count: 10, mix: { walker: 1, runner: 0.35, brute: 0.2 }, crawlers: 3, behind: 2 },
    { count: 11, mix: { walker: 0.9, runner: 0.4, brute: 0.3 }, crawlers: 3, behind: 2, speed: 1.03 },
    { count: 12, mix: { walker: 0.8, runner: 0.5, brute: 0.4 }, crawlers: 3, behind: 3, speed: 1.06 },
    { count: 14, mix: { walker: 0.7, runner: 0.55, brute: 0.5 }, crawlers: 4, behind: 4, speed: 1.1, gap: 0.95 },
  ],
  checkpoints: [3, 5],
  stars: [{ type: 'clear' }, { type: 'accuracy', min: 90 }, { type: 'behind' }],
} satisfies LevelDef;
