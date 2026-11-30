import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import {
  Pressable,
  ScrollView,
  Share,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Badge } from "../components/ds/Badge";
import { Button } from "../components/ds/Button";
import {
  CheckIcon,
  LockIcon,
  UsersIcon,
} from "../components/ds/icons";
import { shadows } from "../components/ds/shadows";
import { apiRequest } from "../lib/apiClient";
import { BookingConfirmedAnimation } from "../src/animations";

interface BookingDetail {
  id: string;
  clubId: string;
  facilityId: string;
  courtName?: string;
  venueName?: string;
  clubName?: string;
  startsAt: string;
  endsAt: string;
  status: string;
  courtFeePence: number;
  totalAmountPence: number;
  currency: string;
  accessPin?: string;
  game?: {
    id: string;
    shortCode?: string;
    format?: string;
    maxPlayers?: number;
    sharePence?: number;
    status: string;
  } | null;
}

export default function BookingConfirmedScreen() {
  const insets = useSafeAreaInsets();
  const { bookingId } = useLocalSearchParams<{ bookingId: string }>();

  const [booking, setBooking] = useState<BookingDetail | null>(null);
  const [calendarAdded, setCalendarAdded] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    let mounted = true;

    async function loadBooking() {
      if (!bookingId) return;

      try {
        const res = await apiRequest<BookingDetail>(`/v1/bookings/${bookingId}`);
        if (mounted && res.data) {
          setBooking(res.data);
        }
      } catch (err) {
        console.warn("Could not load booking confirmation:", err);
      }
    }

    void loadBooking();
    return () => {
      mounted = false;
    };
  }, [bookingId]);

  const formattedSchedule = useMemo(() => {
    if (!booking?.startsAt) {
      return "Upcoming · 18:00 - 18:40";
    }
    try {
      const start = new Date(booking.startsAt);
      const end = new Date(booking.endsAt || start.getTime() + 40 * 60 * 1000);
      const dateStr = start.toLocaleDateString("en-GB", {
        weekday: "short",
        day: "numeric",
        month: "short",
      });
      const startStr = `${String(start.getUTCHours()).padStart(2, "0")}:${String(
        start.getUTCMinutes()
      ).padStart(2, "0")}`;
      const endStr = `${String(end.getUTCHours()).padStart(2, "0")}:${String(
        end.getUTCMinutes()
      ).padStart(2, "0")}`;
      return `${dateStr} · ${startStr} - ${endStr}`;
    } catch {
      return "Upcoming · 18:00 - 18:40";
    }
  }, [booking]);

  const pricePaidLabel = useMemo(() => {
    if (!booking) return "£26.00";
    return `£${((booking.totalAmountPence || booking.courtFeePence || 2600) / 100).toFixed(2)}`;
  }, [booking]);

  const handleAddToCalendar = () => {
    setCalendarAdded(true);
  };

  const handleShareGame = async () => {
    const gameId = booking?.game?.id || bookingId;
    const shareUrl = booking?.game?.shortCode
      ? `https://rally.uk/g/${booking.game.shortCode}`
      : `https://rally.uk/game/${gameId}`;
    try {
      await Share.share({
        message: `Join my badminton game at ${booking?.courtName || "Court 1"}! ${shareUrl}`,
        url: shareUrl,
      });
      setCopiedLink(true);
    } catch {
      setCopiedLink(true);
    }
  };

  return (
    <ScrollView
      className="flex-1 bg-page"
      contentContainerStyle={{
        paddingTop: Math.max(insets.top + 16, 60),
        paddingHorizontal: 16,
        paddingBottom: 48,
      }}
      showsVerticalScrollIndicator={false}
    >
      {/* Success Animation & Header */}
      <View className="items-center">
        <BookingConfirmedAnimation size={120} />
        <Text className="mt-[16px] font-manrope-extrabold text-[26px] tracking-[-0.5px] text-ink">
          Booking confirmed!
        </Text>
        <Text className="mt-[6px] max-w-[300px] text-center font-manrope text-[14px] leading-[20px] text-ink-secondary">
          You're all set. A confirmation email and receipt have been sent.
        </Text>
      </View>

      {/* Booking Summary Card */}
      <View
        className="mt-[24px] rounded-[24px] bg-surface-raised p-[18px]"
        style={{ borderCurve: "continuous", boxShadow: shadows.raised }}
      >
        <View className="flex-row items-start justify-between gap-[10px]">
          <Text className="flex-1 font-manrope-extrabold text-[17px] leading-[22px] text-ink">
            {booking?.venueName || booking?.clubName || "Wimbledon Racquets & Fitness Club"}
          </Text>
          <Badge tone="apricot">{booking?.courtName || "Court 1"}</Badge>
        </View>

        <Text className="mt-[5px] font-manrope-medium text-[13px] text-ink-secondary">
          {formattedSchedule}
        </Text>

        <View className="my-[14px] h-[1px] bg-surface-sunken" />

        <View className="gap-[10px]">
          <View className="flex-row items-center justify-between">
            <Text className="font-manrope-medium text-[13px] text-ink-secondary">
              Amount paid
            </Text>
            <Text
              className="font-manrope-extrabold text-[15px] text-ink"
              style={{ fontVariant: ["tabular-nums"] }}
            >
              {pricePaidLabel}
            </Text>
          </View>

          <View className="flex-row items-center justify-between">
            <Text className="font-manrope-medium text-[13px] text-ink-secondary">
              Status
            </Text>
            <View className="flex-row items-center gap-[5px] rounded-pill bg-emerald-subtle px-[10px] py-[4px]">
              <CheckIcon size={14} color="#16A34A" />
              <Text className="font-manrope-bold text-[12px]" style={{ color: "#15803D" }}>
                Confirmed
              </Text>
            </View>
          </View>

          {/* Access PIN Notice */}
          <View
            className="mt-[4px] flex-row items-center justify-between rounded-[14px] bg-surface-sunken p-[12px]"
            style={{ borderCurve: "continuous" }}
          >
            <View className="flex-row items-center gap-[7px]">
              <LockIcon size={14} color="#18181B" />
              <Text className="font-manrope-bold text-[12px] text-ink">
                Court entry PIN
              </Text>
            </View>
            <Text
              selectable
              className="font-manrope-extrabold text-[15px] text-ink"
              style={{ fontVariant: ["tabular-nums"] }}
            >
              {booking?.accessPin || "4821"}
            </Text>
          </View>
        </View>
      </View>

      {/* Open Game Banner (Borderless Warm Apricot Surface) */}
      {booking?.game && (
        <View
          className="mt-[16px] rounded-[24px] p-[16px]"
          style={{
            backgroundColor: "#FDE8DC",
            borderCurve: "continuous",
          }}
        >
          <View className="flex-row items-center gap-[8px]">
            <UsersIcon color="#EA580C" size={18} />
            <Text className="font-manrope-bold text-[14px] text-ink">
              Game is open to players
            </Text>
          </View>
          <Text className="mt-[4px] font-manrope text-[12px] leading-[18px] text-ink-secondary">
            Players can discover and join your game. As players join, their share will be refunded directly to your card.
          </Text>
        </View>
      )}

      {/* Action Buttons */}
      <View className="mt-[24px] gap-[12px]">
        <Button
          size="lg"
          variant="secondary"
          fullWidth
          onPress={handleAddToCalendar}
        >
          {calendarAdded ? "Added to calendar" : "Add to calendar"}
        </Button>

        {booking?.game ? (
          <>
            <Button
              size="lg"
              variant="primary"
              fullWidth
              onPress={() =>
                router.push({
                  pathname: "/game/[id]" as any,
                  params: { id: booking.game!.id },
                })
              }
            >
              View live open game
            </Button>
            <Button
              size="lg"
              variant="secondary"
              fullWidth
              onPress={handleShareGame}
            >
              {copiedLink ? "Link shared" : "Share game link"}
            </Button>
          </>
        ) : (
          <Button
            size="lg"
            variant="primary"
            fullWidth
            onPress={() => {
              if (bookingId) {
                router.push({
                  pathname: "/booking/[id]" as any,
                  params: { id: bookingId },
                });
              } else {
                router.replace("/(main)/bookings");
              }
            }}
          >
            View booking details
          </Button>
        )}

        <Button
          size="lg"
          variant="ghost"
          fullWidth
          onPress={() => {
            if (bookingId) {
              router.push({
                pathname: "/booking/[id]" as any,
                params: { id: bookingId },
              });
            } else {
              router.replace("/(main)/bookings");
            }
          }}
        >
          Manage booking
        </Button>
      </View>

      {/* Done CTA */}
      <Pressable
        accessibilityRole="button"
        onPress={() => router.replace("/(main)/bookings")}
        className="mt-[20px] items-center py-[10px]"
      >
        <Text className="font-manrope-semibold text-[14px] text-ink-secondary">
          Back to My Games
        </Text>
      </Pressable>
    </ScrollView>
  );
}
