// Spec §8.2: Canonical error codes

export const ERROR_CODES = {
  VALIDATION_FAILED: { code: "VALIDATION_FAILED", status: 400 },
  UNAUTHENTICATED: { code: "UNAUTHENTICATED", status: 401 },
  TOKEN_EXPIRED: { code: "TOKEN_EXPIRED", status: 401 },
  FORBIDDEN: { code: "FORBIDDEN", status: 403 },
  NOT_FOUND: { code: "NOT_FOUND", status: 404 },
  SLOT_TAKEN: { code: "SLOT_TAKEN", status: 409 },
  GAME_FULL: { code: "GAME_FULL", status: 409 },
  GAME_EXISTS: { code: "GAME_EXISTS", status: 409 },
  ALREADY_JOINED: { code: "ALREADY_JOINED", status: 409 },
  HOLD_EXPIRED: { code: "HOLD_EXPIRED", status: 410 },
  RULE_VIOLATION: { code: "RULE_VIOLATION", status: 422 },
  LEVEL_OUT_OF_RANGE: { code: "LEVEL_OUT_OF_RANGE", status: 422 },
  RELIABILITY_RESTRICTED: { code: "RELIABILITY_RESTRICTED", status: 422 },
  TIME_CONFLICT: { code: "TIME_CONFLICT", status: 422 },
  TOO_LATE: { code: "TOO_LATE", status: 422 },
  UNDERAGE: { code: "UNDERAGE", status: 422 },
  BLOCKED_RELATIONSHIP: { code: "BLOCKED_RELATIONSHIP", status: 422 },
  CLUB_PAYMENTS_DISABLED: { code: "CLUB_PAYMENTS_DISABLED", status: 422 },
  IDEMPOTENCY_MISMATCH: { code: "IDEMPOTENCY_MISMATCH", status: 422 },
  HOLD_LIMIT: { code: "HOLD_LIMIT", status: 429 },
  RATE_LIMITED: { code: "RATE_LIMITED", status: 429 },
  PAYMENT_PROVIDER_ERROR: { code: "PAYMENT_PROVIDER_ERROR", status: 502 },
  MAINTENANCE: { code: "MAINTENANCE", status: 503 },
} as const;

export type ErrorCode = keyof typeof ERROR_CODES;

