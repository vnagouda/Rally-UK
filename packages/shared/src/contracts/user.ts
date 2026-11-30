import { z } from "zod";

/**
 * Timezone-Safe 18+ Age Verification (Spec §8.2, R-SAF-1)
 *
 * Evaluates date of birth against referenceDate using pure UTC calendar components.
 * Prevents 1-day date rollback in negative UTC offsets (e.g. America/New_York UTC-5).
 */
export function isOver18(dob: string | Date, referenceDate: Date = new Date()): boolean {
  if (!(referenceDate instanceof Date) || isNaN(referenceDate.getTime())) {
    return false;
  }

  let birthYear: number;
  let birthMonth: number; // 0-indexed: 0..11
  let birthDay: number;

  if (typeof dob === "string") {
    const trimmed = dob.trim();
    // Parse calendar YYYY-MM-DD directly without timezone shift
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
    if (match) {
      birthYear = parseInt(match[1]!, 10);
      birthMonth = parseInt(match[2]!, 10) - 1;
      birthDay = parseInt(match[3]!, 10);

      // Validate calendar date validity (reject invalid dates like 2008-02-31)
      const testDate = new Date(Date.UTC(birthYear, birthMonth, birthDay));
      if (
        testDate.getUTCFullYear() !== birthYear ||
        testDate.getUTCMonth() !== birthMonth ||
        testDate.getUTCDate() !== birthDay
      ) {
        return false;
      }
    } else {
      // Fallback for full ISO datetime strings (e.g. 2008-11-11T00:00:00.000Z)
      const parsed = new Date(trimmed);
      if (isNaN(parsed.getTime())) return false;
      birthYear = parsed.getUTCFullYear();
      birthMonth = parsed.getUTCMonth();
      birthDay = parsed.getUTCDate();
    }
  } else if (dob instanceof Date) {
    if (isNaN(dob.getTime())) return false;
    birthYear = dob.getUTCFullYear();
    birthMonth = dob.getUTCMonth();
    birthDay = dob.getUTCDate();
  } else {
    return false;
  }

  const refYear = referenceDate.getUTCFullYear();
  const refMonth = referenceDate.getUTCMonth();
  const refDay = referenceDate.getUTCDate();

  let age = refYear - birthYear;
  const monthDiff = refMonth - birthMonth;
  if (monthDiff < 0 || (monthDiff === 0 && refDay < birthDay)) {
    age--;
  }

  return age >= 18;
}

export function formatPublicName(firstName: string, lastName?: string | null): string {
  const trimmedFirst = firstName.trim();
  const trimmedLast = lastName?.trim();
  if (!trimmedLast) return trimmedFirst;
  return `${trimmedFirst} ${trimmedLast[0]}.`;
}

export const UpdateProfileSchema = z.object({
  firstName: z
    .string({ required_error: "First name is required" })
    .trim()
    .min(1, "First name cannot be empty")
    .max(50, "First name cannot exceed 50 characters"),
  lastName: z
    .string({ required_error: "Last name is required" })
    .trim()
    .min(1, "Last name cannot be empty")
    .max(50, "Last name cannot exceed 50 characters"),
  dob: z
    .string({ required_error: "Date of birth is required" })
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Date of birth must be in YYYY-MM-DD format")
    .refine((val) => isOver18(val), {
      message: "You must be 18 or older to join Rally.",
    }),
  email: z.string().trim().email("Invalid email address").optional().or(z.literal("")),
  avatarUrl: z.string().url("Invalid avatar URL").optional().or(z.literal("")),
  bio: z.string().max(200).optional(),
});
export type UpdateProfileDto = z.infer<typeof UpdateProfileSchema>;

export const UpdateSportLevelSchema = z.object({
  level: z
    .number({ required_error: "Skill level is required" })
    .int("Skill level must be an integer")
    .min(1, "Skill level must be between 1 and 7")
    .max(7, "Skill level must be between 1 and 7"),
  format: z.enum(["singles", "doubles", "both"]).default("both"),
});
export type UpdateSportLevelDto = z.infer<typeof UpdateSportLevelSchema>;

export const DeviceRegisterSchema = z.object({
  installId: z.string({ required_error: "installId is required" }).min(1, "installId is required"),
  expoPushToken: z.string().optional(),
  platform: z.enum(["ios", "android", "web"]),
});
export type DeviceRegisterDto = z.infer<typeof DeviceRegisterSchema>;
