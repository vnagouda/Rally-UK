import { z } from "zod";

// UK Mobile Phone Regex: accepts +447XXXXXXXXX or 07XXXXXXXXX
const UK_MOBILE_REGEX = /^(?:\+447|07)\d{9}$/;

export const RequestOtpSchema = z.object({
  phone: z
    .string({ required_error: "Phone number is required" })
    .trim()
    .min(1, "Phone number is required")
    .refine(
      (val) => {
        const cleaned = val.replace(/[\s-]/g, "");
        return UK_MOBILE_REGEX.test(cleaned);
      },
      {
        message: "Invalid UK mobile phone number format (+447... or 07...)",
      }
    )
    .transform((val) => {
      const cleaned = val.replace(/[\s-]/g, "");
      return cleaned.startsWith("07") ? `+44${cleaned.substring(1)}` : cleaned;
    }),
});
export type RequestOtpDto = z.infer<typeof RequestOtpSchema>;
export type RequestOtpInput = z.input<typeof RequestOtpSchema>;

export const VerifyOtpSchema = z.object({
  phone: z
    .string({ required_error: "Phone number is required" })
    .trim()
    .refine(
      (val) => {
        const cleaned = val.replace(/[\s-]/g, "");
        return UK_MOBILE_REGEX.test(cleaned);
      },
      {
        message: "Invalid UK mobile phone number format",
      }
    )
    .transform((val) => {
      const cleaned = val.replace(/[\s-]/g, "");
      return cleaned.startsWith("07") ? `+44${cleaned.substring(1)}` : cleaned;
    }),
  code: z
    .string({ required_error: "Verification code is required" })
    .trim()
    .regex(/^\d{6}$/, "Verification code must be exactly 6 digits"),
  device: z
    .object({
      installId: z.string().min(1, "installId is required").optional(),
      expoPushToken: z.string().optional(),
      platform: z.enum(["ios", "android", "web"]).optional(),
    })
    .optional(),
});
export type VerifyOtpDto = z.infer<typeof VerifyOtpSchema>;
export type VerifyOtpInput = z.input<typeof VerifyOtpSchema>;

export const RefreshTokenSchema = z.object({
  refreshToken: z
    .string({ required_error: "refreshToken is required" })
    .min(1, "refreshToken is required"),
});
export type RefreshTokenDto = z.infer<typeof RefreshTokenSchema>;

export const LogoutSchema = z.object({
  refreshToken: z
    .string({ required_error: "refreshToken is required" })
    .min(1, "refreshToken is required"),
});
export type LogoutDto = z.infer<typeof LogoutSchema>;

export const AuthProviderSchema = z.enum(["phone", "google", "apple"]);
export type AuthProvider = z.infer<typeof AuthProviderSchema>;

export const OAuthProviderSchema = z.enum(["google", "apple"]);
export type OAuthProvider = z.infer<typeof OAuthProviderSchema>;

export const OAuthSignInSchema = z.object({
  provider: OAuthProviderSchema,
  idToken: z
    .string({ required_error: "idToken is required" })
    .trim()
    .min(1, "idToken is required"),
  firstName: z.string().trim().min(1, "First name cannot be empty").max(50).optional(),
  lastName: z.string().trim().min(1, "Last name cannot be empty").max(50).optional(),
  email: z.string().trim().email("Invalid email address").optional(),
  dateOfBirth: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Date of birth must be in YYYY-MM-DD format")
    .optional(),
  ageConfirmed18Plus: z.boolean().optional(),
  device: z
    .object({
      installId: z.string().min(1, "installId is required").optional(),
      expoPushToken: z.string().optional(),
      platform: z.enum(["ios", "android", "web"]).optional(),
    })
    .optional(),
});
export type OAuthSignInDto = z.infer<typeof OAuthSignInSchema>;
export type OAuthSignInInput = z.input<typeof OAuthSignInSchema>;

export const AuthSessionUserSchema = z.object({
  id: z.string().min(1),
  phone: z.string().nullable().optional(),
  email: z.string().email().nullable().optional(),
  firstName: z.string().nullable().optional(),
  lastName: z.string().nullable().optional(),
  dateOfBirth: z.string().nullable().optional(),
  ageConfirmed18Plus: z.boolean().optional(),
  authProvider: AuthProviderSchema.optional(),
  status: z.string().default("active"),
});
export type AuthSessionUser = z.infer<typeof AuthSessionUserSchema>;

export const AuthSessionResponseSchema = z.object({
  accessToken: z.string().min(1),
  refreshToken: z.string().min(1),
  isNewUser: z.boolean(),
  onboardingRequired: z.boolean(),
  profileComplete: z.boolean().optional(),
  user: AuthSessionUserSchema,
});
export type AuthSessionResponse = z.infer<typeof AuthSessionResponseSchema>;
