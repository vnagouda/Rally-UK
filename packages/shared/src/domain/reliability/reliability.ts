export type AttendanceOutcome = "attended" | "late_drop" | "no_show";
export type ReliabilityTierStatus = "NEW" | "NORMAL" | "REQUEST_ONLY" | "SUSPENDED";

export interface ReliabilityResult {
  reliabilityPct: number;
  status: ReliabilityTierStatus;
  suspensionDays: number;
  canInstantJoin: boolean;
}

/**
 * Reliability Calculator & Gating (Spec §6.10, R-REL-1..4)
 */
export function calculateReliability(
  history: AttendanceOutcome[],
  recentNoShows30d = 0
): ReliabilityResult {
  const slice = history.slice(0, 20); // last 20 committed games (R-REL-1)

  if (slice.length < 3) {
    return {
      reliabilityPct: 100,
      status: "NEW",
      suspensionDays: 0,
      canInstantJoin: true,
    };
  }

  const attended = slice.filter((x) => x === "attended").length;
  const lateDrops = slice.filter((x) => x === "late_drop").length;
  const noShows = slice.filter((x) => x === "no_show").length;
  const total = attended + lateDrops + noShows;

  const pct = Math.round((attended / total) * 1000) / 10;

  // Gating evaluation in order of severity (R-REL-2)
  if (pct < 50.0) {
    return {
      reliabilityPct: pct,
      status: "SUSPENDED",
      suspensionDays: 14,
      canInstantJoin: false,
    };
  }

  if (recentNoShows30d >= 2) {
    return {
      reliabilityPct: pct,
      status: "SUSPENDED",
      suspensionDays: 7,
      canInstantJoin: false,
    };
  }

  if (pct < 70.0) {
    return {
      reliabilityPct: pct,
      status: "REQUEST_ONLY",
      suspensionDays: 0,
      canInstantJoin: false,
    };
  }

  return {
    reliabilityPct: pct,
    status: "NORMAL",
    suspensionDays: 0,
    canInstantJoin: true,
  };
}
