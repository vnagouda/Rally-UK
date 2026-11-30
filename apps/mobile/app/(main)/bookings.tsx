import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import {
  Image,
  RefreshControl,
  ScrollView,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Badge } from "../../components/ds/Badge";
import { Button } from "../../components/ds/Button";
import { getHoveringTopBarScrollPadding, HoveringTopBar } from "../../components/ds/HoveringTopBar";
import { PressableScale } from "../../components/ds/PressableScale";
import { TopBarAvatar } from "../../components/ds/TopBarAvatar";
import {
  AlertCircleIcon,
  ChevronRightIcon,
} from "../../components/ds/icons";
import { shadows } from "../../components/ds/shadows";
import { apiRequest } from "../../lib/apiClient";
import { illustrations } from "../../assets";
import { LoadingAnimation } from "../../src/animations";

export interface BookingSummary {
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
  isHost?: boolean;
  hasGame?: boolean;
  gameId?: string | null;
  gameStatus?: string | null;
  itemKind?: "booking" | "joined_game";
  myRole?: "host" | "player" | "waitlisted";
  myStatus?: string;
}

export default function BookingsScreen() {
  const insets = useSafeAreaInsets();
  const [segment, setSegment] = useState<"upcoming" | "past">("upcoming");
  const [bookings, setBookings] = useState<BookingSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [isOffline, setIsOffline] = useState(false);

  const fetchBookings = useCallback(async (isPullToRefresh = false) => {
    if (isPullToRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }

    try {
      const [bookingsRes, gamesRes] = await Promise.all([
        apiRequest<{ data: BookingSummary[] }>("/v1/me/bookings"),
        apiRequest<{ games?: any[]; data?: any[] }>("/v1/me/games"),
      ]);

      if (bookingsRes.status === 0 && gamesRes.status === 0) {
        setIsOffline(true);
        return;
      }

      setIsOffline(false);
      const ownedBookings: BookingSummary[] = (bookingsRes.data?.data ?? []).map((b) => ({
        ...b,
        itemKind: "booking",
        isHost: true,
      }));
      const ownedBookingIds = new Set(ownedBookings.map((b) => b.id));

      const joinedGames: BookingSummary[] = (gamesRes.data?.games ?? gamesRes.data?.data ?? [])
        .filter((g: any) => !ownedBookingIds.has(g.bookingId))
        .map((g: any) => ({
          id: g.id,
          clubId: g.clubId,
          facilityId: g.facilityId,
          courtName: g.facilityName || "Court",
          venueName: g.venueName || "Wimbledon Racquets & Fitness Club",
          clubName: g.venueName || "Wimbledon Racquets & Fitness Club",
          startsAt: g.startsAt,
          endsAt: g.endsAt,
          status:
            g.status === "cancelled"
              ? "cancelled_by_club"
              : g.status === "completed"
                ? "completed"
                : g.myStatus === "requested"
                  ? "requested"
                  : g.myRole === "waitlisted"
                    ? "waitlisted"
                    : "confirmed",
          courtFeePence: g.sharePence ?? 0,
          totalAmountPence: (g.sharePence ?? 0) + (g.guestFeePence ?? 0),
          currency: "GBP",
          isHost: g.myRole === "host",
          hasGame: true,
          gameId: g.id,
          gameStatus: g.status,
          itemKind: "joined_game",
          myRole: g.myRole,
          myStatus: g.myStatus,
        }));

      const combined = [...ownedBookings, ...joinedGames].sort(
        (a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime()
      );
      setBookings(combined);
    } catch {
      setIsOffline(true);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void fetchBookings();
    }, [fetchBookings])
  );

  // Partition into upcoming and past
  const now = new Date();
  const upcomingList = bookings.filter((b) => {
    const isPastByTime = new Date(b.endsAt || b.startsAt).getTime() < now.getTime();
    const isPastStatus = ["completed", "cancelled_by_user", "cancelled_by_club", "expired"].includes(
      b.status
    );
    return !isPastByTime && !isPastStatus;
  });

  const pastList = bookings.filter((b) => {
    const isPastByTime = new Date(b.endsAt || b.startsAt).getTime() < now.getTime();
    const isPastStatus = ["completed", "cancelled_by_user", "cancelled_by_club", "expired"].includes(
      b.status
    );
    return isPastByTime || isPastStatus;
  });

  const activeList = segment === "upcoming" ? upcomingList : pastList;

  const formatDate = (iso: string) => {
    try {
      const d = new Date(iso);
      return d.toLocaleDateString("en-GB", {
        weekday: "short",
        day: "numeric",
        month: "short",
      });
    } catch {
      return iso;
    }
  };

  const formatTimeRange = (startsAt: string, endsAt: string) => {
    try {
      const start = new Date(startsAt);
      const end = new Date(endsAt);
      const s = `${String(start.getUTCHours()).padStart(2, "0")}:${String(
        start.getUTCMinutes()
      ).padStart(2, "0")}`;
      const e = `${String(end.getUTCHours()).padStart(2, "0")}:${String(
        end.getUTCMinutes()
      ).padStart(2, "0")}`;
      return `${s} - ${e}`;
    } catch {
      return "";
    }
  };

  const renderStatusChip = (b: BookingSummary) => {
    if (b.status === "pending_payment") {
      return <Badge tone="apricot">Confirming</Badge>;
    }
    if (b.status === "requested") {
      return <Badge tone="apricot">Requested</Badge>;
    }
    if (b.status === "waitlisted") {
      return <Badge tone="apricot">Waitlisted</Badge>;
    }
    if (b.status === "cancelled_by_club") {
      return <Badge tone="danger">Cancelled by club</Badge>;
    }
    if (b.status === "cancelled_by_user" || b.status === "expired") {
      return <Badge tone="neutral">Cancelled</Badge>;
    }
    if (b.status === "completed") {
      return <Badge tone="neutral">Completed</Badge>;
    }
    if (b.gameStatus === "open") {
      return <Badge tone="apricot">Open game</Badge>;
    }
    if (b.gameStatus === "full") {
      return <Badge tone="obsidian">Full</Badge>;
    }
    return <Badge tone="emerald">Confirmed</Badge>;
  };

  return (
    <View className="flex-1 bg-page">
      {isOffline && (
        <View
          className="flex-row items-center justify-center gap-[6px] bg-apricot-subtle px-[16px] py-[10px]"
          style={{ paddingTop: Math.max(insets.top + 8, 12) }}
        >
          <AlertCircleIcon size={14} color="#EA580C" />
          <Text className="font-manrope-semibold text-[12px] text-ink">
            You&apos;re offline. Showing cached bookings.
          </Text>
        </View>
      )}

      {/* Hovering Top App Bar */}
      <HoveringTopBar horizontalPadding={20}>
        <TopBarAvatar title="My Games" showInboxBell />
      </HoveringTopBar>

      <ScrollView
        className="flex-1"
        contentContainerStyle={{
          paddingTop: getHoveringTopBarScrollPadding(insets.top, 14),
          paddingHorizontal: 20,
          paddingBottom: 40,
        }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void fetchBookings(true)}
            tintColor="#18181B"
          />
        }
      >
        {/* Segmented Controls: Upcoming vs Past */}
        <View className="mb-[20px] flex-row gap-[4px] rounded-pill bg-surface-sunken p-[4px]">
          {(["upcoming", "past"] as const).map((key) => {
            const active = segment === key;
            const count = key === "upcoming" ? upcomingList.length : pastList.length;
            return (
              <View key={key} className="flex-1">
                <PressableScale
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  onPress={() => setSegment(key)}
                  scaleTo={0.98}
                >
                  <View
                    className={`items-center rounded-pill py-[10px] ${
                      active ? "bg-surface" : ""
                    }`}
                    style={active ? { boxShadow: shadows.pill } : undefined}
                  >
                    <Text
                      className={`text-[13px] ${
                        active
                          ? "font-manrope-bold text-ink"
                          : "font-manrope-semibold text-ink-secondary"
                      }`}
                      style={{ fontVariant: ["tabular-nums"] }}
                    >
                      {key === "upcoming" ? `Upcoming (${count})` : `Past (${count})`}
                    </Text>
                  </View>
                </PressableScale>
              </View>
            );
          })}
        </View>

        {loading && !refreshing ? (
          <View className="py-[48px] items-center">
            <LoadingAnimation size={110} />
          </View>
        ) : activeList.length === 0 ? (
          <View
            className="items-center rounded-[24px] bg-surface px-[24px] py-[36px]"
            style={{ boxShadow: shadows.card }}
          >
            <Image
              source={illustrations["empty-no-bookings"]}
              style={{ width: 150, height: 130 }}
              resizeMode="contain"
            />
            <Text className="mt-[14px] text-center font-manrope-bold text-[18px] text-ink">
              {segment === "upcoming"
                ? "No upcoming bookings"
                : "No past games or bookings"}
            </Text>
            <Text className="mt-[6px] text-center font-manrope text-[14px] leading-[20px] text-ink-secondary">
              {segment === "upcoming"
                ? "Book a badminton court or join an open game to get playing."
                : "Your completed and past bookings will appear here."}
            </Text>
            {segment === "upcoming" && (
              <View className="mt-[24px] flex-row gap-[10px]">
                <Button
                  size="md"
                  variant="secondary"
                  onPress={() => router.push("/(main)/games")}
                >
                  Browse games
                </Button>
                <Button
                  size="md"
                  variant="primary"
                  onPress={() => router.push("/(main)/book")}
                >
                  Find a court
                </Button>
              </View>
            )}
          </View>
        ) : (
          <View className="gap-[14px]">
            {activeList.map((b) => {
              const totalGbp = (
                (b.totalAmountPence ?? b.courtFeePence ?? 0) / 100
              ).toFixed(2);
              const dateLabel = formatDate(b.startsAt);
              const timeLabel = formatTimeRange(b.startsAt, b.endsAt);

              return (
                <PressableScale
                  key={`${b.itemKind}-${b.id}`}
                  accessibilityRole="button"
                  scaleTo={0.98}
                  onPress={() => {
                    if (b.itemKind === "joined_game" && b.gameId) {
                      router.push({
                        pathname: "/game/[id]" as any,
                        params: { id: b.gameId },
                      });
                    } else {
                      router.push({
                        pathname: "/booking/[id]" as any,
                        params: { id: b.id },
                      });
                    }
                  }}
                >
                  <View
                    className={`rounded-[22px] bg-surface p-[18px] ${
                      segment === "past" ? "opacity-80" : ""
                    }`}
                    style={{
                      borderCurve: "continuous",
                      boxShadow: shadows.card,
                    }}
                  >
                    <View className="flex-row items-center justify-between gap-[10px]">
                      <Text
                        className="flex-1 font-manrope-bold text-[16px] text-ink"
                        numberOfLines={1}
                      >
                        {b.venueName || b.clubName || "Wimbledon Racquets & Fitness Club"}
                      </Text>
                      {renderStatusChip(b)}
                    </View>

                    <View className="mt-[8px] flex-row flex-wrap items-center gap-[8px]">
                      <Badge tone="neutral">{b.courtName || "Court"}</Badge>
                      <Text
                        className="font-manrope-medium text-[13px] text-ink-secondary"
                        style={{ fontVariant: ["tabular-nums"] }}
                      >
                        {dateLabel} · {timeLabel}
                      </Text>
                    </View>

                    <View className="mt-[14px] flex-row items-center justify-between rounded-[14px] bg-surface-subtle px-[14px] py-[10px]">
                      <View className="flex-row items-center gap-[6px]">
                        <Text
                          className="font-manrope-bold text-[15px] text-ink"
                          style={{ fontVariant: ["tabular-nums"] }}
                        >
                          {Number(totalGbp) === 0 ? "Free" : `£${totalGbp}`}
                        </Text>
                        <Text className="font-manrope text-[12px] text-ink-muted">
                          {b.itemKind === "joined_game"
                            ? b.myRole === "waitlisted"
                              ? "Waitlist"
                              : "Joined player"
                            : "Court booker"}
                        </Text>
                      </View>

                      <View className="flex-row items-center gap-[6px]">
                        <Text className="font-manrope-bold text-[12px] text-obsidian">
                          {b.itemKind === "joined_game" ? "Open game" : "View detail"}
                        </Text>
                        <ChevronRightIcon color="#18181B" />
                      </View>
                    </View>
                  </View>
                </PressableScale>
              );
            })}
          </View>
        )}
      </ScrollView>
    </View>
  );
}
