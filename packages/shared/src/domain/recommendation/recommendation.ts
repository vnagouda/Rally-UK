export interface SearchScoreParams {
  levelScore: number; // 0..1
  distanceScore: number; // 0..1
  timeScore: number; // 0..1
  socialScore: number; // 0..1
}

/**
 * Search Recommendation Scorer (Spec §9.8)
 */
export function calculateSearchScore(params: SearchScoreParams): number {
  const score =
    0.35 * params.levelScore +
    0.3 * params.distanceScore +
    0.2 * params.timeScore +
    0.15 * params.socialScore;
  return Math.round(score * 100) / 100;
}

export interface GameSearchResultItem {
  id: string;
  startUtc: string;
  minLevel: number;
  maxLevel: number;
  distanceMiles: number;
  radiusMiles: number;
  spotsAvailable: number;
  totalCapacity: number;
  hostAttendancePct?: number;
  isHostNew?: boolean;
}

export function rankSearchResults<T extends GameSearchResultItem>(
  games: T[],
  playerProfile: { effectiveLevel: number; fitsLevelOnly?: boolean },
  nowUtc: Date | string = new Date()
): Array<T & { searchScore: number }> {
  const nowMs = new Date(nowUtc).getTime();
  const scored: Array<T & { searchScore: number }> = [];

  for (const game of games) {
    // 1. Level match & exclusion filter (Spec §9.8)
    let levelScore: number;
    if (playerProfile.effectiveLevel >= game.minLevel && playerProfile.effectiveLevel <= game.maxLevel) {
      levelScore = 1.0;
    } else if (
      !playerProfile.fitsLevelOnly &&
      playerProfile.effectiveLevel >= game.minLevel - 0.5 &&
      playerProfile.effectiveLevel <= game.maxLevel + 0.5
    ) {
      levelScore = 0.5;
    } else {
      // Excluded: outside range or outside permitted tolerance when fitsLevelOnly is enabled
      continue;
    }

    // 2. Distance match: 1 - d/radius
    const radius = Math.max(0.1, game.radiusMiles);
    const distanceScore = Math.max(0, Math.min(1, 1 - game.distanceMiles / radius));

    // 3. Time match: 1 within 48h, decaying linearly to 0 at 14 days (336 hours)
    const startMs = new Date(game.startUtc).getTime();
    const hoursUntilStart = Math.max(0, (startMs - nowMs) / (1000 * 60 * 60));
    let timeScore = 0;
    if (hoursUntilStart <= 48) {
      timeScore = 1.0;
    } else if (hoursUntilStart >= 336) {
      timeScore = 0.0;
    } else {
      timeScore = Math.max(0, Math.min(1, 1 - (hoursUntilStart - 48) / (336 - 48)));
    }

    // 4. Social match: 0.5 * fill_ratio + 0.5 * host_reliability
    const fillRatio = Math.max(0, (game.totalCapacity - game.spotsAvailable) / Math.max(1, game.totalCapacity));
    const hostRel = game.isHostNew ? 0.8 : (game.hostAttendancePct ?? 100) / 100;
    const socialScore = 0.5 * fillRatio + 0.5 * hostRel;

    const searchScore = calculateSearchScore({
      levelScore,
      distanceScore,
      timeScore,
      socialScore,
    });

    scored.push({ ...game, searchScore });
  }

  // Sort descending by score, tie-break by soonest start time (ascending)
  return scored.sort((a, b) => {
    if (b.searchScore !== a.searchScore) {
      return b.searchScore - a.searchScore;
    }
    return new Date(a.startUtc).getTime() - new Date(b.startUtc).getTime();
  });
}
