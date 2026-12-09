/**
 * Dhaage (threads) economy. Pure functions so they are trivially unit-testable.
 */
export const START_DHAAGE = 5;

/** Cost of hint tier 1, 2, 3 (tier 3 is the full answer). */
export const HINT_COSTS = [1, 2, 3] as const;
export type HintTier = 1 | 2 | 3;

export const REWARDS = {
  solve: 1,
  firstTryBonus: 1,
  dailyBonus: 2,
  rewardedAd: 3,
} as const;

export interface SolveRewardInput {
  /** True the first time this level is ever solved. Replays pay nothing. */
  firstSolve: boolean;
  /** Solved with zero wrong taps. */
  firstTry: boolean;
  /** This solve completed today's Daily Trap for the first time today. */
  dailyFirstToday: boolean;
}

export function solveReward({ firstSolve, firstTry, dailyFirstToday }: SolveRewardInput): number {
  let total = 0;
  if (firstSolve) {
    total += REWARDS.solve;
    if (firstTry) total += REWARDS.firstTryBonus;
  }
  if (dailyFirstToday) total += REWARDS.dailyBonus;
  return total;
}

export function hintCost(tier: HintTier): number {
  return HINT_COSTS[tier - 1];
}

export type BuyHintResult =
  | { ok: true; balance: number; revealed: number; spent: number }
  | { ok: false; reason: 'owned' | 'locked' | 'insufficient' };

/**
 * Attempt to reveal a hint tier.
 * @param balance current Dhaage
 * @param revealed how many tiers are already revealed for this level (0..3)
 * @param tier tier the player tapped
 * @param free some levels (e.g. the Jaal chapter) make hints free
 */
export function buyHint(balance: number, revealed: number, tier: HintTier, free = false): BuyHintResult {
  if (tier <= revealed) return { ok: false, reason: 'owned' };
  if (tier !== revealed + 1) return { ok: false, reason: 'locked' };
  const cost = free ? 0 : hintCost(tier);
  if (balance < cost) return { ok: false, reason: 'insufficient' };
  return { ok: true, balance: balance - cost, revealed: tier, spent: cost };
}
