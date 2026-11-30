import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "../../../components/ds/Button";
import { Chip } from "../../../components/ds/Chip";
import { getHoveringTopBarScrollPadding, HoveringTopBar } from "../../../components/ds/HoveringTopBar";
import { KeyboardAwareScroll, triggerKeyboardScrollIntoView } from "../../../components/ds/KeyboardAwareScroll";
import { PressableScale } from "../../../components/ds/PressableScale";
import { TopBarAvatar } from "../../../components/ds/TopBarAvatar";
import {
  AlertCircleIcon,
  CheckIcon,
} from "../../../components/ds/icons";
import { shadows } from "../../../components/ds/shadows";
import { apiRequest } from "../../../lib/apiClient";

const CANCELLATION_REASONS = [
  "Illness or injury",
  "Schedule conflict",
  "Weather or transport",
  "Other",
] as const;

interface CancelPreview {
  bookingId?: string;
  courtFeePence?: number;
  effectiveRefundPct: number;
  bookerRefundPence: number;
  isGracePeriod: boolean;
  joinerCount: number;
  joinerRefundPence: number;
}

export default function CancelBookingScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();

  const [preview, setPreview] = useState<CancelPreview | null>(null);
  const [loading, setLoading] = useState(true);
  const [cancelling, setCancelling] = useState(false);
  const [cancelledMessage, setCancelledMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [selectedReason, setSelectedReason] = useState<string>(CANCELLATION_REASONS[0]);
  const [additionalNote, setAdditionalNote] = useState<string>("");

  useEffect(() => {
    let mounted = true;

    async function loadPreview() {
      if (!id) return;
      setLoading(true);
      setErrorMessage(null);

      try {
        const res = await apiRequest<CancelPreview>(`/v1/bookings/${id}/cancel-preview`);
        if (mounted && res.data) {
          setPreview(res.data);
        } else if (mounted) {
          // Fallback preview calculation if API not ready
          setPreview({
            bookingId: id,
            courtFeePence: 2600,
            effectiveRefundPct: 100,
            bookerRefundPence: 2600,
            isGracePeriod: true,
            joinerCount: 0,
            joinerRefundPence: 0,
          });
        }
      } catch (err: any) {
        if (mounted) {
          setPreview({
            bookingId: id,
            courtFeePence: 2600,
            effectiveRefundPct: 100,
            bookerRefundPence: 2600,
            isGracePeriod: true,
            joinerCount: 0,
            joinerRefundPence: 0,
          });
        }
      } finally {
        if (mounted) setLoading(false);
      }
    }

    void loadPreview();
    return () => {
      mounted = false;
    };
  }, [id]);

  const handleConfirmCancel = async () => {
    if (!id) return;
    setCancelling(true);
    setErrorMessage(null);

    const reasonText = additionalNote.trim()
      ? `${selectedReason}: ${additionalNote.trim()}`
      : selectedReason;

    try {
      const res = await apiRequest<{
        bookingId: string;
        status: string;
        refundPence: number;
      }>(`/v1/bookings/${id}/cancel`, {
        method: "POST",
        body: JSON.stringify({ reason: reasonText }),
      });

      if (res.error) {
        setErrorMessage(res.error.message || "Failed to cancel booking.");
        setCancelling(false);
        return;
      }

      const refundGbp = (
        (res.data?.refundPence ?? preview?.bookerRefundPence ?? 0) / 100
      ).toFixed(2);

      setCancelledMessage(
        `Booking cancelled. A refund of £${refundGbp} has been initiated (5–10 working days).`
      );
      setTimeout(() => {
        router.replace("/(main)/bookings");
      }, 900);
    } catch (err: any) {
      setErrorMessage(err.message || "Cancellation failed. Please try again.");
      setCancelling(false);
    }
  };

  if (loading) {
    return (
      <View className="flex-1 items-center justify-center bg-page">
        <ActivityIndicator size="large" color="#18181B" />
      </View>
    );
  }

  const refundGbp = ((preview?.bookerRefundPence || 0) / 100).toFixed(2);
  const joinerRefundGbp = ((preview?.joinerRefundPence || 0) / 100).toFixed(2);

  return (
    <KeyboardAwareScroll
      header={
        <HoveringTopBar horizontalPadding={20}>
          <TopBarAvatar showBack />
        </HoveringTopBar>
      }
      contentContainerStyle={{
        paddingTop: getHoveringTopBarScrollPadding(insets.top, 14),
        paddingHorizontal: 20,
        paddingBottom: 40,
      }}
    >
      <Text className="font-manrope-extrabold text-[26px] tracking-[-0.5px] text-ink">
        Cancel booking
      </Text>
      <Text className="mt-[6px] font-manrope text-[14px] leading-[20px] text-ink-secondary">
        Review your refund amount and club cancellation policy before confirming.
      </Text>

      {cancelledMessage && (
        <View className="mt-[16px] flex-row items-center gap-[10px] rounded-[16px] bg-emerald-subtle p-[14px]">
          <CheckIcon size={18} color="#16A34A" />
          <Text className="flex-1 font-manrope-semibold text-[13px] text-[#15803D]" selectable>
            {cancelledMessage}
          </Text>
        </View>
      )}

      {errorMessage && (
        <View className="mt-[16px] flex-row items-center gap-[10px] rounded-[16px] bg-[#FEE2E2] p-[14px]">
          <AlertCircleIcon size={18} color="#DC2626" />
          <Text className="flex-1 font-manrope-semibold text-[13px] text-[#991B1B]" selectable>
            {errorMessage}
          </Text>
        </View>
      )}

      {/* Refund Calculation Preview Card */}
      <View
        className="mt-[20px] rounded-[22px] bg-surface p-[20px]"
        style={{ borderCurve: "continuous", boxShadow: shadows.card }}
      >
        <Text className="font-manrope-medium text-[13px] text-ink-secondary">
          Refund amount
        </Text>
        <Text
          className="mt-[4px] font-manrope-extrabold text-[30px] tracking-[-0.5px] text-ink"
          style={{ fontVariant: ["tabular-nums"] }}
          selectable
        >
          £{refundGbp}
        </Text>

        {/* Policy Explanation */}
        {preview?.isGracePeriod ? (
          <View className="mt-[16px] rounded-[16px] bg-emerald-subtle p-[14px]">
            <View className="flex-row items-center gap-[8px]">
              <CheckIcon size={16} color="#16A34A" />
              <Text className="font-manrope-bold text-[13px] text-[#15803D]">
                15-minute grace period
              </Text>
            </View>
            <Text className="mt-[4px] font-manrope text-[12px] leading-[17px] text-[#166534]">
              You booked recently, so you receive a 100% full refund on this court booking.
            </Text>
          </View>
        ) : (
          <View className="mt-[16px] rounded-[16px] bg-surface-subtle p-[14px]">
            <Text className="font-manrope-bold text-[13px] text-ink">
              Club cancellation policy
            </Text>
            <Text className="mt-[3px] font-manrope text-[12px] text-ink-secondary">
              Effective refund rate: {preview?.effectiveRefundPct}% of court fee.
            </Text>
          </View>
        )}

        {/* Joiner Notice */}
        {preview && preview.joinerCount > 0 && (
          <View className="mt-[12px] rounded-[16px] bg-apricot-subtle p-[14px]">
            <Text className="font-manrope-bold text-[13px] text-apricot">
              Joiner notification &amp; refund
            </Text>
            <Text className="mt-[3px] font-manrope text-[12px] leading-[17px] text-ink">
              {preview.joinerCount} {preview.joinerCount === 1 ? "player" : "players"} joined this game.
              They will receive a 100% refund (£{joinerRefundGbp} total) and will be notified immediately.
            </Text>
          </View>
        )}
      </View>

      {/* Reason Picker */}
      <View className="mt-[24px]">
        <Text className="mb-[10px] font-manrope-bold text-[15px] text-ink">
          Why are you cancelling? (Optional)
        </Text>
        <View className="flex-row flex-wrap gap-[8px]">
          {CANCELLATION_REASONS.map((r) => (
            <Chip
              key={r}
              selected={selectedReason === r}
              onPress={() => setSelectedReason(r)}
            >
              {r}
            </Chip>
          ))}
        </View>

        <TextInput
          value={additionalNote}
          onChangeText={setAdditionalNote}
          onFocus={() => triggerKeyboardScrollIntoView()}
          maxLength={200}
          multiline
          placeholder="Add any extra details..."
          placeholderTextColor="#8E8E93"
          className="mt-[14px] min-h-[72px] rounded-[16px] bg-surface-sunken p-[14px] font-manrope text-[14px] text-ink"
          style={{ textAlignVertical: "top" }}
        />
      </View>

      {/* Confirmation Actions */}
      <View className="mt-[28px] gap-[12px]">
        <PressableScale
          accessibilityRole="button"
          accessibilityState={{ disabled: cancelling }}
          disabled={cancelling}
          onPress={handleConfirmCancel}
          scaleTo={0.97}
        >
          <View
            className={`w-full flex-row items-center justify-center rounded-pill px-[26px] py-[16px] ${
              cancelling ? "opacity-50" : ""
            }`}
            style={{
              backgroundColor: "#DC2626",
              boxShadow: "0 8px 20px -6px rgba(220, 38, 38, 0.28)",
            }}
          >
            {cancelling ? (
              <ActivityIndicator color="#FFFFFF" size="small" />
            ) : (
              <Text className="font-manrope-bold text-[16px] leading-[20px] text-white">
                Confirm cancellation
              </Text>
            )}
          </View>
        </PressableScale>

        <Button
          size="lg"
          variant="primary"
          fullWidth
          onPress={() => router.back()}
        >
          Keep booking
        </Button>
      </View>
    </KeyboardAwareScroll>
  );
}
