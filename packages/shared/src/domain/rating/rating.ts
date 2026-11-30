export interface RatingInput {
  rating: number; // 1-7
  ageDays?: number;
  raterGamesPlayed?: number;
  raterAccountAgeDays?: number;
  isSuspended?: boolean;
  isHeld?: boolean;
  playedTogetherCountLast10?: number;
}

export interface BayesianRatingResult {
  communityLevel: number | null;
  effectiveLevel: number;
  raterCount: number;
  isEstablished: boolean;
}

/**
 * Peer-rating Bayesian Shrinkage (Spec §6.9.2, Rules R-RAT-1..11)
 */
export function updateBayesianRating(
  selfLevel: number,
  ratings: RatingInput[]
): BayesianRatingResult {
  const k = 2; // prior weight

  // Exclude held ratings from sample size, median, and weighting (R-RAT-4, R-RAT-5)
  const eligibleRatings = ratings.filter((r) => !r.isHeld);
  const n = eligibleRatings.length;

  if (n === 0) {
    return {
      communityLevel: null,
      effectiveLevel: selfLevel,
      raterCount: 0,
      isEstablished: false,
    };
  }

  // Median for outlier factor computed strictly over eligible ratings
  const sortedScores = eligibleRatings.map((r) => r.rating).sort((a, b) => a - b);
  const median =
    n % 2 === 0
      ? (sortedScores[n / 2 - 1]! + sortedScores[n / 2]!) / 2
      : sortedScores[Math.floor(n / 2)]!;

  let weightedSum = 0;
  let totalWeight = 0;
  let activeRaterCount = 0;

  for (const r of eligibleRatings) {
    // Recency weight: 0.5^(ageDays / 120), min 0.10
    const ageDays = r.ageDays ?? 0;
    const wRecency = Math.max(0.1, Math.pow(0.5, ageDays / 120));

    // Rater trust: 0 if suspended, 0.5 if games < 3 or account < 14d, else 1.0
    let wTrust = 1.0;
    if (r.isSuspended) {
      wTrust = 0.0;
    } else if ((r.raterGamesPlayed ?? 10) < 3 || (r.raterAccountAgeDays ?? 30) < 14) {
      wTrust = 0.5;
    }

    // Outlier factor: 0.25 if n >= 5 and |rating - median| > 2, else 1.0
    let wOutlier = 1.0;
    if (n >= 5 && Math.abs(r.rating - median) > 2) {
      wOutlier = 0.25;
    }

    // Anti-clique factor: 0.5 if pair played together in > 50% of last 10 games
    let wClique = 1.0;
    if ((r.playedTogetherCountLast10 ?? 0) > 5) {
      wClique = 0.5;
    }

    const weight = wRecency * wTrust * wOutlier * wClique;
    if (weight > 0) {
      weightedSum += weight * r.rating;
      totalWeight += weight;
      activeRaterCount++;
    }
  }

  const communityRaw = (k * selfLevel + weightedSum) / (k + totalWeight);
  const communityLevel = Math.round(communityRaw * 100) / 100;

  // Activated only when distinct raters >= 3 (R-RAT-3)
  if (activeRaterCount >= 3) {
    // Rounds to nearest 0.5
    const effectiveLevel = Math.round(communityLevel * 2) / 2;
    return {
      communityLevel,
      effectiveLevel,
      raterCount: activeRaterCount,
      isEstablished: true,
    };
  }

  return {
    communityLevel: null,
    effectiveLevel: selfLevel,
    raterCount: activeRaterCount,
    isEstablished: false,
  };
}

/**
 * Match Result Bayesian/Elo Updater (Spec §6.9.4 & Dispatch Focus 3)
 * Implements 5-factor weighting formula.
 */
export interface MatchPlayerState {
  userId: string;
  rating: number; // e.g. 1500 or 1.0..7.0
  rd?: number; // rating deviation / uncertainty
  gamesPlayed?: number;
}

export interface MatchResultInput {
  format: "singles" | "doubles" | "casual";
  setsCompleted: number;
  setsScheduled: number;
  pointsWonA: number;
  pointsWonB: number;
  daysSinceMatch?: number;
}

export function updateBayesianRatingFromMatch(
  playerA: MatchPlayerState,
  playerB: MatchPlayerState,
  match: MatchResultInput
): { newRatingA: number; newRatingB: number; factorWeights: Record<string, number> } {
  // 1. Match format weight
  const formatWeight = match.format === "singles" ? 1.0 : match.format === "doubles" ? 0.8 : 0.5;

  // 2. Completeness factor
  const completeness = Math.max(0.1, Math.min(1.0, match.setsCompleted / Math.max(1, match.setsScheduled)));

  // 3. Outcome margin weight
  const totalPoints = Math.max(1, match.pointsWonA + match.pointsWonB);
  const pointDiff = Math.abs(match.pointsWonA - match.pointsWonB);
  const marginWeight = Math.min(1.5, Math.max(0.5, 0.5 + pointDiff / totalPoints));

  // 4. Recency decay
  const days = match.daysSinceMatch ?? 0;
  const recencyWeight = Math.max(0.1, Math.pow(0.5, days / 120));

  // 5. Shrinkage towards prior mean (sample size confidence)
  const gamesA = playerA.gamesPlayed ?? 1;
  const shrinkageA = Math.min(1.0, Math.sqrt(gamesA / 10)); // scales confidence up to 10 games

  const compositeWeight = formatWeight * completeness * marginWeight * recencyWeight;
  const expectedA = 1 / (1 + Math.pow(10, (playerB.rating - playerA.rating) / 400));
  const actualA = match.pointsWonA > match.pointsWonB ? 1.0 : match.pointsWonA < match.pointsWonB ? 0.0 : 0.5;

  const kFactor = 32 * compositeWeight * shrinkageA;
  const deltaA = Math.round(kFactor * (actualA - expectedA));

  return {
    newRatingA: playerA.rating + deltaA,
    newRatingB: playerB.rating - deltaA,
    factorWeights: {
      formatWeight,
      completeness,
      marginWeight,
      recencyWeight,
      compositeWeight,
    },
  };
}
