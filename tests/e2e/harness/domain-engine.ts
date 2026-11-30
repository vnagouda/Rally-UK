/**
 * Rally Pure Domain Engine Reference & Business Rules
 * Spec: §6.1, §6.4, §6.5, §6.8, §6.9.2, §6.10, §6.11, §6.12, §7.3
 */

export class InvalidPenceError extends Error {
  constructor(message = "Pence must be an integer") {
    super(message);
    this.name = "InvalidPenceError";
  }
}

export class NegativeMoneyError extends Error {
  constructor(message = "Money amount cannot be negative") {
    super(message);
    this.name = "NegativeMoneyError";
  }
}

export class InvalidStateTransitionError extends Error {
  constructor(entity: string, from: string, to: string) {
    super(`Invalid ${entity} transition from '${from}' to '${to}'`);
    this.name = "InvalidStateTransitionError";
  }
}

export class Money {
  readonly pence: number;
  readonly currency: string;

  private constructor(pence: number, currency = "GBP") {
    if (!Number.isInteger(pence)) {
      throw new InvalidPenceError(`Pence must be an integer, got: ${pence}`);
    }
    if (pence < 0) {
      throw new NegativeMoneyError(`Money amount cannot be negative: ${pence}`);
    }
    this.pence = pence;
    this.currency = currency;
  }

  static fromPence(pence: number, currency = "GBP"): Money {
    return new Money(pence, currency);
  }

  static zero(currency = "GBP"): Money {
    return new Money(0, currency);
  }

  add(other: Money): Money {
    if (this.currency !== other.currency) {
      throw new Error(`Currency mismatch: ${this.currency} vs ${other.currency}`);
    }
    return new Money(this.pence + other.pence, this.currency);
  }

  subtract(other: Money): Money {
    if (this.currency !== other.currency) {
      throw new Error(`Currency mismatch: ${this.currency} vs ${other.currency}`);
    }
    const diff = this.pence - other.pence;
    if (diff < 0) {
      throw new NegativeMoneyError(`Resulting money cannot be negative: ${diff}`);
    }
    return new Money(diff, this.currency);
  }

  multiply(scalar: number): Money {
    const result = Math.round(this.pence * scalar);
    return new Money(result, this.currency);
  }

  divide(divisor: number): Money {
    if (divisor === 0) {
      throw new Error("Cannot divide money by zero");
    }
    const result = Math.round(this.pence / divisor);
    return new Money(result, this.currency);
  }

  format(): string {
    const pounds = (this.pence / 100).toFixed(2);
    return `£${pounds}`;
  }

  formatApi(): string {
    const pounds = (this.pence / 100).toFixed(2);
    return `${this.currency} ${pounds}`;
  }

  equals(other: Money): boolean {
    return this.pence === other.pence && this.currency === other.currency;
  }
}

// -------------------------------------------------------------
// State Machine Transitions (Spec §7.3)
// -------------------------------------------------------------

const VALID_TRANSITIONS: Record<string, Record<string, string[]>> = {
  booking_status: {
    pending_payment: ["confirmed", "expired", "failed_slot_lost", "cancelled_by_user"],
    confirmed: ["cancelled_by_user", "cancelled_by_club", "completed"],
    expired: ["confirmed"], // R-HOLD-6 late webhook recovery
    failed_slot_lost: [],
    cancelled_by_user: [],
    cancelled_by_club: [],
    completed: [],
  },
  game_status: {
    draft: ["open", "cancelled"],
    open: ["full", "locked", "in_progress", "cancelled"],
    full: ["open", "locked", "in_progress", "cancelled"],
    locked: ["in_progress", "cancelled"],
    in_progress: ["completed", "cancelled"],
    completed: [],
    cancelled: [],
  },
  participant_status: {
    requested: ["approved_awaiting_payment", "declined"],
    approved_awaiting_payment: ["pending_payment", "expired"],
    pending_payment: ["confirmed", "expired"],
    confirmed: ["left", "removed", "attended", "no_show"],
    left: [],
    removed: [],
    declined: [],
    expired: [],
    attended: [],
    no_show: [],
  },
  split_status: {
    pending: ["paid", "forfeited"],
    paid: ["refunded_to_payer", "reimbursed_to_booker"],
    refunded_to_payer: [],
    reimbursed_to_booker: [],
    forfeited: [],
  },
  payment_status: {
    requires_payment_method: ["processing", "canceled"],
    processing: ["succeeded", "failed"],
    succeeded: [],
    failed: [],
    canceled: [],
  },
  waitlist_status: {
    waiting: ["offered", "left", "expired"],
    offered: ["accepted", "declined", "expired"],
    accepted: [],
    declined: [],
    expired: [],
    left: [],
  },
};

