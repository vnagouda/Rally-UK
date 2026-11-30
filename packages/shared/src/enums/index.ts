// Spec §7.3: Canonical enums

export const USER_STATUSES = ["active", "suspended", "banned", "deleted"] as const;
export type UserStatus = (typeof USER_STATUSES)[number];

export const STAFF_ROLES = ["club_staff", "club_manager"] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];

export const PLATFORM_ROLES = ["none", "platform_support", "platform_admin"] as const;
export type PlatformRole = (typeof PLATFORM_ROLES)[number];

export const BOOKING_STATUSES = [
  "pending_payment",
  "confirmed",
  "expired",
  "failed_slot_lost",
  "cancelled_by_user",
  "cancelled_by_club",
  "completed",
] as const;
export type BookingStatus = (typeof BOOKING_STATUSES)[number];

export const GAME_STATUSES = [
  "draft",
  "open",
  "full",
  "closed",
  "locked",
  "in_progress",
  "completed",
  "cancelled",
] as const;
export type GameStatus = (typeof GAME_STATUSES)[number];

export const JOIN_MODES = ["instant", "approval"] as const;
export type JoinMode = (typeof JOIN_MODES)[number];

export const VISIBILITIES = ["public", "link_only"] as const;
export type Visibility = (typeof VISIBILITIES)[number];

export const PARTICIPANT_STATUSES = [
  "requested",
  "approved_awaiting_payment",
  "pending_payment",
  "confirmed",
  "left",
  "removed",
  "declined",
  "expired",
  "no_show",
  "attended",
] as const;
export type ParticipantStatus = (typeof PARTICIPANT_STATUSES)[number];

export const SPLIT_MODES = ["equal", "host_covers"] as const;
export type SplitMode = (typeof SPLIT_MODES)[number];

export const SPLIT_STATUSES = [
  "pending",
  "paid",
  "refunded_to_payer",
  "reimbursed_to_booker",
  "forfeited",
] as const;
export type SplitStatus = (typeof SPLIT_STATUSES)[number];

export const PAYMENT_STATUSES = [
  "requires_payment_method",
  "processing",
  "succeeded",
  "failed",
  "canceled",
] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const PAYMENT_PURPOSES = ["booking", "game_share", "event_registration"] as const;
export type PaymentPurpose = (typeof PAYMENT_PURPOSES)[number];

export const REFUND_REASONS = [
  "club_cancellation",
  "user_cancellation_policy",
  "joiner_leave",
  "reimbursement",
  "slot_lost",
  "game_full_race",
  "admin_goodwill",
  "rebooked_slot",
] as const;
export type RefundReason = (typeof REFUND_REASONS)[number];

export const BLOCK_REASONS = [
  "maintenance",
  "weather_or_leak",
  "club_event",
  "external_system",
  "other",
] as const;
export type BlockReason = (typeof BLOCK_REASONS)[number];

export const MEMBERSHIP_STATUSES = ["pending", "active", "rejected", "expired"] as const;
export type MembershipStatus = (typeof MEMBERSHIP_STATUSES)[number];

export const REPORT_CATEGORIES = [
  "no_show",
  "abuse",
  "harassment",
  "underage_or_safeguarding",
  "fake_profile",
  "payment",
  "other",
] as const;
export type ReportCategory = (typeof REPORT_CATEGORIES)[number];

export const REPORT_STATUSES = ["open", "in_review", "actioned", "dismissed"] as const;
export type ReportStatus = (typeof REPORT_STATUSES)[number];

export const STRIPE_ACCOUNT_TYPES = ["standard", "express"] as const;
export type StripeAccountType = (typeof STRIPE_ACCOUNT_TYPES)[number];

