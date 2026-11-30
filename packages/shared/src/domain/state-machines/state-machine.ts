import { InvalidStateTransitionError } from "./errors.js";

export const VALID_TRANSITIONS: Record<string, Record<string, string[]>> = {
  booking_status: {
    pending_payment: ["confirmed", "expired", "failed_slot_lost"],
    confirmed: ["cancelled_by_user", "cancelled_by_club", "completed"],
    expired: ["confirmed"], // R-HOLD-6: late webhook recovery
    failed_slot_lost: [],
    cancelled_by_user: [],
    cancelled_by_club: [],
    completed: [],
  },
  game_status: {
    draft: ["open", "cancelled"],
    open: ["full", "locked", "closed", "in_progress", "cancelled"],
    full: ["open", "locked", "closed", "in_progress", "cancelled"],
    closed: ["open", "locked", "in_progress", "cancelled"],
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
    waiting: ["offered", "left", "expired", "removed"],
    offered: ["accepted", "declined", "expired"],
    accepted: [],
    declined: [],
    expired: [],
    left: [],
    removed: [],
  },
};

// Aliases for entity names
VALID_TRANSITIONS["booking"] = VALID_TRANSITIONS["booking_status"]!;
VALID_TRANSITIONS["game"] = VALID_TRANSITIONS["game_status"]!;
VALID_TRANSITIONS["participant"] = VALID_TRANSITIONS["participant_status"]!;
VALID_TRANSITIONS["split"] = VALID_TRANSITIONS["split_status"]!;
VALID_TRANSITIONS["payment"] = VALID_TRANSITIONS["payment_status"]!;
VALID_TRANSITIONS["waitlist"] = VALID_TRANSITIONS["waitlist_status"]!;

export function canTransition(entity: string, from: string, to: string): boolean {
  const table = VALID_TRANSITIONS[entity];
  if (!table) return false;
  const allowed = table[from];
  return Boolean(allowed && allowed.includes(to));
}

export function getNextStates(entity: string, from: string): string[] {
  const table = VALID_TRANSITIONS[entity];
  if (!table) return [];
  return table[from] ?? [];
}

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