export function assertTransition(entity: string, from: string, to: string): void {
  const table = VALID_TRANSITIONS[entity];
  if (!table) {
    throw new Error(`Unknown entity state machine: ${entity}`);
  }
  const allowed = table[from];
  if (!allowed || !allowed.includes(to)) {
    throw new InvalidStateTransitionError(entity, from, to);
  }
}

// -------------------------------------------------------------
// Pro-Rata Slot Pricing & Split Model A (Spec §6.5, R-PRICE-1..4, R-SPLIT-3)
// -------------------------------------------------------------

export function calculateSlotPrice(hourlyRatePence: number, durationMinutes: number): number {
  if (hourlyRatePence < 0 || durationMinutes <= 0) {
    throw new Error("Invalid price calculation arguments");
  }
  return Math.round((hourlyRatePence * durationMinutes) / 60);
}

export function calculateJoinerShare(
  courtFeePence: number,
  totalPlayers: number,
  joinersWanted?: number
): { sharePence: number; bookerRemainderPence: number; totalReimbursedPence: number } {
  if (totalPlayers < 2) {
    throw new Error("Total players must be at least 2");
  }
  const joiners = joinersWanted ?? totalPlayers - 1;
  if (joiners >= totalPlayers || joiners < 1) {
    throw new Error("Invalid joiners wanted count");
  }

  // Split Model A: floor rounding
  const sharePence = Math.floor(courtFeePence / totalPlayers);
  const totalReimbursedPence = sharePence * joiners;
  const bookerRemainderPence = courtFeePence - totalReimbursedPence;

  return {
    sharePence,
    bookerRemainderPence,
    totalReimbursedPence,
  };
}

// -------------------------------------------------------------
// Tiered Cancellation Refund Engine (Spec §6.8, R-CAN-1..7)
// -------------------------------------------------------------

export interface CancellationTier {
  hoursBeforeStart: number;
  refundPercentage: number;
}

export function evaluateCancellationRefund(params: {
  startsAt: Date | string;
  cancelledAt: Date | string;
  bookedAt: Date | string;
  courtFeePence: number;
  reimbursementsAlreadyMadePence?: number;
  tiers?: CancellationTier[];
  graceMinutes?: number;
}): {
  effectiveRefundPct: number;
  bookerRefundPence: number;
  joinerRefundPence: number;
  isGracePeriod: boolean;
} {
  const startsAt = new Date(params.startsAt).getTime();
  const cancelledAt = new Date(params.cancelledAt).getTime();
  const bookedAt = new Date(params.bookedAt).getTime();
  const graceMinutes = params.graceMinutes ?? 15;
  const tiers = params.tiers ?? [{ hoursBeforeStart: 48, refundPercentage: 100 }];

  const hoursBeforeStart = (startsAt - cancelledAt) / (1000 * 60 * 60);
  const minutesSinceBooked = (cancelledAt - bookedAt) / (1000 * 60);

  const reimbursements = params.reimbursementsAlreadyMadePence ?? 0;
  const netPaid = Math.max(0, params.courtFeePence - reimbursements);

  // Grace period rule: within graceMinutes AND startsAt - cancelledAt > 2 hours
  if (minutesSinceBooked <= graceMinutes && hoursBeforeStart > 2.0) {
    return {
      effectiveRefundPct: 100,
      bookerRefundPence: netPaid,
      joinerRefundPence: reimbursements,
      isGracePeriod: true,
    };
  }

  // Sorted descending by hoursBeforeStart
  const sortedTiers = [...tiers].sort((a, b) => b.hoursBeforeStart - a.hoursBeforeStart);
  let effectivePct = 0;

  for (const tier of sortedTiers) {
    if (hoursBeforeStart >= tier.hoursBeforeStart) {
      effectivePct = tier.refundPercentage;
      break;
    }
  }

  const bookerRefundPence = Math.max(0, Math.round((effectivePct / 100) * netPaid));

  return {
    effectiveRefundPct: effectivePct,
    bookerRefundPence,
    joinerRefundPence: reimbursements, // Joiners always get 100%
    isGracePeriod: false,
  };
}

