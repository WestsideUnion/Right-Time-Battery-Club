export const POINTS_PER_REWARD = 4;
export const REWARD_CYCLE_LENGTH = POINTS_PER_REWARD + 1; // 5th battery change resets points back to 0
export const REWARD_DISCOUNT_AMOUNT = 25;

export interface RewardsSummary {
    totalBatteryChanges: number;
    currentPoints: number;      // 0..4 (resets to 0 on 5th, 10th, 15th, ...)
    cycleIndex: number;         // 0 for 0..4, 1 for 5..9, 2 for 10..14, ...
    completedCycles: number;    // Number of times the 5th scan reset the cycle
    hasRewardOffer: boolean;    // True when currentPoints === 4
    stampsFilled: number;       // 0..4 visual stamp slots
    pointsToNextOffer: number;  // 1..4 remaining until offer, or 0 when unlocked
}

export function calculateRewards(totalBatteryChanges: number): RewardsSummary {
    const safeTotal = Math.max(0, Math.floor(totalBatteryChanges));
    const cycleIndex = Math.floor(safeTotal / REWARD_CYCLE_LENGTH);
    const currentPoints = safeTotal % REWARD_CYCLE_LENGTH;
    const hasRewardOffer = currentPoints === POINTS_PER_REWARD;
    const pointsToNextOffer = hasRewardOffer ? 0 : POINTS_PER_REWARD - currentPoints;

    return {
        totalBatteryChanges: safeTotal,
        currentPoints,
        cycleIndex,
        completedCycles: cycleIndex,
        hasRewardOffer,
        stampsFilled: currentPoints,
        pointsToNextOffer,
    };
}
