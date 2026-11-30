import { z } from "zod";

export const StaffLoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
  totpCode: z.string().optional(),
});

export type StaffLoginInput = z.infer<typeof StaffLoginSchema>;

export const StaffAccountResponseSchema = z.object({
  accessToken: z.string(),
  expiresIn: z.number(),
  staffAccount: z.object({
    id: z.string(),
    email: z.string(),
    role: z.string(),
    clubId: z.string(),
    firstName: z.string().optional(),
    lastName: z.string().optional(),
  }),
});

export type StaffAccountResponse = z.infer<typeof StaffAccountResponseSchema>;