// -------------------------------------------------------------
// DST Slot Generation (Spec §6.12, R-TIME-1..4)
// -------------------------------------------------------------

export interface Slot {
  startUtc: string;
  endUtc: string;
  localLabel: string;
}

// -------------------------------------------------------------
// Dynamic Europe/London Daylight Saving Time (DST) Engine (R-TIME-1..4)
// Generalized for ANY year via native Intl.DateTimeFormat (zero hardcoded dates)
// -------------------------------------------------------------

export function getUkTransitionDates(year: number): {
  springForwardIso: string;
  autumnFallbackIso: string;
} {
  // Spring forward: last Sunday of March (clocks jump 01:00 GMT -> 02:00 BST)
  const marLastDay = new Date(Date.UTC(year, 2, 31));
  const marLastSunday = 31 - marLastDay.getUTCDay();
  const springForwardIso = `${year}-03-${String(marLastSunday).padStart(2, "0")}`;

  // Autumn fallback: last Sunday of October (clocks repeat 01:00-01:59 BST -> GMT)
  const octLastDay = new Date(Date.UTC(year, 9, 31));
  const octLastSunday = 31 - octLastDay.getUTCDay();
  const autumnFallbackIso = `${year}-10-${String(octLastSunday).padStart(2, "0")}`;

  return { springForwardIso, autumnFallbackIso };
}

function getLondonParts(utcDate: Date): { dateStr: string; hour: number; tz: string } {
  const dtf = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/London",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
    timeZoneName: "short",
  });
  const parts = dtf.formatToParts(utcDate);
  const p: Record<string, string> = {};
  for (const part of parts) {
    p[part.type] = part.value;
  }
  return {
    dateStr: `${p.year}-${p.month}-${p.day}`,
    hour: Number(p.hour) === 24 ? 0 : Number(p.hour),
    tz: p.timeZoneName ?? "GMT",
  };
}

export function expandSlotTemplates(
  dateIso: string, // YYYY-MM-DD
  templates: Array<{ startHour: number; endHour: number }>
): Slot[] {
  const slots: Slot[] = [];
  const [yearStr, monthStr, dayStr] = dateIso.split("-");
  const y = Number(yearStr);
  const m = Number(monthStr);
  const d = Number(dayStr);

  for (const t of templates) {
    const durationHours =
      t.endHour >= t.startHour ? t.endHour - t.startHour : 24 - t.startHour + t.endHour;

    // London offset is either UTC+0 (GMT) or UTC+1 (BST).
    // Test offsets [-1, 0] to locate all UTC instants mapping to this local hour.
    const validCandidates: Array<{
      startUtc: string;
      endUtc: string;
      tz: string;
      localHour: number;
    }> = [];

    for (const offset of [-1, 0]) {
      const candStartUtc = new Date(Date.UTC(y, m - 1, d, t.startHour + offset, 0, 0, 0));
      const local = getLondonParts(candStartUtc);

      if (local.dateStr === dateIso && local.hour === t.startHour) {
        const candEndUtc = new Date(candStartUtc.getTime() + durationHours * 3600000);
        validCandidates.push({
          startUtc: candStartUtc.toISOString(),
          endUtc: candEndUtc.toISOString(),
          tz: local.tz,
          localHour: t.startHour,
        });
      }
    }

    // 0 candidates = Spring forward skipped gap hour (e.g. 01:00 on spring Sunday) -> omitted automatically
    if (validCandidates.length === 1) {
      const c = validCandidates[0]!;
      slots.push({
        startUtc: c.startUtc,
        endUtc: c.endUtc,
        localLabel: `${String(c.localHour).padStart(2, "0")}:00`,
      });
    } else if (validCandidates.length > 1) {
      // 2 candidates = Autumn fallback repeated hour (01:00 BST then 01:00 GMT)
      for (const c of validCandidates) {
        slots.push({
          startUtc: c.startUtc,
          endUtc: c.endUtc,
          localLabel: `${String(c.localHour).padStart(2, "0")}:00 ${c.tz}`,
        });
      }
    }
  }

  return slots;
}

