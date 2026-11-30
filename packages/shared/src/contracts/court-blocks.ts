import { z } from "zod";
import { BLOCK_REASONS } from "../enums/index.js";

export const BlockReasonSchema = z.enum(BLOCK_REASONS);
export type BlockReasonContract = z.infer<typeof BlockReasonSchema>;

/**
 * Court Block Data Model DTO
 */
export const CourtBlockSchema = z.object({
  id: z.string(),
  clubId: z.string(),
  facilityId: z.string(),
  seriesId: z.string().nullable().optional(),
  startsAt: z.string(),
  endsAt: z.string(),
  reason: BlockReasonSchema,
  note: z.string().nullable().optional(),
  createdAt: z.string().optional(),
  updatedAt: z.string().optional(),
});
export type CourtBlockDto = z.infer<typeof CourtBlockSchema>;
export const CourtBlockDtoSchema = CourtBlockSchema;

/**
 * POST /v1/club/:clubId/blocks Request (Spec A05, G-11)
 */
export const CourtBlockCreateRequestSchema = z.object({
  facilityId: z.string({ required_error: "facilityId is required" }).min(1),
  startsAt: z.string().datetime({ message: "startsAt must be ISO 8601 UTC timestamp" }),
  endsAt: z.string().datetime({ message: "endsAt must be ISO 8601 UTC timestamp" }),
  reason: BlockReasonSchema,
  note: z.string().max(500).optional(),
  preview: z.boolean().optional().default(false),
  recurrenceRule: z.string().max(255).optional(),
});
export type CourtBlockCreateRequestDto = z.infer<typeof CourtBlockCreateRequestSchema>;

/**
 * Affected Booking Summary in Block Preview/Creation
 */
export const AffectedBookingSummarySchema = z.object({
  id: z.string(),
  facilityId: z.string().optional(),
  userId: z.string().optional(),
  userName: z.string().optional(),
  userPhone: z.string().optional(),
  startsAt: z.string().optional(),
  endsAt: z.string().optional(),
  courtFeePence: z.number().int().optional(),
  totalAmountPence: z.number().int().optional(),
  status: z.string().optional(),
  refundPence: z.number().int().optional(),
});
export type AffectedBookingSummaryDto = z.infer<typeof AffectedBookingSummarySchema>;

/**
 * POST /v1/club/:clubId/blocks Response
 */
export const CourtBlockResponseSchema = z.object({
  block: CourtBlockSchema.optional(),
  affectedBookings: z.array(AffectedBookingSummarySchema).default([]),
  affectedCount: z.number().int().optional(),
  refundedCount: z.number().int().default(0).optional(),
  totalRefundPence: z.number().int().default(0).optional(),
});
export type CourtBlockResponseDto = z.infer<typeof CourtBlockResponseSchema>;

/**
 * POST /v1/club/:clubId/block-series Request (G-11)
 */
export const CourtBlockSeriesCreateRequestSchema = z.object({
  facilityId: z.string({ required_error: "facilityId is required" }).min(1),
  recurrenceRule: z.string().min(1, "recurrenceRule is required"),
  dayOfWeek: z.number().int().min(0).max(6).optional(),
  startTime: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/).optional(),
  endTime: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/).optional(),
  startTimeLocal: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/).optional(),
  endTimeLocal: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/).optional(),
  reason: BlockReasonSchema.default("maintenance"),
  note: z.string().max(500).optional(),
  preview: z.boolean().optional().default(false),
  materializeWeeks: z.number().int().min(1).max(52).default(12).optional(),
});
export type CourtBlockSeriesCreateRequestDto = z.infer<typeof CourtBlockSeriesCreateRequestSchema>;
