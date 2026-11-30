import { z } from "zod";
import { REPORT_CATEGORIES } from "../enums/index.js";

export const SubmitRatingItemSchema = z.object({
  rateeId: z.string().min(1, "rateeId is required"),
  level: z.number().min(1).max(7).nullable(),
  noShow: z.boolean().default(false),
});

export const SubmitRatingsSchema = z.object({
  ratings: z.array(SubmitRatingItemSchema).min(1, "At least one rating required"),
});
export type SubmitRatingsDto = z.infer<typeof SubmitRatingsSchema>;

export const CreateReportSchema = z.object({
  userId: z.string().min(1, "userId is required"),
  gameId: z.string().optional(),
  category: z.enum(REPORT_CATEGORIES),
  text: z.string().min(1, "Report text is required").max(1000),
});
export type CreateReportDto = z.infer<typeof CreateReportSchema>;