// -------------------------------------------------------------
// Booking Rules Engine (Spec §6.4, R-RULE-1..7)
// -------------------------------------------------------------

export function evaluateBookingRules(params: {
  audience: "member" | "visitor";
  targetDateLocal: string; // YYYY-MM-DD
  todayLocal: string; // YYYY-MM-DD
  nowTimeLocal: string; // HH:mm:ss
  advanceDaysAllowed?: number;
  releaseTimeLocal?: string; // HH:mm:ss
  existingAdvanceBookingsToday?: number;
  isPeak?: boolean;
}): { allowed: boolean; reason?: string } {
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

  // If on the furthest allowed advance day, enforce release time
  if (diffDays === advanceDays && advanceDays > 0) {
    if (params.nowTimeLocal < releaseTime) {
      return { allowed: false, reason: "RELEASE_TIME_NOT_REACHED" };
    }
  }

  // Daily booking cap (WRFC: max 2 advance peak bookings)
  if (diffDays > 0 && (params.existingAdvanceBookingsToday ?? 0) >= 2) {
    return { allowed: false, reason: "DAILY_LIMIT_EXCEEDED" };
  }

  return { allowed: true };
}

// -------------------------------------------------------------
// Bayesian Rating Shrinkage (Spec §6.9.2, R-RAT-1..11)
// -------------------------------------------------------------

export interface RatingInput {
  rating: number; // 1-7
  ageDays?: number;
  raterGamesPlayed?: number;
  raterAccountAgeDays?: number;
  isSuspended?: boolean;
  isHeld?: boolean;
  playedTogetherCountLast10?: number;
}

