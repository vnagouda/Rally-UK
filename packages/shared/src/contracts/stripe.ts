import { z } from "zod";

/**
 * POST /v1/club/:clubId/stripe/connect-link Request
 */
export const StripeConnectLinkRequestSchema = z.object({
  returnUrl: z.string().url().optional(),
  refreshUrl: z.string().url().optional(),
});
export type StripeConnectLinkRequestDto = z.infer<typeof StripeConnectLinkRequestSchema>;

/**
 * POST /v1/club/:clubId/stripe/connect-link Response (Spec F23, A12)
 */
export const StripeConnectLinkResponseSchema = z.object({
  url: z.string().url(),
});
export type StripeConnectLinkResponseDto = z.infer<typeof StripeConnectLinkResponseSchema>;

/**
 * GET /v1/club/:clubId/stripe/status Response (Spec A12, §8.4)
 */
export const StripeStatusResponseSchema = z.object({
  connected: z.boolean(),
  stripeAccountId: z.string().nullable().optional(),
  chargesEnabled: z.boolean(),
  payoutsEnabled: z.boolean(),
  detailsSubmitted: z.boolean(),
});
export type StripeStatusResponseDto = z.infer<typeof StripeStatusResponseSchema>;
