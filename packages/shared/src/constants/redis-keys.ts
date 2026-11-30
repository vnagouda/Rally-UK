/**
 * Redis Key Helpers (Spec §6.2, §9.4, G-08, R-HOLD-1, R-HOLD-4, R-JOIN-3, R-PAY-3)
 */

export const REDIS_KEYS = {
  /**
   * Hold key for exclusive court lock (NX PX 600000)
   * Pattern: hold:{facilityId}:{startIso}:{endIso}
   */
  holdKey: (facilityId: string, startIso: string, endIso: string): string =>
    `hold:${facilityId}:${startIso}:${endIso}`,

  /**
   * Granular slot unit lock acquired in ascending order to prevent deadlocks
   * Pattern: slotunit:{facilityId}:{unitStartIso}
   */
  slotUnitKey: (facilityId: string, unitStartIso: string): string =>
    `slotunit:${facilityId}:${unitStartIso}`,

  /**
   * User active holds tracking key (enforces max 2 active holds per user)
   * Pattern: userholds:{userId}
   */
  userHoldsKey: (userId: string): string =>
    `userholds:${userId}`,

  /**
   * Game spots atomic counter key
   * Pattern: gamespots:{gameId}
   */
  gameSpotsKey: (gameId: string): string =>
    `gamespots:${gameId}`,

  /**
   * User reservation key for open game spot during payment
   * Pattern: gamespot:{gameId}:{userId}
   */
  gameSpotUserKey: (gameId: string, userId: string): string =>
    `gamespot:${gameId}:${userId}`,

  /**
   * Domain idempotency key for booking PaymentIntent
   * Pattern: pi:booking:{bookingId}
   */
  paymentIntentKey: (bookingId: string): string =>
    `pi:booking:${bookingId}`,

  /**
   * Domain idempotency key for split reimbursement
   * Pattern: reimb:split:{splitId}
   */
  splitReimbursementKey: (splitId: string): string =>
    `reimb:split:${splitId}`,

  /**
   * Domain idempotency key for split refund
   * Pattern: refund:split:{splitId}
   */
  splitRefundKey: (splitId: string): string =>
    `refund:split:${splitId}`,
} as const;

export const {
  holdKey,
  slotUnitKey,
  userHoldsKey,
  gameSpotsKey,
  gameSpotUserKey,
  paymentIntentKey,
  splitReimbursementKey,
  splitRefundKey,
} = REDIS_KEYS;
