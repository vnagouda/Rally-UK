export interface BookingRulesParams {
  audience: "member" | "visitor";
  targetDateLocal: string; // YYYY-MM-DD
  todayLocal: string; // YYYY-MM-DD
  nowTimeLocal: string; // HH:mm:ss
  advanceDaysAllowed?: number;
  releaseTimeLocal?: string; // HH:mm:ss
  existingAdvanceBookingsToday?: number;
  isPeak?: boolean;
  firstHourPeakBookingsCount?: number;
}

export interface BookingRulesResult {
  allowed: boolean;
  reason?:
    | "DATE_IN_PAST"
    | "OUTSIDE_BOOKING_WINDOW"
    | "RELEASE_TIME_NOT_REACHED"
    | "DAILY_LIMIT_EXCEEDED"
    | "FIRST_HOUR_PEAK_LIMIT_EXCEEDED";
}

function parseTimeToSeconds(timeStr: string): number {
  const parts = timeStr.split(":").map(Number);
  const hours = parts[0] ?? 0;
  const minutes = parts[1] ?? 0;
  const seconds = parts[2] ?? 0;
  return hours * 3600 + minutes * 60 + seconds;
}

/**
 * Booking Rules Engine (Spec §6.4, R-RULE-1..7)
 */
export function evaluateBookingRules(params: BookingRulesParams): BookingRulesResult {
  const advanceDays = params.advanceDaysAllowed ?? (params.audience === "member" ? 14 : 0);
  const releaseTime = params.releaseTimeLocal ?? "11:00:00";

  // Calculate day difference
  const targetDate = new Date(params.targetDateLocal).getTime();
  const today = new Date(params.todayLocal).getTime();
  const diffDays = Math.round((targetDate - today) / (1000 * 60 * 60 * 24));

  if (diffDays < 0) {
    return { allowed: false, reason: "DATE_IN_PAST" };
  }

  if (diffDays > advanceDays) {
    return { allowed: false, reason: "OUTSIDE_BOOKING_WINDOW" };
  }

  // If on the furthest allowed advance day, enforce release time (R-RULE-1)
  if (diffDays === advanceDays && advanceDays > 0) {
    if (params.nowTimeLocal < releaseTime) {
      return { allowed: false, reason: "RELEASE_TIME_NOT_REACHED" };
    }
  }

  // Daily advance booking cap (R-RULE-2: WRFC max 2 advance bookings)
  if (diffDays > 0 && (params.existingAdvanceBookingsToday ?? 0) >= 2) {
    return { allowed: false, reason: "DAILY_LIMIT_EXCEEDED" };
  }

  // First-hour peak quota (R-RULE-3: within 60 min after release_time, max 1 peak booking per user)
  if (
    diffDays === advanceDays &&
    params.isPeak &&
    (params.firstHourPeakBookingsCount ?? 0) >= 1
  ) {
    const releaseSec = parseTimeToSeconds(releaseTime);
    const nowSec = parseTimeToSeconds(params.nowTimeLocal);
    // Window: [releaseTime, releaseTime + 60m] (e.g. between 11:00:00 and 12:00:00)
    const isWithinFirstHour = nowSec >= releaseSec && nowSec <= releaseSec + 3600;

    if (isWithinFirstHour) {
      return { allowed: false, reason: "FIRST_HOUR_PEAK_LIMIT_EXCEEDED" };
    }
  }

  return { allowed: true };
}
