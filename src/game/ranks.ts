// Ranks: earned by every zombie ever put down, in the story and in endless hunts, on every device.

export interface Rank { title: string; kills: number }
export const RANKS: readonly Rank[] = [
  { title: 'Survivor', kills: 0 }, { title: 'Lookout', kills: 50 }, { title: 'Scout', kills: 150 }, { title: 'Hunter', kills: 350 },
  { title: 'Tracker', kills: 700 }, { title: 'Marksman', kills: 1200 }, { title: 'Warden', kills: 2000 }, { title: 'Veteran', kills: 3500 },
  { title: 'Night stalker', kills: 6000 }, { title: 'Legend', kills: 10000 },
];

/** The rank these kills earn, the one after it, and how far along the way there is, 0 to 1. */
export function rankOf(kills: number): { rank: Rank; number: number; next?: Rank; part: number } {
  let i = 0;
  while (i + 1 < RANKS.length && kills >= RANKS[i + 1]!.kills) i++;
  const rank = RANKS[i]!, next = RANKS[i + 1];
  return { rank, number: i + 1, next, part: next ? (kills - rank.kills) / (next.kills - rank.kills) : 1 };
}
