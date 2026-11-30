import { z } from "zod";
import { filterContactInfo } from "../domain/pii/index.js";
import { BOOKING_STATUSES, GAME_STATUSES } from "../enums/index.js";

/**
 * Snapshotted Price Breakdown (Spec §6.5, R-PRICE-4)
 */
export const PriceBreakdownSchema = z.object({
  courtFeePence: z.number().int().nonnegative(),
  guestFeePence: z.number().int().nonnegative().default(0),
  platformFeePence: z.number().int().nonnegative().default(0),
  totalAmountPence: z.number().int().nonnegative(),
  currency: z.string().default("GBP"),
});
export type PriceBreakdownDto = z.infer<typeof PriceBreakdownSchema>;

/**
 * Game Configuration embedded in Hold Creation (Spec §5.1 P10, R-GAME-2)
 */
export const HoldGameConfigSchema = z
  .object({
    format: z.enum(["singles", "doubles"]).default("doubles"),
    playersWanted: z.number().int().min(1).max(7).default(3),
    minPlayersToPlay: z.number().int().min(2).max(8).optional(),
    levelMin: z.number().min(1).max(7).default(1),
    levelMax: z.number().min(1).max(7).default(7),
    costSplit: z.enum(["equal", "host_covers"]).default("equal"),
    joinMode: z.enum(["instant", "approval"]).default("instant"),
    dropCutoffHours: z
      .union([z.literal(2), z.literal(6), z.literal(12), z.literal(24), z.literal(48)])
      .default(24),
    note: z
      .string()
      .max(280, "Game note cannot exceed 280 characters")
      .optional()
      .refine((text) => !text || filterContactInfo(text).isValid, {
        message: "Please keep contact details out of notes",
      }),
    visibility: z.enum(["public", "link_only"]).default("public"),
  })
  .refine((data) => data.levelMin <= data.levelMax, {
    message: "Minimum level cannot exceed maximum level",
    path: ["levelMin"],
  })
  .refine(
    (data) => {
      const maxJoiners = data.format === "singles" ? 1 : 7;
      return data.playersWanted <= maxJoiners;
    },
    {
      message: "playersWanted must be 1 for singles and at most 7 for doubles",
      path: ["playersWanted"],
    }
  );
export type HoldGameConfigDto = z.infer<typeof HoldGameConfigSchema>;
export const GameHoldConfigSchema = HoldGameConfigSchema;
export type GameHoldConfigDto = HoldGameConfigDto;

/**
 * POST /v1/holds (Spec §6.2 R-HOLD-1, P10)
 */
export const CreateHoldSchema = z.object({
  venueId: z.string({ required_error: "venueId is required" }).min(1),
  facilityId: z.string().optional(),
  anyCourt: z.boolean().optional(),
  start: z.string().datetime({ message: "Start time must be ISO 8601 UTC timestamp" }),
  duration: z.number().int().positive().refine((d) => [40, 45, 60, 80, 90, 120].includes(d), {
    message: "Duration must be 40, 45, 60, 80, 90, or 120 minutes",
  }),
  audience: z.enum(["member", "visitor"]).optional(),
  openToPlayers: z.boolean().optional().default(false),
  gameConfig: HoldGameConfigSchema.optional(),
  game: HoldGameConfigSchema.optional(), // compatibility alias
});
export type CreateHoldDto = z.infer<typeof CreateHoldSchema>;

/**
 * POST /v1/holds Response
 */
export const HoldResponseSchema = z.object({
  bookingId: z.string(),
  holdExpiresAt: z.string(),
  priceBreakdown: PriceBreakdownSchema,
  draftGameId: z.string().optional(),
  gameId: z.string().optional(),
});
export type HoldResponseDto = z.infer<typeof HoldResponseSchema>;

/**
 * POST /v1/holds/:bookingId/extend (Spec §6.2 R-HOLD-7)
 */
export const ExtendHoldResponseSchema = z.object({
  bookingId: z.string().optional(),
  holdExpiresAt: z.string(),
});
export type ExtendHoldResponseDto = z.infer<typeof ExtendHoldResponseSchema>;

/**
 * POST /v1/bookings/:id/pay (Spec §6.3, R-PAY-1..5)
 */
export const PayBookingRequestSchema = z.object({
  returnUrl: z.string().url().optional(),
});
export type PayBookingRequestDto = z.infer<typeof PayBookingRequestSchema>;

export const PayBookingResponseSchema = z.object({
  clientSecret: z.string().min(1),
  stripeAccountId: z.string().min(1),
  amountPence: z.number().int().nonnegative().optional(),
  currency: z.string().default("GBP").optional(),
  ephemeralKey: z.string().optional(),
});
export type PayBookingResponseDto = z.infer<typeof PayBookingResponseSchema>;

/**
 * GET /v1/bookings/:id/cancel-preview (Spec §6.8 R-CAN-1..6)
 */
