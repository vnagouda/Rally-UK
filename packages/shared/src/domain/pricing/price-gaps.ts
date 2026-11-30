export interface PriceRuleInput {
  id?: string;
  days: number[] | string;
  startLocal: string;
  endLocal: string;
  hourlyRatePence?: number;
  audience?: string;
  [key: string]: any;
}

export interface OperatingHoursInput {
  openLocal: string;
  closeLocal: string;
  days: number[];
}

export interface PriceGap {
  day: number;
  startLocal: string;
  endLocal: string;
}

export interface PriceGapValidationResult {
  valid: boolean;
  gaps: PriceGap[];
}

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

function parseDays(daysInput: number[] | string): number[] {
  if (Array.isArray(daysInput)) {
    return daysInput.map(Number);
  }
  if (typeof daysInput === "string") {
    return daysInput
      .split(",")
      .map((d) => d.trim())
      .filter((d) => d.length > 0)
      .map(Number);
  }
  return [];
}

/**
 * Validates that all active operating hours are completely covered by price rules (Spec §5.2 A08, R-PRICE-1)
 * Returns { valid: true, gaps: [] } if full coverage exists, or { valid: false, gaps: [...] } if any hours lack pricing.
 */
export function validatePriceRuleGaps(
  operatingHours: OperatingHoursInput,
  rules: PriceRuleInput[]
): PriceGapValidationResult {
  const openMin = timeStringToMinutes(operatingHours.openLocal);
  const closeMin = timeStringToMinutes(operatingHours.closeLocal);
  const allGaps: PriceGap[] = [];

  if (openMin >= closeMin) {
    return { valid: true, gaps: [] };
  }

  for (const day of operatingHours.days) {
    // Filter rules applicable to this day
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

    // Sort intervals by start time
    dayIntervals.sort((a, b) => a[0] - b[0]);

    // Merge overlapping/contiguous intervals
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

    // Identify gaps within [openMin, closeMin]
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
