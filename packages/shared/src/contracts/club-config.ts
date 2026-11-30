import { z } from "zod";

export const FacilitySchema = z.object({
  id: z.string().optional(),
  venueId: z.string().optional(),
  name: z.string().min(1),
  number: z.number().int().min(1),
  sportId: z.string().default("sport_badminton"),
  isActive: z.boolean().default(true),
});

export type FacilityInput = z.infer<typeof FacilitySchema>;

export const SlotTemplateSchema = z.object({
  id: z.string().optional(),
  facilityId: z.string().optional(),
  dayOfWeek: z.number().int().min(0).max(6),
  startTime: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/),
  endTime: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/),
  slotDurationMinutes: z.number().int().default(60),
  isActive: z.boolean().default(true),
});

export type SlotTemplateInput = z.infer<typeof SlotTemplateSchema>;

export const PriceRuleSchema = z.object({
  id: z.string().optional(),
  name: z.string().optional(),
  audience: z.enum(["member", "visitor"]).default("member"),
  days: z.union([z.string(), z.array(z.number().int().min(0).max(6))]),
  startLocal: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/),
  endLocal: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/),
  hourlyRatePence: z.number().int().min(0),
  guestFeePence: z.number().int().min(0).default(0),
  isPeak: z.boolean().default(false),
  priority: z.number().int().default(0),
});

export type PriceRuleInputContract = z.infer<typeof PriceRuleSchema>;

export const BookingRuleSchema = z.object({
  id: z.string().optional(),
  name: z.string().min(1),
  audience: z.enum(["member", "visitor"]).default("member"),
  maxAdvanceDays: z.number().int().min(0).max(60),
  releaseTimeLocal: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/),
  maxDailyPeakBookings: z.number().int().min(1).default(2),
});

export type BookingRuleInput = z.infer<typeof BookingRuleSchema>;

export const CancellationPolicySchema = z.object({
  id: z.string().optional(),
  hoursBeforeStart: z.number().int().min(0),
  refundPercentage: z.number().int().min(0).max(100),
  graceMinutes: z.number().int().min(0).default(15),
});

export type CancellationPolicyInput = z.infer<typeof CancellationPolicySchema>;

export const PlatformAllocationSchema = z.object({
  id: z.string().optional(),
  facilityId: z.string(),
  platformName: z.string().default("rally"),
  dayOfWeek: z.number().int().min(0).max(6),
  startTime: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/),
  endTime: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/),
});

export type PlatformAllocationInput = z.infer<typeof PlatformAllocationSchema>;

export const ClubProfileSchema = z.object({
  name: z.string().min(1),
  description: z.string().optional(),
  email: z.string().email().optional(),
  phone: z.string().optional(),
  amenities: z.array(z.string()).optional(),
  photos: z.array(z.string()).optional(),
});

export type ClubProfileInput = z.infer<typeof ClubProfileSchema>;
