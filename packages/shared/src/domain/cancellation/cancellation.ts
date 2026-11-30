export interface CancellationTier {
  hoursBeforeStart: number;
  refundPercentage: number;
}

export interface CancellationRefundParams {
  startsAt: Date | string;
  cancelledAt: Date | string;
  bookedAt: Date | string;
  courtFeePence: number;
  reimbursementsAlreadyMadePence?: number;
  tiers?: CancellationTier[];
  graceMinutes?: number;
}

export interface CancellationRefundResult {
  effectiveRefundPct: number;
  bookerRefundPence: number;
  joinerRefundPence: number;
  isGracePeriod: boolean;
}

/**
 * Tiered Cancellation Refund Engine (Spec §6.8, R-CAN-1..7)
 */
export function evaluateCancellationRefund(
  params: CancellationRefundParams
): CancellationRefundResult {
  const startsAt = new Date(params.startsAt).getTime();
  const cancelledAt = new Date(params.cancelledAt).getTime();
  const bookedAt = new Date(params.bookedAt).getTime();
  const graceMinutes = params.graceMinutes ?? 15;
  const tiers = params.tiers ?? [{ hoursBeforeStart: 48, refundPercentage: 100 }];

  const hoursBeforeStart = (startsAt - cancelledAt) / (1000 * 60 * 60);
  const minutesSinceBooked = (cancelledAt - bookedAt) / (1000 * 60);

  const reimbursements = params.reimbursementsAlreadyMadePence ?? 0;
  // Ensure netPaid cannot be negative (R-PRICE-4, R-CAN-1)
  const netPaid = Math.max(0, params.courtFeePence - reimbursements);

  // Grace period rule: within graceMinutes AND startsAt - cancelledAt > 2 hours (R-CAN-6)
  if (minutesSinceBooked <= graceMinutes && hoursBeforeStart > 2.0) {
    return {
      effectiveRefundPct: 100,
      bookerRefundPence: netPaid,
      joinerRefundPence: reimbursements,
      isGracePeriod: true,
    };
  }

  // Sorted descending by hoursBeforeStart (R-CAN-1)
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
    joinerRefundPence: reimbursements, // Joiners always get 100% refund
    isGracePeriod: false,
  };
}
