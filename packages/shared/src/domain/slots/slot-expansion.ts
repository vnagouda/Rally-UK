export interface Slot {
  startUtc: string;
  endUtc: string;
  localLabel: string;
}

export interface SlotTemplateHour {
  startHour: number;
  endHour: number;
}

/**
 * Dynamic Europe/London Daylight Saving Time (DST) Engine (R-TIME-1..4)
 * Generalized for ANY year via native Intl.DateTimeFormat (zero hardcoded dates)
 */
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
  templates: SlotTemplateHour[]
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
    // Test candidate offsets [-1, 0] to locate all UTC instants mapping to this local hour.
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
