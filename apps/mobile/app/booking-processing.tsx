import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Text, View } from "react-native";

import { Button } from "../components/ds/Button";
import { AlertCircleIcon } from "../components/ds/icons";
import { shadows } from "../components/ds/shadows";
import { apiRequest } from "../lib/apiClient";
import { LoadingAnimation, PaymentFailedAnimation } from "../src/animations";

export default function BookingProcessingScreen() {
  const { bookingId } = useLocalSearchParams<{ bookingId: string }>();

  const [status, setStatus] = useState<
    "polling" | "confirmed" | "failed" | "failed_slot_lost" | "timeout"
  >("polling");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const pollIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const startTimeRef = useRef<number>(Date.now());

  useEffect(() => {
    if (!bookingId) {
      setStatus("failed");
      setErrorMessage("No booking ID provided.");
      return;
    }

    startTimeRef.current = Date.now();

    const poll = async () => {
      const elapsed = Date.now() - startTimeRef.current;
      if (elapsed >= 60_000) {
        if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
        setStatus("timeout");
        setTimeout(() => {
          router.replace("/(main)/bookings");
        }, 2000);
        return;
      }

      try {
        const res = await apiRequest<{ status: string }>(`/v1/bookings/${bookingId}`);

        if (res.data) {
          const currentStatus = res.data.status;

          if (currentStatus === "confirmed") {
            if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
            setStatus("confirmed");
            router.replace({
              pathname: "/booking-confirmed",
              params: { bookingId },
            });
            return;
          }

          if (currentStatus === "failed_slot_lost") {
            if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
            setStatus("failed_slot_lost");
            return;
          }

          if (currentStatus === "failed") {
            if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
            setStatus("failed");
            return;
          }
        }
      } catch (err: any) {
        console.warn("Polling error (will retry):", err);
      }
    };

    void poll();
    pollIntervalRef.current = setInterval(poll, 1500);

    return () => {
      if (pollIntervalRef.current) {
        clearInterval(pollIntervalRef.current);
      }
    };
  }, [bookingId]);

  return (
    <View className="flex-1 items-center justify-center bg-page px-[24px]">
      {status === "polling" && (
        <View className="items-center">
          <LoadingAnimation size={140} />
          <Text className="mt-[20px] font-manrope-extrabold text-[22px] tracking-[-0.3px] text-ink">
            Confirming with the club...
          </Text>
          <Text className="mt-[8px] max-w-[280px] text-center font-manrope text-[14px] leading-[20px] text-ink-secondary">
            Holding your court and processing payment securely. This usually takes just a few seconds.
          </Text>
        </View>
      )}

      {status === "timeout" && (
        <View className="items-center">
          <ActivityIndicator size="large" color="#EA580C" />
          <Text className="mt-[20px] font-manrope-extrabold text-[20px] text-ink">
            Almost there...
          </Text>
          <Text className="mt-[8px] max-w-[280px] text-center font-manrope text-[14px] leading-[20px] text-ink-secondary">
            This is taking slightly longer than usual. Moving to My Games—we'll update the status the moment the club confirms.
          </Text>
        </View>
      )}

      {status === "failed_slot_lost" && (
        <View
          className="w-full max-w-[340px] items-center rounded-[28px] bg-surface-raised p-[24px]"
          style={{ borderCurve: "continuous", boxShadow: shadows.raised }}
        >
          <View
            className="mb-[14px] h-[52px] w-[52px] items-center justify-center rounded-full"
            style={{ backgroundColor: "#FEE2E2" }}
          >
            <AlertCircleIcon size={26} color="#DC2626" />
          </View>
          <Text className="text-center font-manrope-extrabold text-[19px] text-ink">
            Court unavailable
          </Text>
          <Text className="mt-[10px] text-center font-manrope text-[13px] leading-[20px] text-ink-secondary">
            Sorry, that court was taken while your payment was processing. You've been refunded in full.
          </Text>
          <View className="mt-[24px] w-full gap-[10px]">
            <Button
              variant="primary"
              size="md"
              fullWidth
              onPress={() => router.replace("/(main)/book")}
            >
              Choose another slot
            </Button>
            <Button
              variant="secondary"
              size="md"
              fullWidth
              onPress={() => router.replace("/(main)/bookings")}
            >
              View my bookings
            </Button>
          </View>
        </View>
      )}

      {status === "failed" && (
        <View
          className="w-full max-w-[340px] items-center rounded-[28px] bg-surface-raised p-[24px]"
          style={{ borderCurve: "continuous", boxShadow: shadows.raised }}
        >
          <PaymentFailedAnimation size={90} />
          <Text className="mt-[16px] text-center font-manrope-extrabold text-[19px] text-ink">
            Payment failed
          </Text>
          <Text className="mt-[8px] text-center font-manrope text-[13px] leading-[19px] text-ink-secondary">
            {errorMessage || "Payment didn't go through. You haven't been charged."}
          </Text>
          <View className="mt-[24px] w-full gap-[10px]">
            <Button
              variant="primary"
              size="md"
              fullWidth
              onPress={() =>
                router.replace({
                  pathname: "/booking-checkout",
                  params: { bookingId },
                })
              }
            >
              Try again
            </Button>
            <Button
              variant="secondary"
              size="md"
              fullWidth
              onPress={() => router.replace("/(main)/book")}
            >
              Choose another slot
            </Button>
          </View>
        </View>
      )}
    </View>
  );
}