export const CancelPreviewResponseSchema = z.object({
  bookingId: z.string().optional(),
  courtFeePence: z.number().int().nonnegative().optional(),
  effectiveRefundPct: z.number().min(0).max(100),
  bookerRefundPence: z.number().int().nonnegative(),
  isGracePeriod: z.boolean(),
  joinerCount: z.number().int().nonnegative().default(0),
  joinerRefundPence: z.number().int().nonnegative().default(0),
});
export type CancelPreviewResponseDto = z.infer<typeof CancelPreviewResponseSchema>;

/**
 * POST /v1/bookings/:id/cancel (Spec §6.8 R-CAN-1, P20)
 */
export const CancelBookingSchema = z.object({
  reason: z.string().max(500).optional(),
});
export type CancelBookingDto = z.infer<typeof CancelBookingSchema>;

export const CancelBookingResponseSchema = z.object({
  bookingId: z.string().optional(),
  status: z.string().default("cancelled_by_user").optional(),
  refundPence: z.number().int().nonnegative(),
  refundAmountPence: z.number().int().nonnegative().optional(),
  cancellationReason: z.string().nullable().optional(),
  cancelledAt: z.string().optional(),
  booking: z.any().optional(),
});
export type CancelBookingResponseDto = z.infer<typeof CancelBookingResponseSchema>;

/**
 * Booking Participant Schema
 */
export const BookingParticipantSchema = z.object({
  id: z.string(),
  userId: z.string(),
  role: z.enum(["host", "joiner"]),
  status: z.enum([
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
  ]),
  user: z
    .object({
      id: z.string(),
      firstName: z.string(),
      lastName: z.string(),
      photoUrl: z.string().nullable().optional(),
    })
    .optional(),
  sharePence: z.number().int().optional(),
  guestFeePence: z.number().int().optional(),
});
export type BookingParticipantDto = z.infer<typeof BookingParticipantSchema>;

/**
 * Booking Game Detail Schema
 */
export const BookingGameSchema = z.object({
  id: z.string(),
  status: z.enum(GAME_STATUSES),
  format: z.enum(["singles", "doubles"]).optional(),
  maxPlayers: z.number().int().optional(),
  minPlayers: z.number().int().optional(),
  levelMin: z.number().optional(),
  levelMax: z.number().optional(),
  splitMode: z.enum(["equal", "host_covers"]).optional(),
  sharePence: z.number().int().optional(),
  joinMode: z.enum(["instant", "approval"]).optional(),
  visibility: z.enum(["public", "link_only"]).optional(),
  dropCutoffHours: z.number().int().optional(),
  cutoffAt: z.string().datetime().optional(),
  note: z.string().nullable().optional(),
  participants: z.array(BookingParticipantSchema).optional(),
});
export type BookingGameDto = z.infer<typeof BookingGameSchema>;

/**
 * GET /v1/bookings/:id (Spec §8.3, P11, P18)
 */
export const BookingDetailResponseSchema = z.object({
  id: z.string(),
  clubId: z.string(),
  facilityId: z.string(),
  userId: z.string(),
  startsAt: z.string(),
  endsAt: z.string(),
  status: z.enum(BOOKING_STATUSES),
  courtFeePence: z.number().int(),
  totalAmountPence: z.number().int(),
  currency: z.string().default("GBP"),
  holdExpiresAt: z.string().nullable().optional(),
  holdExtended: z.boolean().optional(),
  priceBreakdown: PriceBreakdownSchema.nullable().optional(),
  stripePaymentIntentId: z.string().nullable().optional(),
  cancelledAt: z.string().nullable().optional(),
  cancellationReason: z.string().nullable().optional(),
  refundAmountPence: z.number().int().default(0).optional(),
  game: BookingGameSchema.nullable().optional(),
  createdAt: z.string().optional(),
  updatedAt: z.string().optional(),
});
export type BookingDetailResponseDto = z.infer<typeof BookingDetailResponseSchema>;

/**
 * GET /v1/me/bookings (Spec §8.3, P17)
 */
export const BookingSummarySchema = z.object({
  id: z.string(),
  clubId: z.string(),
  facilityId: z.string(),
  courtName: z.string().optional(),
  venueName: z.string().optional(),
  clubName: z.string().optional(),
  startsAt: z.string(),
  endsAt: z.string(),
  status: z.enum(BOOKING_STATUSES),
  courtFeePence: z.number().int(),
  totalAmountPence: z.number().int(),
  currency: z.string().default("GBP"),
  isHost: z.boolean().optional(),
  hasGame: z.boolean().optional(),
  gameId: z.string().nullable().optional(),
  gameStatus: z.string().nullable().optional(),
});
export type BookingSummaryDto = z.infer<typeof BookingSummarySchema>;

export const MyBookingsResponseSchema = z.object({
  data: z.array(BookingSummarySchema),
  nextCursor: z.string().nullable().optional(),
});
export type MyBookingsResponseDto = z.infer<typeof MyBookingsResponseSchema>;
