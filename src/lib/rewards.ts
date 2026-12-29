export const POINTS_PER_FREE_BATTERY = 4;

export interface RewardsSummary {
    earnedPoints: number;
    redeemedCount: number;
    redeemedPoints: number;
    availablePoints: number;
    freeOffersAvailable: number;
    stampsFilled: number;
    pointsToNextOffer: number;
}

export function calculateRewards(earnedPoints: number, redeemedPoints = 0): RewardsSummary {
    const safeEarned = Math.max(0, Math.floor(earnedPoints));
    const safeRedeemed = Math.max(0, Math.floor(redeemedPoints));
    const availablePoints = Math.max(0, safeEarned - safeRedeemed);
    const redeemedCount = Math.floor(safeRedeemed / POINTS_PER_FREE_BATTERY);
    const freeOffersAvailable = Math.floor(availablePoints / POINTS_PER_FREE_BATTERY);

    const remainder = availablePoints % POINTS_PER_FREE_BATTERY;
    const stampsFilled =
        freeOffersAvailable > 0 && remainder === 0
            ? POINTS_PER_FREE_BATTERY
            : remainder;
    const pointsToNextOffer =
        freeOffersAvailable > 0 && remainder === 0
            ? 0
            : POINTS_PER_FREE_BATTERY - remainder;

    return {
        earnedPoints: safeEarned,
        redeemedCount,
        redeemedPoints: safeRedeemed,
        availablePoints,
        freeOffersAvailable,
        stampsFilled,
        pointsToNextOffer,
    };
}