export function updateBayesianRating(
  selfLevel: number,
  ratings: RatingInput[]
): {
  communityLevel: number | null;
  effectiveLevel: number;
  raterCount: number;
  isEstablished: boolean;
} {
  const k = 2; // prior weight

  // Exclude held ratings from sample size, median, and weighting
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

  // Median for outlier factor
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
    if (r.isSuspended) wTrust = 0.0;
    else if ((r.raterGamesPlayed ?? 10) < 3 || (r.raterAccountAgeDays ?? 30) < 14) {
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

  // Activated only when distinct raters >= 3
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

// -------------------------------------------------------------
// Reliability Calculator & Gating (Spec §6.10, R-REL-1..4)
// -------------------------------------------------------------

export function calculateReliability(
  history: Array<"attended" | "late_drop" | "no_show">,
  recentNoShows30d = 0
): {
  reliabilityPct: number;
  status: "NEW" | "NORMAL" | "REQUEST_ONLY" | "SUSPENDED";
  suspensionDays: number;
  canInstantJoin: boolean;
} {
  const slice = history.slice(0, 20); // last 20 committed games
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

  if (pct < 50) {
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

  if (pct < 70) {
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

// -------------------------------------------------------------
// Search Recommendation Scorer (Spec §9.8)
// -------------------------------------------------------------

export function calculateSearchScore(params: {
  levelScore: number; // 0..1
  distanceScore: number; // 0..1
  timeScore: number; // 0..1
  socialScore: number; // 0..1
}): number {
  const score =
    0.35 * params.levelScore +
    0.3 * params.distanceScore +
    0.2 * params.timeScore +
    0.15 * params.socialScore;
  return Math.round(score * 100) / 100;
}

// -------------------------------------------------------------
// Text & Contact Info Sanitization (Spec §6.11, R-SAF-4)
// -------------------------------------------------------------

const PHONE_REGEX =
  /(?:(?:(?:\+44[\s.-]?(?:\(0\)[\s.-]?)?|\(?0)7\d{3}\)?[\s.-]?\d{3}[\s.-]?(?:\d{3}|\d{4}))|(?:(?:\+44[\s.-]?(?:\(0\)[\s.-]?)?|\(?0)7\d{3}\)?[\s.-]?\d{6})|(?:(?:\+44[\s.-]?(?:\(0\)[\s.-]?)?|\(?0)1\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{3,4})|(?:(?:\+44[\s.-]?(?:\(0\)[\s.-]?)?|\(?0)2\d{1,2}\)?[\s.-]?\d{3,4}[\s.-]?\d{4})|(?:\b(?:\+?[\s.-]*4[\s.-]*4|0)[\s.-]*[127](?:[\s.-]*\d){9}\b))/i;

const EMAIL_REGEX =
  /(?:[a-zA-Z0-9_.+-]+@[a-zA-Z0-9-]+\.[a-zA-Z0-9-.]+)|(?:[a-zA-Z0-9_.+-]+\s*\[at\]\s*[a-zA-Z0-9-]+\s*(?:\[dot\]|\.)\s*[a-zA-Z0-9-.]+)|(?:[a-zA-Z0-9_.+-]+\s*\(at\)\s*[a-zA-Z0-9-]+\s*(?:\(dot\)|\.)\s*[a-zA-Z0-9-.]+)/i;

const URL_REGEX =
  /(?:https?:\/\/[^\s]+)|(?:\b(?:bit\.ly|t\.me|wa\.me|tinyurl\.com)(?:\/[^\s]*)?)|(?:\b(?:[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)+(?:co\.uk|org\.uk|gov\.uk|com|org|io|net|app)\b(?:\/[^\s]*)?)/i;

export function filterContactInfo(text: string): { isValid: boolean; reason?: string } {
  if (PHONE_REGEX.test(text) || EMAIL_REGEX.test(text) || URL_REGEX.test(text)) {
    return {
      isValid: false,
      reason: "CONTAINS_CONTACT_INFO",
    };
  }
  return { isValid: true };
}

// -------------------------------------------------------------
// Price Rule Gap Validation (Spec §5.2 A08, R-PRICE-1)
// -------------------------------------------------------------

function timeStringToMinutes(timeStr: string): number {
  const parts = timeStr.trim().split(":");
  const hours = parseInt(parts[0] ?? "0", 10);
  const minutes = parseInt(parts[1] ?? "0", 10);
  return hours * 60 + minutes;
}

function minutesToTimeString(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function validatePriceRuleGaps(
  operatingHours: { openLocal: string; closeLocal: string; days: number[] },
  rules: Array<{ days: number[] | string; startLocal: string; endLocal: string }>
): { valid: boolean; gaps: Array<{ day: number; startLocal: string; endLocal: string }> } {
  const openMin = timeStringToMinutes(operatingHours.openLocal);
  const closeMin = timeStringToMinutes(operatingHours.closeLocal);
  const allGaps: Array<{ day: number; startLocal: string; endLocal: string }> = [];

  if (openMin >= closeMin) {
    return { valid: true, gaps: [] };
  }

  const parseDays = (daysInput: number[] | string): number[] => {
    if (Array.isArray(daysInput)) return daysInput.map(Number);
    if (typeof daysInput === "string") {
      return daysInput
        .split(",")
        .map((d) => d.trim())
        .filter((d) => d.length > 0)
        .map(Number);
    }
    return [];
  };

  for (const day of operatingHours.days) {
    const dayIntervals: Array<[number, number]> = [];

    for (const rule of rules) {
      const ruleDays = parseDays(rule.days);
      if (ruleDays.includes(day)) {
        const start = Math.max(openMin, timeStringToMinutes(rule.startLocal));
        const end = Math.min(closeMin, timeStringToMinutes(rule.endLocal));
        if (start < end) {
          dayIntervals.push([start, end]);
        }
      }
    }

    dayIntervals.sort((a, b) => a[0] - b[0]);

    const mergedIntervals: Array<[number, number]> = [];
    for (const [start, end] of dayIntervals) {
      if (mergedIntervals.length === 0) {
        mergedIntervals.push([start, end]);
      } else {
        const last = mergedIntervals[mergedIntervals.length - 1]!;
        if (start <= last[1]) {
          last[1] = Math.max(last[1], end);
        } else {
          mergedIntervals.push([start, end]);
        }
      }
    }

    let currentCursor = openMin;
    for (const [start, end] of mergedIntervals) {
      if (start > currentCursor) {
        allGaps.push({
          day,
          startLocal: minutesToTimeString(currentCursor),
          endLocal: minutesToTimeString(start),
        });
      }
      currentCursor = Math.max(currentCursor, end);
    }

    if (currentCursor < closeMin) {
      allGaps.push({
        day,
        startLocal: minutesToTimeString(currentCursor),
        endLocal: minutesToTimeString(closeMin),
      });
    }
  }

  return {
    valid: allGaps.length === 0,
    gaps: allGaps,
  };
}
