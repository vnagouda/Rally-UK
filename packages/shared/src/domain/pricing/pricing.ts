export interface JoinerShareResult {
  sharePence: number;
  bookerRemainderPence: number;
  totalReimbursedPence: number;
}

/**
 * Pro-Rata Slot Pricing (Spec §6.5, R-PRICE-1)
 */
export function calculateSlotPrice(hourlyRatePence: number, durationMinutes: number): number {
  if (hourlyRatePence < 0 || durationMinutes <= 0) {
    throw new Error("Invalid price calculation arguments");
  }
  return Math.round((hourlyRatePence * durationMinutes) / 60);
}

/**
 * Split Model A: Floor Rounding & Remainder Absorption (Spec §6.5, R-PRICE-3, R-SPLIT-1..5)
 */
export function calculateJoinerShare(
  courtFeePence: number,
  totalPlayers: number,
  joinersWanted?: number
): JoinerShareResult {
  if (totalPlayers < 2) {
    throw new Error("Total players must be at least 2");
  }
  const joiners = joinersWanted ?? totalPlayers - 1;
  if (joiners >= totalPlayers || joiners < 1) {
    throw new Error("Invalid joiners wanted count");
  }
  if (courtFeePence < 0) {
    throw new Error("Court fee cannot be negative");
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

/**
 * Participant Total with optional Guest Fee (Spec §6.5)
 */
export function calculateParticipantTotal(
  sharePence: number,
  isMember: boolean,
  guestFeePence = 0
): number {
  if (sharePence < 0 || guestFeePence < 0) {
    throw new Error("Pence amounts cannot be negative");
  }
  return isMember ? sharePence : sharePence + guestFeePence;
}
