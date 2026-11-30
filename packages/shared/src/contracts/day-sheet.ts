import { z } from "zod";

/**
 * GET /v1/club/:clubId/day-sheet Query (Spec A03, §8.4)
 */
export const DaySheetQuerySchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, { message: "date must be in YYYY-MM-DD format" }),
  venueId: z.string().optional(),
});
export type DaySheetQueryDto = z.infer<typeof DaySheetQuerySchema>;

/**
 * Court column representation on Day Sheet grid
 */
export const DaySheetCourtSchema = z.object({
  id: z.string(),
  name: z.string(),
  number: z.number().int().optional(),
  sportId: z.string().default("sport_badminton").optional(),
  isActive: z.boolean().default(true).optional(),
});
export type DaySheetCourtDto = z.infer<typeof DaySheetCourtSchema>;

/**
 * Slot status classifications on Day Sheet grid
 */
export const DaySheetSlotStatusSchema = z.enum([
  "available",
  "booking",
  "open_game",
  "hold",
  "block",
  "external_block",
  "booked",
  "blocked",
  "held",
]);
export type DaySheetSlotStatus = z.infer<typeof DaySheetSlotStatusSchema>;

/**
 * Slot cell on Day Sheet grid
 */
export const DaySheetSlotSchema = z.object({
  id: z.string(),
  courtId: z.string().optional(),
  facilityId: z.string().optional(),
  courtName: z.string().optional(),
  startsAt: z.string(),
  endsAt: z.string(),
  localLabel: z.string().optional(),
  status: DaySheetSlotStatusSchema,
  bookingId: z.string().nullable().optional(),
  gameId: z.string().nullable().optional(),
  blockId: z.string().nullable().optional(),
  title: z.string().nullable().optional(),
  bookerName: z.string().optional(),
  gameFormat: z.string().optional(),
  pricePence: z.number().int().nullable().optional(),
  participantsCount: z.number().int().nullable().optional(),
  maxPlayers: z.number().int().nullable().optional(),
  isPeak: z.boolean().optional(),
  dstLabel: z.string().optional(),
});
export type DaySheetSlotDto = z.infer<typeof DaySheetSlotSchema>;

/**
 * GET /v1/club/:clubId/day-sheet Response (Spec A03, R-TIME-2)
 */
export const DaySheetResponseSchema = z.object({
  date: z.string(),
  clubId: z.string().optional(),
  courts: z.array(DaySheetCourtSchema),
  slots: z.array(DaySheetSlotSchema),
  isDstAmbiguous: z.boolean().default(false).optional(),
  timezone: z.string().default("Europe/London").optional(),
});
export type DaySheetResponseDto = z.infer<typeof DaySheetResponseSchema>;
