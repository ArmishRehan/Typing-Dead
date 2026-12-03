import { CONFIG } from './config';

export function multiplier(streak: number): number {
  return Math.min(CONFIG.maxMultiplier, 1 + Math.floor(streak / CONFIG.killsPerMultiplier));
}

/** Letters x 10, up to double for fast typing, then streak and difficulty multipliers. */
export function wordScore(letters: number, seconds: number, mult: number, modeScore: number): number {
  // The first letter starts the clock, so it does not count towards speed.
  const wordWpm = (letters - 1) / 5 / (Math.max(0.15, seconds) / 60);
  const speedBonus = Math.min(1, Math.max(0, wordWpm / 100));
  return Math.round(letters * CONFIG.pointsPerLetter * (1 + speedBonus) * mult * modeScore);
}

export function wpm(correctLetters: number, seconds: number): number {
  return seconds < 1 ? 0 : Math.round(correctLetters / 5 / (seconds / 60));
}

export function accuracy(correct: number, total: number): number {
  return total ? Math.round((correct / total) * 100) : 0;
}
