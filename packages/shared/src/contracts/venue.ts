import { z } from "zod";

export const PostcodeLookupSchema = z.object({
  postcode: z.string().min(2).max(10),
});

export type PostcodeLookupInput = z.infer<typeof PostcodeLookupSchema>;

export const VenueSearchSchema = z.object({
  lat: z.coerce.number().optional(),
  lng: z.coerce.number().optional(),
  postcode: z.string().optional(),
  radius: z.coerce.number().optional().default(5),
  sport: z.string().optional().default("sport_badminton"),
  date: z.string().optional(),
});

export type VenueSearchInput = z.infer<typeof VenueSearchSchema>;

export const VenueAvailabilitySchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  duration: z.coerce.number().optional().default(60),
  sport: z.string().optional().default("sport_badminton"),
  audience: z.enum(["member", "visitor"]).optional().default("visitor"),
});

export type VenueAvailabilityInput = z.infer<typeof VenueAvailabilitySchema>;
