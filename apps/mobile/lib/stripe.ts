import { NativeModules, Platform } from "react-native";
import { apiRequest } from "./apiClient";

export interface InitStripePaymentSheetParams {
  paymentIntentClientSecret: string;
  merchantDisplayName?: string;
  stripeAccountId: string;
  returnURL?: string;
}

export interface StripePaymentSheetResult {
  error?: {
    code: string;
    message: string;
  };
  simulated?: boolean;
}

let mockResultOverride: StripePaymentSheetResult | null = null;

/**
 * Test helper to override mock result in test/CI environments.
 */
export function setMockPaymentSheetResult(result: StripePaymentSheetResult | null): void {
  mockResultOverride = result;
}

/**
 * Safely resolves the native @stripe/stripe-react-native module ONLY when its
 * native module (StripeSdk) is actually linked into the binary (EAS dev-client / prod build).
 * Returns null immediately on Web and Expo Go without calling Metro's require(),
 * preventing Expo Go's "Requiring unknown module" RedBox error.
 */
function getNativeStripe(): any | null {
  if (Platform.OS === "web") {
    return null;
  }
  if (!NativeModules || !NativeModules.StripeSdk) {
    return null;
  }
  try {
    const moduleName = ["@stripe", "stripe-react-native"].join("/");
    // eslint-disable-next-line no-eval
    const dynamicRequire = typeof require !== "undefined" ? require : null;
    if (dynamicRequire) {
      return (dynamicRequire as (id: string) => any)(moduleName);
    }
  } catch {
    // Module not installed or not linked in current environment
  }
  return null;
}

/**
 * Returns true if the native Stripe module is available in the current runtime.
 */
export function isStripeNativeAvailable(): boolean {
  const mod = getNativeStripe();
  return mod !== null && typeof mod.initPaymentSheet === "function";
}

/**
 * Initializes the Stripe PaymentSheet with support for Stripe Connect Standard direct charges (ADR-0003).
 * If running on web, Expo Go, or CI, gracefully falls back to simulated payment sheet.
 */
export async function initStripePaymentSheet({
  paymentIntentClientSecret,
  merchantDisplayName = "Rally",
  stripeAccountId,
  returnURL = "rally://stripe-redirect",
}: InitStripePaymentSheetParams): Promise<StripePaymentSheetResult> {
  if (mockResultOverride) {
    return mockResultOverride;
  }

  const nativeStripe = getNativeStripe();
  if (!nativeStripe || typeof nativeStripe.initPaymentSheet !== "function") {
    if (__DEV__) {
      console.log(
        `[Stripe Mobile Adapter] Simulated initPaymentSheet: secret=${paymentIntentClientSecret.substring(
          0,
          12
        )}..., stripeAccountId=${stripeAccountId}`
      );
    }
    return { simulated: true };
  }

  try {
    const { error } = await nativeStripe.initPaymentSheet({
      paymentIntentClientSecret,
      merchantDisplayName,
      stripeAccountId,
      returnURL,
    });

    if (error) {
      return {
        error: {
          code: error.code || "PAYMENT_SHEET_INIT_ERROR",
          message: error.message || "Failed to initialize payment sheet",
        },
      };
    }

    return { simulated: false };
  } catch (err: any) {
    return {
      error: {
        code: "INIT_EXCEPTION",
        message: err.message || "Exception occurred during payment sheet initialization",
      },
    };
  }
}

/**
 * Presents the Stripe PaymentSheet.
 * If running on web or Expo Go, gracefully simulates a successful payment sheet presentation.
 */
export async function presentStripePaymentSheet(): Promise<StripePaymentSheetResult> {
  if (mockResultOverride) {
    return mockResultOverride;
  }

  const nativeStripe = getNativeStripe();
  if (!nativeStripe || typeof nativeStripe.presentPaymentSheet !== "function") {
    if (__DEV__) {
      console.log(
        "[Stripe Mobile Adapter] Simulated presentPaymentSheet: payment completed"
      );
    }
    return { simulated: true };
  }

  try {
    const { error } = await nativeStripe.presentPaymentSheet();
    if (error) {
      return {
        error: {
          code: error.code || "PAYMENT_SHEET_ERROR",
          message: error.message || "Payment sheet presentation failed",
        },
      };
    }

    return { simulated: false };
  } catch (err: any) {
    return {
      error: {
        code: "PRESENT_EXCEPTION",
        message: err.message || "Exception occurred during payment sheet presentation",
      },
    };
  }
}

/**
 * Local dev / simulated Stripe Connect webhook forwarder (mirrors `stripe listen`).
 * Only dispatches when the backend issued a fake PaymentIntent (`pi_fake_*`),
 * preserving R-PAY-1 (bookings and joins are confirmed ONLY via payment_intent.succeeded webhook).
 */
export async function completeSimulatedStripeWebhook(params: {
  paymentIntentId?: string;
  clientSecret?: string;
  amountPence: number;
  metadata?: Record<string, string>;
}): Promise<boolean> {
  const piId =
    params.paymentIntentId ||
    (params.clientSecret?.includes("_secret_")
      ? params.clientSecret.split("_secret_")[0]
      : undefined);

  if (!piId || !piId.startsWith("pi_fake_")) {
    return false;
  }

  const ts = Math.floor(Date.now() / 1000);
  const eventId = `evt_sim_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;

  const res = await apiRequest("/v1/webhooks/stripe/connect", {
    method: "POST",
    headers: {
      "stripe-signature": `t=${ts},v1=a1b2c3d4e5f60718293a4b5c6d7e8f90`,
    },
    body: JSON.stringify({
      id: eventId,
      type: "payment_intent.succeeded",
      data: {
        object: {
          id: piId,
          amount: params.amountPence,
          currency: "gbp",
          metadata: params.metadata ?? {},
        },
      },
    }),
  });

  return res.status >= 200 && res.status < 300;
}
