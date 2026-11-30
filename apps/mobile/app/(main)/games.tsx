import { router, useFocusEffect } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle, Path } from "react-native-svg";

import { Badge } from "../../components/ds/Badge";
import { BrandedMapView } from "../../components/ds/BrandedMapView";
import { BrandAvatar } from "../../components/ds/BrandWidgets";
import { Button } from "../../components/ds/Button";
import { Chip } from "../../components/ds/Chip";
import { IconButton } from "../../components/ds/IconButton";
import { PressableScale } from "../../components/ds/PressableScale";
import { SilkWaveHero } from "../../components/ds/SilkWaveHero";
import { TopBarAvatar } from "../../components/ds/TopBarAvatar";
import {
  CheckIcon,
  ChevronRightIcon,
  CloseIcon,
  LockIcon,
  MapPinIcon,
} from "../../components/ds/icons";
import { shadows } from "../../components/ds/shadows";
import { Icon } from "../../src/components/Icon";
import { apiRequest } from "../../lib/apiClient";
import { useProfile } from "../../lib/profileStore";
import { illustrations } from "../../assets";

export interface ApiGameSummary {
  id: string;
  shortCode: string;
  bookingId: string;
  clubId: string;
  venueId: string;
  facilityId: string;
  venueName: string;
  facilityName: string;
  hostUserId: string;
  hostDisplayName: string;
  hostReliabilityPct: number;
  format: "singles" | "doubles";
  status: "open" | "full" | "closed" | "in_progress" | "completed" | "cancelled";
  joinMode: "instant" | "approval";
  costSplit: "equal" | "host_covers";
  visibility: "public" | "link_only";
  minPlayersToPlay: number;
  maxPlayers: number;
  playersWanted: number;
  levelMin: number;
  levelMax: number;
  dropCutoffHours: number;
  cutoffAt: string;
  startsAt: string;
  endsAt: string;
  courtFeePence: number;
  sharePence: number;
  guestFeePence: number;
  distanceMiles?: number;
  recommendedScore?: number;
  spotsLeft?: number;
  note?: string;
}

interface NextUpcomingItem {
  id: string;
  itemKind: "booking" | "joined_game";
  venueName: string;
  courtName: string;
  startsAt: string;
  endsAt: string;
  status: string;
  totalAmountPence: number;
  accessPin?: string;
  myRole?: "host" | "player" | "waitlisted";
}

const SEEDED_FALLBACK_GAMES: ApiGameSummary[] = [
  {
    id: "1",
    shortCode: "g_wrfc01",
    bookingId: "bk_demo_1",
    clubId: "club_wrfc",
    venueId: "ven_wrfc",
    facilityId: "fac_wrfc_court_1",
    venueName: "Wimbledon Racquets & Fitness Club",
    facilityName: "Court 1 (Championship)",
    hostUserId: "usr_player_1",
    hostDisplayName: "David S.",
    hostReliabilityPct: 95,
    format: "doubles",
    status: "open",
    joinMode: "instant",
    costSplit: "equal",
    visibility: "public",
    minPlayersToPlay: 4,
    maxPlayers: 4,
    playersWanted: 3,
    levelMin: 3,
    levelMax: 5,
    dropCutoffHours: 24,
    cutoffAt: "2026-11-27T18:00:00.000Z",
    startsAt: "2026-11-28T18:00:00.000Z",
    endsAt: "2026-11-28T19:00:00.000Z",
    courtFeePence: 2600,
    sharePence: 650,
    guestFeePence: 0,
    distanceMiles: 0.8,
    recommendedScore: 0.92,
    spotsLeft: 2,
    note: "Competitive social doubles, feather shuttles provided.",
  },
  {
    id: "2",
    shortCode: "g_wrfc02",
    bookingId: "bk_demo_2",
    clubId: "club_wrfc",
    venueId: "ven_wrfc",
    facilityId: "fac_wrfc_court_3",
    venueName: "Wimbledon Racquets & Fitness Club",
    facilityName: "Court 3",
    hostUserId: "usr_player_3",
    hostDisplayName: "Marcus T.",
    hostReliabilityPct: 88,
    format: "singles",
    status: "open",
    joinMode: "approval",
    costSplit: "equal",
    visibility: "public",
    minPlayersToPlay: 2,
    maxPlayers: 2,
    playersWanted: 1,
    levelMin: 4,
    levelMax: 6,
    dropCutoffHours: 12,
    cutoffAt: "2026-11-28T07:00:00.000Z",
    startsAt: "2026-11-28T19:00:00.000Z",
    endsAt: "2026-11-28T20:00:00.000Z",
    courtFeePence: 2600,
    sharePence: 1300,
    guestFeePence: 0,
    distanceMiles: 0.8,
    recommendedScore: 0.85,
    spotsLeft: 1,
    note: "Looking for a fast-paced singles hit.",
  },
  {
    id: "3",
    shortCode: "g_wrfc03",
    bookingId: "bk_demo_3",
    clubId: "club_wrfc",
    venueId: "ven_wrfc",
    facilityId: "fac_wrfc_court_2",
    venueName: "Wimbledon Racquets & Fitness Club",
    facilityName: "Court 2",
    hostUserId: "usr_player_4",
    hostDisplayName: "Emma W.",
    hostReliabilityPct: 92,
    format: "doubles",
    status: "full",
    joinMode: "instant",
    costSplit: "host_covers",
    visibility: "public",
    minPlayersToPlay: 4,
    maxPlayers: 4,
    playersWanted: 3,
    levelMin: 2,
    levelMax: 4,
    dropCutoffHours: 24,
    cutoffAt: "2026-11-28T10:00:00.000Z",
    startsAt: "2026-11-29T10:00:00.000Z",
    endsAt: "2026-11-29T11:00:00.000Z",
    courtFeePence: 1800,
    sharePence: 0,
    guestFeePence: 0,
    distanceMiles: 0.8,
    recommendedScore: 0.79,
    spotsLeft: 0,
    note: "Sunday morning social session.",
  },
];

function formatGameWhen(startsAt: string, endsAt: string): string {
  try {
    const s = new Date(startsAt);
    const e = new Date(endsAt);
    const dayStr = s.toLocaleDateString("en-GB", {
      weekday: "short",
      day: "numeric",
      month: "short",
    });
    const startH = `${String(s.getUTCHours()).padStart(2, "0")}:${String(
      s.getUTCMinutes()
    ).padStart(2, "0")}`;
    const endH = `${String(e.getUTCHours()).padStart(2, "0")}:${String(
      e.getUTCMinutes()
    ).padStart(2, "0")}`;
    return `${dayStr} · ${startH}–${endH}`;
  } catch {
    return "Sat 28 Nov · 18:00–19:00";
  }
}

function formatHeroDayTime(startsAt: string): string {
  try {
    const s = new Date(startsAt);
    const dayStr = s.toLocaleDateString("en-GB", {
      weekday: "short",
      day: "numeric",
      month: "short",
    });
    const timeStr = `${String(s.getUTCHours()).padStart(2, "0")}:${String(
      s.getUTCMinutes()
    ).padStart(2, "0")}`;
    return `${dayStr}, ${timeStr}`;
  } catch {
    return "Upcoming";
  }
}

export default function GamesScreen() {
  const insets = useSafeAreaInsets();
  const profile = useProfile();
  const userLevel = Number(profile.effectiveLevel || profile.selfLevel || 4.0);
  const isMember = profile.clubMembership?.status === "active";
  const playerName =
    profile.firstName?.trim() || profile.displayName?.trim() || "Player";

  const [apiGames, setApiGames] = useState<ApiGameSummary[]>([]);
  const [unfilteredGames, setUnfilteredGames] = useState<ApiGameSummary[]>(SEEDED_FALLBACK_GAMES);
  const [nextUpcoming, setNextUpcoming] = useState<NextUpcomingItem | null>(null);
  const [nextBookingPin, setNextBookingPin] = useState<string>("4821");
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<"list" | "map">("list");

  // Filter State
  const [fitsMe, setFitsMe] = useState(false);
  const [formatFilter, setFormatFilter] = useState<"all" | "doubles" | "singles">("all");
  const [instantOnly, setInstantOnly] = useState(false);
  const [maxPricePence, setMaxPricePence] = useState<number | null>(null);
  const [levelMin, setLevelMin] = useState<number>(1);
  const [levelMax, setLevelMax] = useState<number>(7);
  const [radiusMiles, setRadiusMiles] = useState<number>(10);
  const [filtersSheetOpen, setFiltersSheetOpen] = useState(false);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (fitsMe) params.set("fitsMe", "true");
      if (formatFilter !== "all") params.set("format", formatFilter);
      if (instantOnly) params.set("instantOnly", "true");
      if (maxPricePence !== null) params.set("maxPricePence", String(maxPricePence));
      if (levelMin > 1) params.set("levelMin", String(levelMin));
      if (levelMax < 7) params.set("levelMax", String(levelMax));
      params.set("radius", String(radiusMiles));

      const hasActiveFilters =
        fitsMe ||
        formatFilter !== "all" ||
        instantOnly ||
        maxPricePence !== null ||
        levelMin > 1 ||
        levelMax < 7;

      const [gamesRes, baseGamesRes, myBookingsRes, myGamesRes] = await Promise.all([
        apiRequest<{ games?: ApiGameSummary[]; data?: ApiGameSummary[] }>(
          `/v1/games?${params.toString()}`
        ),
        hasActiveFilters
          ? apiRequest<{ games?: ApiGameSummary[]; data?: ApiGameSummary[] }>(
            `/v1/games?radius=${radiusMiles}`
          )
          : Promise.resolve(null),
        apiRequest<{ data?: any[] }>("/v1/me/bookings"),
        apiRequest<{ games?: any[]; data?: any[] }>("/v1/me/games"),
      ]);

      if (gamesRes.status === 200 && gamesRes.data) {
        const list = gamesRes.data.games ?? gamesRes.data.data ?? [];
        setApiGames(list);
        if (!hasActiveFilters) {
          setUnfilteredGames(list);
        } else if (baseGamesRes?.status === 200 && baseGamesRes.data) {
          setUnfilteredGames(baseGamesRes.data.games ?? baseGamesRes.data.data ?? list);
        }
      } else {
        setApiGames(SEEDED_FALLBACK_GAMES);
        setUnfilteredGames(SEEDED_FALLBACK_GAMES);
      }

      // Compute next upcoming booking or joined game
      const ownedBookings: NextUpcomingItem[] = (myBookingsRes.data?.data ?? []).map((b: any) => ({
        id: b.id,
        itemKind: "booking" as const,
        venueName: b.venueName || b.clubName || "Wimbledon Racquets & Fitness Club",
        courtName: b.courtName || b.facilityName || "Court",
        startsAt: b.startsAt,
        endsAt: b.endsAt,
        status: b.status,
        totalAmountPence: b.totalAmountPence ?? b.courtFeePence ?? 0,
        accessPin: b.accessPin,
        myRole: "host" as const,
      }));
      const ownedBookingIds = new Set(ownedBookings.map((b) => b.id));

      const joinedGames: NextUpcomingItem[] = (
        myGamesRes.data?.games ??
        myGamesRes.data?.data ??
        []
      )
        .filter((g: any) => !ownedBookingIds.has(g.bookingId))
        .map((g: any) => ({
          id: g.id,
          itemKind: "joined_game" as const,
          venueName: g.venueName || "Wimbledon Racquets & Fitness Club",
          courtName: g.facilityName || "Court",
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
          totalAmountPence: (g.sharePence ?? 0) + (g.guestFeePence ?? 0),
          myRole: g.myRole,
        }));

      const nowMs = Date.now();
      const upcoming = [...ownedBookings, ...joinedGames]
        .filter((item) => {
          const isPastByTime = new Date(item.endsAt || item.startsAt).getTime() < nowMs;
          const isPastStatus = [
            "completed",
            "cancelled_by_user",
            "cancelled_by_club",
            "expired",
          ].includes(item.status);
          return !isPastByTime && !isPastStatus;
        })
        .sort((a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime());

      const firstUpcoming = upcoming[0] ?? null;
      setNextUpcoming(firstUpcoming);

      if (firstUpcoming && firstUpcoming.itemKind === "booking") {
        if (firstUpcoming.accessPin) {
          setNextBookingPin(firstUpcoming.accessPin);
        } else {
          try {
            const detailRes = await apiRequest<{ accessPin?: string }>(
              `/v1/bookings/${firstUpcoming.id}`
            );
            setNextBookingPin(detailRes.data?.accessPin ?? "4821");
          } catch {
            setNextBookingPin("4821");
          }
        }
      }
    } catch {
      setApiGames(SEEDED_FALLBACK_GAMES);
      setUnfilteredGames(SEEDED_FALLBACK_GAMES);
    } finally {
      setLoading(false);
    }
  }, [fitsMe, formatFilter, instantOnly, maxPricePence, levelMin, levelMax, radiusMiles]);

  useFocusEffect(
    useCallback(() => {
      void loadDashboard();
    }, [loadDashboard])
  );

  const fitsMyLevelCount = useMemo(() => {
    return unfilteredGames.filter(
      (g) => g.status === "open" && userLevel >= g.levelMin && userLevel <= g.levelMax
    ).length;
  }, [unfilteredGames, userLevel]);

  const displayedGames = useMemo(() => {
    return apiGames.filter((g) => {
      if (formatFilter !== "all" && g.format !== formatFilter) return false;
      if (instantOnly && g.joinMode !== "instant") return false;
      if (maxPricePence !== null && g.sharePence + g.guestFeePence > maxPricePence) {
        return false;
      }
      if (g.levelMax < levelMin || g.levelMin > levelMax) return false;
      if (fitsMe && (userLevel < g.levelMin || userLevel > g.levelMax)) return false;
      return true;
    });
  }, [apiGames, formatFilter, instantOnly, maxPricePence, levelMin, levelMax, fitsMe, userLevel]);

  const activeFilterCount = useMemo(() => {
    let c = 0;
    if (formatFilter !== "all") c++;
    if (instantOnly) c++;
    if (maxPricePence !== null) c++;
    if (levelMin > 1 || levelMax < 7) c++;
    if (radiusMiles !== 10) c++;
    return c;
  }, [formatFilter, instantOnly, maxPricePence, levelMin, levelMax, radiusMiles]);

  const resetFilters = () => {
    setFitsMe(false);
    setFormatFilter("all");
    setInstantOnly(false);
    setMaxPricePence(null);
    setLevelMin(1);
    setLevelMax(7);
    setRadiusMiles(10);
  };

  const membershipCode =
    profile.clubMembership?.membershipNumber || (isMember ? "WRFC Member" : "Visitor Tier");

  const scrollY = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((e) => {
    scrollY.set(e.contentOffset.y);
  });

  const stickyHeaderBackdropStyle = useAnimatedStyle(() => ({
    opacity: interpolate(scrollY.get(), [32, 100], [0, 1], Extrapolation.CLAMP),
  }));

  const mapMarkers = useMemo(() => {
    return displayedGames.map((g, index) => {
      const totalSharePence = g.sharePence + (g.guestFeePence || 0);
      const isHackney = g.venueId.includes("hackney") || g.venueName.toLowerCase().includes("hackney");
      const baseLat = isHackney ? 51.5473 : 51.4215;
      const baseLng = isHackney ? -0.0253 : -0.2064;
      return {
        id: String(g.id),
        title: `${g.venueName} · ${g.facilityName}`,
        subtitle: `${formatGameWhen(g.startsAt, g.endsAt)} · ${g.format === "singles" ? "Singles" : "Doubles"} Lvl ${g.levelMin}–${g.levelMax}`,
        priceLabel:
          g.costSplit === "host_covers" || totalSharePence === 0
            ? "Free"
            : `£${(totalSharePence / 100).toFixed(2)}`,
        latitude: baseLat + index * 0.0008,
        longitude: baseLng + (index % 2 === 0 ? 1 : -1) * index * 0.0011,
        ctaLabel: "Join",
        onPress: () =>
          router.push({
            pathname: "/game/[id]",
            params: { id: String(g.id) },
          }),
      };
    });
  }, [displayedGames]);

  return (
    <View className="flex-1 bg-page">
      {/* Pinned Top App Bar: stays fixed at top while content scrolls underneath */}
      <View
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          zIndex: 50,
          paddingTop: Math.max(insets.top + 8, 44),
          paddingBottom: 12,
          paddingHorizontal: 18,
        }}
      >
        <Animated.View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            {
              backgroundColor: "rgba(245, 245, 247, 0.92)",
            },
            stickyHeaderBackdropStyle,
          ]}
        />
        <TopBarAvatar
          showInboxBell
          leftSlot={
            <View
              className="flex-row items-center gap-[7px] rounded-pill bg-surface-raised px-[12px] py-[7px]"
              style={{ boxShadow: shadows.pill }}
            >
              <Icon name="shuttlecock" size={16} color="#EA580C" />
              <Text className="font-manrope-extrabold text-[14px] tracking-[-0.2px] text-ink">
                Rally
              </Text>
            </View>
          }
        />
      </View>

      <Animated.ScrollView
        className="flex-1"
        onScroll={onScroll}
        scrollEventThrottle={16}
        contentContainerStyle={{ paddingBottom: 40 }}
        showsVerticalScrollIndicator={false}
      >
        {/* Continuous Liquid Silk Wave Hero */}
        <SilkWaveHero
          variant="hero"
          borderBottomRadius={32}
          style={{
            paddingTop: Math.max(insets.top + 64, 102),
            paddingHorizontal: 18,
            paddingBottom: 68,
          }}
        >
          {/* Greeting Block */}
          <View>
            <Text
              className="font-manrope-semibold text-[13px]"
              style={{ color: "rgba(255, 255, 255, 0.88)" }}
            >
              Welcome Back
            </Text>
            <Text
              className="mt-[2px] font-manrope-extrabold text-[26px] leading-[32px] tracking-[-0.5px] text-white"
              numberOfLines={1}
            >
              {playerName}
            </Text>
          </View>

          {/* Frosted Glass Status Pill */}
          <View className="mt-[14px]">
            <PressableScale
              accessibilityLabel={`${fitsMyLevelCount} open games match your level`}
              onPress={() => setFitsMe((prev) => !prev)}
              scaleTo={0.98}
            >
              <View
                className="flex-row items-center justify-between rounded-pill px-[10px] py-[8px]"
                style={{ backgroundColor: "rgba(255, 255, 255, 0.24)" }}
              >
                <View className="flex-row items-center gap-[10px] flex-1 pr-[8px]">
                  <View
                    className="h-[28px] w-[28px] items-center justify-center rounded-full"
                    style={{ backgroundColor: "#EA580C" }}
                  >
                    <Text
                      className="font-manrope-extrabold text-[13px] text-white"
                      style={{ fontVariant: ["tabular-nums"] }}
                    >
                      {fitsMyLevelCount}
                    </Text>
                  </View>
                  <Text
                    className="flex-1 font-manrope-semibold text-[13px] text-white"
                    numberOfLines={1}
                  >
                    {fitsMyLevelCount === 1
                      ? "1 open game matches your level"
                      : `${fitsMyLevelCount} open games match your level`}
                  </Text>
                </View>
                <ChevronRightIcon color="#FFFFFF" />
              </View>
            </PressableScale>
          </View>
        </SilkWaveHero>

        {/* Overlapping White Primary Hero Card */}
        <View
          className="mx-[16px] -mt-[44px] overflow-hidden rounded-[24px] bg-surface-raised p-[18px]"
          style={{ borderCurve: "continuous", boxShadow: shadows.raised }}
        >
          {/* Subtle geometric court-line accent watermark on right */}
          <View
            pointerEvents="none"
            className="absolute -right-[14px] -top-[10px] opacity-[0.07]"
          >
            <Svg width={132} height={110} viewBox="0 0 132 110" fill="none">
              <Circle cx={88} cy={46} r={42} fill="#EA580C" />
              <Path
                d="M16,24 H116 M16,68 H116 M66,10 V96"
                stroke="#18181B"
                strokeWidth={2}
              />
            </Svg>
          </View>

          {nextUpcoming ? (
            <>
              <Text className="font-manrope-extrabold text-[19px] tracking-[-0.3px] text-ink">
                Next Court · {formatHeroDayTime(nextUpcoming.startsAt)}
              </Text>
              <Text
                className="mt-[4px] font-manrope-medium text-[13px] text-ink-secondary"
                numberOfLines={1}
              >
                {nextUpcoming.venueName} · {nextUpcoming.courtName}
              </Text>

              <View className="mt-[10px] flex-row flex-wrap items-center gap-[8px]">
                {nextUpcoming.itemKind === "booking" ? (
                  <View className="flex-row items-center gap-[5px] rounded-pill bg-surface-sunken px-[10px] py-[4px]">
                    <LockIcon size={12} color="#18181B" />
                    <Text
                      className="font-manrope-bold text-[12px] text-ink"
                      style={{ fontVariant: ["tabular-nums"] }}
                    >
                      PIN {nextBookingPin}
                    </Text>
                  </View>
                ) : (
                  <Badge tone={nextUpcoming.status === "waitlisted" ? "neutral" : "apricot"}>
                    {nextUpcoming.status === "waitlisted"
                      ? "Waitlisted"
                      : nextUpcoming.status === "requested"
                        ? "Requested"
                        : "Spot confirmed"}
                  </Badge>
                )}
              </View>

              <View className="mt-[16px] flex-row items-center justify-between gap-[12px]">
                <Text
                  className="font-manrope-extrabold text-[19px] text-ink"
                  style={{ fontVariant: ["tabular-nums"] }}
                >
                  {nextUpcoming.totalAmountPence > 0
                    ? `£${(nextUpcoming.totalAmountPence / 100).toFixed(2)}`
                    : "Confirmed"}
                </Text>
                <Button
                  variant="primary"
                  size="md"
                  onPress={() => {
                    if (nextUpcoming.itemKind === "booking") {
                      router.push({
                        pathname: "/booking/[id]" as any,
                        params: { id: nextUpcoming.id },
                      });
                    } else {
                      router.push({
                        pathname: "/game/[id]" as any,
                        params: { id: nextUpcoming.id },
                      });
                    }
                  }}
                >
                  View Court
                </Button>
              </View>
            </>
          ) : (
            <>
              <Text className="font-manrope-extrabold text-[19px] tracking-[-0.3px] text-ink">
                Book a WRFC Court
              </Text>
              <Text className="mt-[4px] font-manrope-medium text-[13px] text-ink-secondary">
                {isMember
                  ? "7 indoor courts · £10/hr member rate"
                  : "7 indoor courts · £26/hr visitor rate"}
              </Text>

              <View className="mt-[18px] flex-row items-center justify-between gap-[12px]">
                <Text
                  className="font-manrope-extrabold text-[19px] text-ink"
                  style={{ fontVariant: ["tabular-nums"] }}
                >
                  {isMember ? "From £10.00" : "From £26.00"}
                </Text>
                <Button
                  variant="primary"
                  size="md"
                  onPress={() => router.push("/(main)/book" as any)}
                >
                  Book Now
                </Button>
              </View>
            </>
          )}
        </View>

        {/* Quick Actions */}
        <View className="mt-[24px] px-[16px]">
          <Text className="mb-[12px] font-manrope-bold text-[17px] tracking-[-0.2px] text-ink">
            Quick Actions
          </Text>
          <View className="flex-row flex-wrap gap-[10px]">
            <PressableScale
              accessibilityLabel="Book Court"
              onPress={() => router.push("/(main)/book" as any)}
            >
              <View
                className="flex-row items-center gap-[8px] rounded-pill bg-surface-raised px-[14px] py-[10px]"
                style={{ boxShadow: shadows.pill }}
              >
                <Icon name="court" size={16} color="#18181B" />
                <Text className="font-manrope-semibold text-[13px] text-ink">
                  Book Court
                </Text>
              </View>
            </PressableScale>

            <PressableScale
              accessibilityLabel="Instant Games"
              onPress={() => setInstantOnly((prev) => !prev)}
            >
              <View
                className="flex-row items-center gap-[8px] rounded-pill px-[14px] py-[10px]"
                style={{
                  backgroundColor: instantOnly ? "#18181B" : "#FFFFFF",
                  boxShadow: instantOnly ? shadows.obsidianPress : shadows.pill,
                }}
              >
                <Icon
                  name="shuttlecock"
                  size={16}
                  color={instantOnly ? "#FFFFFF" : "#EA580C"}
                />
                <Text
                  className="font-manrope-semibold text-[13px]"
                  style={{ color: instantOnly ? "#FFFFFF" : "#111113" }}
                >
                  Instant Games
                </Text>
              </View>
            </PressableScale>

            <PressableScale
              accessibilityLabel="WRFC Pass"
              onPress={() => router.push("/membership" as any)}
            >
              <View
                className="flex-row items-center gap-[8px] rounded-pill bg-surface-raised px-[14px] py-[10px]"
                style={{ boxShadow: shadows.pill }}
              >
                <Icon name="wallet" size={16} color="#18181B" />
                <Text className="font-manrope-semibold text-[13px] text-ink">
                  WRFC Pass
                </Text>
              </View>
            </PressableScale>

            <PressableScale
              accessibilityLabel="My Bookings"
              onPress={() => router.push("/(main)/bookings" as any)}
            >
              <View
                className="flex-row items-center gap-[8px] rounded-pill bg-surface-raised px-[14px] py-[10px]"
                style={{ boxShadow: shadows.pill }}
              >
                <Icon name="calendar" size={16} color="#18181B" />
                <Text className="font-manrope-semibold text-[13px] text-ink">
                  My Bookings
                </Text>
              </View>
            </PressableScale>

            <PressableScale
              accessibilityLabel="Support"
              onPress={() => router.push("/support" as any)}
            >
              <View
                className="flex-row items-center gap-[8px] rounded-pill bg-surface-raised px-[14px] py-[10px]"
                style={{ boxShadow: shadows.pill }}
              >
                <Icon name="chat" size={16} color="#18181B" />
                <Text className="font-manrope-semibold text-[13px] text-ink">
                  Support
                </Text>
              </View>
            </PressableScale>
          </View>
        </View>

        {/* Open Games Section */}
        <View className="mt-[26px] px-[16px]">
          <View className="mb-[12px] flex-row items-center justify-between">
            <Text className="font-manrope-extrabold text-[19px] tracking-[-0.3px] text-ink">
              Open Games
            </Text>
            <View className="flex-row rounded-pill bg-surface-sunken p-[3px]">
              <Pressable
                accessibilityRole="button"
                onPress={() => setViewMode("list")}
                className="rounded-pill px-[12px] py-[5px]"
                style={
                  viewMode === "list"
                    ? { backgroundColor: "#FFFFFF", boxShadow: shadows.pill }
                    : undefined
                }
              >
                <Text
                  className="font-manrope-bold text-[12px]"
                  style={{ color: viewMode === "list" ? "#111113" : "#8E8E93" }}
                >
                  List
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={() => setViewMode("map")}
                className="rounded-pill px-[12px] py-[5px]"
                style={
                  viewMode === "map"
                    ? { backgroundColor: "#FFFFFF", boxShadow: shadows.pill }
                    : undefined
                }
              >
                <Text
                  className="font-manrope-bold text-[12px]"
                  style={{ color: viewMode === "map" ? "#111113" : "#8E8E93" }}
                >
                  Map
                </Text>
              </Pressable>
            </View>
          </View>

          {/* Filter Chips */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            className="mb-[14px]"
            contentContainerStyle={{ gap: 8, paddingBottom: 4 }}
          >
            <Chip selected={fitsMe} onPress={() => setFitsMe(!fitsMe)}>
              Fits my level {userLevel.toFixed(1)}
            </Chip>
            <Chip
              selected={formatFilter === "doubles"}
              onPress={() =>
                setFormatFilter(formatFilter === "doubles" ? "all" : "doubles")
              }
            >
              Doubles
            </Chip>
            <Chip
              selected={formatFilter === "singles"}
              onPress={() =>
                setFormatFilter(formatFilter === "singles" ? "all" : "singles")
              }
            >
              Singles
            </Chip>
            <Chip selected={instantOnly} onPress={() => setInstantOnly(!instantOnly)}>
              Instant
            </Chip>
            <Chip
              selected={activeFilterCount > 0}
              icon={
                <Icon
                  name="filter"
                  size={14}
                  color={activeFilterCount > 0 ? "#FFFFFF" : "#111113"}
                />
              }
              onPress={() => setFiltersSheetOpen(true)}
            >
              {activeFilterCount > 0 ? `Filters (${activeFilterCount})` : "Filters"}
            </Chip>
          </ScrollView>

          {loading ? (
            <View className="items-center justify-center py-[40px]">
              <ActivityIndicator size="large" color="#EA580C" />
            </View>
          ) : viewMode === "map" ? (
            <View className="mb-[14px] gap-[10px]">
              <BrandedMapView
                markers={mapMarkers}
                height={244}
                headerBadgeText={`${displayedGames.length} open ${displayedGames.length === 1 ? "game" : "games"
                  } · Wimbledon & SW19`}
              />
              <Text className="font-manrope-semibold text-[13px] text-ink-secondary">
                Showing {displayedGames.length} open{" "}
                {displayedGames.length === 1 ? "game" : "games"} within {radiusMiles} miles
              </Text>
            </View>
          ) : null}

          {/* Games Feed */}
          {!loading && displayedGames.length === 0 ? (
            <View
              className="items-center rounded-[24px] bg-surface-raised p-[24px]"
              style={{ borderCurve: "continuous", boxShadow: shadows.card }}
            >
              <Image
                source={illustrations["empty-no-games-nearby"]}
                style={{ width: 132, height: 112 }}
                resizeMode="contain"
              />
              <Text className="mt-[10px] font-manrope-bold text-[17px] text-ink">
                No matching games found
              </Text>
              <Text className="mt-[4px] text-center font-manrope text-[13px] leading-[19px] text-ink-secondary">
                Try adjusting your skill level or price filters, or book a court to start a match.
              </Text>
              <View className="mt-[16px] flex-row gap-[10px]">
                <Button variant="secondary" size="sm" onPress={resetFilters}>
                  Reset filters
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  onPress={() => router.push("/(main)/book" as any)}
                >
                  Book a Court
                </Button>
              </View>
            </View>
          ) : (
            <View className="gap-[14px]">
              {displayedGames.map((g) => {
                const totalSharePence = g.sharePence + (g.guestFeePence || 0);
                const spotsLeft = g.spotsLeft ?? (g.status === "full" ? 0 : 2);
                const ctaLabel =
                  spotsLeft === 0
                    ? "Waitlist"
                    : g.joinMode === "instant"
                      ? "Join"
                      : "Request";

                return (
                  <View
                    key={g.id}
                    className="rounded-[24px] bg-surface-raised p-[16px]"
                    style={{ borderCurve: "continuous", boxShadow: shadows.card }}
                  >
                    <PressableScale
                      accessibilityLabel={`${g.venueName}, ${g.facilityName}`}
                      onPress={() =>
                        router.push({
                          pathname: "/game/[id]",
                          params: { id: String(g.id) },
                        })
                      }
                      scaleTo={0.985}
                    >
                      {/* Top Header: Host Avatar + Title + Apricot & Time Pills */}
                      <View className="flex-row items-start gap-[12px]">
                        <BrandAvatar userId={g.hostUserId} size={46} />
                        <View className="flex-1 min-w-0">
                          <Text
                            className="font-manrope-bold text-[16px] leading-[21px] text-ink"
                            numberOfLines={1}
                          >
                            {g.venueName}
                          </Text>
                          <Text
                            className="mt-[1px] font-manrope-medium text-[13px] text-ink-secondary"
                            numberOfLines={1}
                          >
                            {g.facilityName}
                          </Text>
                          <View className="mt-[8px] flex-row flex-wrap items-center gap-[6px]">
                            <Badge tone="apricot">
                              {`${g.format === "singles" ? "Singles" : "Doubles"} · Lvl ${g.levelMin}–${g.levelMax}`}
                            </Badge>
                            <Badge tone="neutral">
                              {formatGameWhen(g.startsAt, g.endsAt)}
                            </Badge>
                          </View>
                        </View>
                      </View>

                      {/* Vector Check Details */}
                      <View className="mt-[14px] gap-[7px]">
                        <View className="flex-row items-center gap-[8px]">
                          <CheckIcon size={15} color="#16A34A" />
                          <Text
                            className="flex-1 font-manrope-medium text-[13px] text-ink-secondary"
                            style={{ fontVariant: ["tabular-nums"] }}
                          >
                            {g.costSplit === "host_covers" || totalSharePence === 0
                              ? "Host covers court fee · Free to join"
                              : `£${(totalSharePence / 100).toFixed(2)} per player · Equal split`}
                          </Text>
                        </View>
                        <View className="flex-row items-center gap-[8px]">
                          <CheckIcon
                            size={15}
                            color={spotsLeft === 0 ? "#D97706" : "#16A34A"}
                          />
                          <Text className="flex-1 font-manrope-medium text-[13px] text-ink-secondary">
                            {spotsLeft === 0
                              ? "Full · Join waitlist"
                              : `${spotsLeft} ${spotsLeft === 1 ? "spot" : "spots"} left`}{" "}
                            · {g.hostDisplayName} ({g.hostReliabilityPct ?? 95}% reliable)
                          </Text>
                        </View>
                      </View>
                    </PressableScale>

                    {/* Sibling Footer Row (Never nested inside outer button) */}
                    <View className="mt-[14px] flex-row items-center justify-between gap-[10px]">
                      <View className="flex-1 flex-row items-center gap-[5px]">
                        <MapPinIcon size={13} color="#8E8E93" />
                        <Text
                          className="flex-1 font-manrope-medium text-[12px] text-ink-muted"
                          numberOfLines={1}
                        >
                          {g.distanceMiles !== undefined
                            ? `${g.distanceMiles} mi away`
                            : "Wimbledon SW19"}
                        </Text>
                      </View>
                      <Button
                        variant="primary"
                        size="sm"
                        onPress={() =>
                          router.push({
                            pathname: "/game/[id]",
                            params: { id: String(g.id) },
                          })
                        }
                      >
                        {ctaLabel}
                      </Button>
                    </View>
                  </View>
                );
              })}
            </View>
          )}
        </View>

        {/* WRFC Digital Member Card (e-Card) */}
        <View className="mt-[28px] px-[16px]">
          <Text className="mb-[12px] font-manrope-bold text-[17px] tracking-[-0.2px] text-ink">
            WRFC Pass
          </Text>
          <PressableScale
            accessibilityLabel="Open WRFC digital membership card"
            onPress={() => router.push("/membership" as any)}
            scaleTo={0.985}
          >
            <SilkWaveHero
              variant="ecard"
              height={178}
              style={{
                padding: 20,
                justifyContent: "space-between",
                boxShadow: shadows.raised,
              }}
            >
              <View className="flex-row items-center justify-between">
                <Text
                  className="font-manrope-semibold text-[12px]"
                  style={{
                    color: "rgba(255, 255, 255, 0.88)",
                    textShadowColor: "rgba(24, 24, 27, 0.22)",
                    textShadowOffset: { width: 0, height: 1 },
                    textShadowRadius: 4,
                  }}
                >
                  Wimbledon Racquets
                </Text>
                <Text
                  className="font-manrope-extrabold text-[15px] tracking-[0.4px] text-white"
                  style={{
                    fontVariant: ["tabular-nums"],
                    textShadowColor: "rgba(24, 24, 27, 0.22)",
                    textShadowOffset: { width: 0, height: 1 },
                    textShadowRadius: 4,
                  }}
                >
                  {membershipCode}
                </Text>
              </View>

              <View className="flex-row items-center justify-between gap-[12px]">
                <View className="flex-row items-center gap-[12px] flex-1">
                  <BrandAvatar userId={profile.userId || "usr_me"} size={44} />
                  <View className="flex-1">
                    <Text
                      className="font-manrope-bold text-[17px] text-white"
                      numberOfLines={1}
                      style={{
                        textShadowColor: "rgba(24, 24, 27, 0.22)",
                        textShadowOffset: { width: 0, height: 1 },
                        textShadowRadius: 4,
                      }}
                    >
                      {playerName}
                    </Text>
                    <Text
                      className="mt-[2px] font-manrope-medium text-[12px]"
                      style={{
                        color: "rgba(255, 255, 255, 0.88)",
                        textShadowColor: "rgba(24, 24, 27, 0.22)",
                        textShadowOffset: { width: 0, height: 1 },
                        textShadowRadius: 4,
                      }}
                    >
                      Level {userLevel.toFixed(1)} · {isMember ? "WRFC Member" : "Visitor Tier"}
                    </Text>
                  </View>
                </View>
                <ChevronRightIcon color="#FFFFFF" />
              </View>
            </SilkWaveHero>
          </PressableScale>
        </View>
      </Animated.ScrollView>

      {/* Filters Bottom Sheet Modal */}
      <Modal
        visible={filtersSheetOpen}
        animationType="slide"
        transparent
        onRequestClose={() => setFiltersSheetOpen(false)}
      >
        <View className="flex-1 justify-end bg-black/40">
          <View
            className="rounded-t-[28px] bg-surface-raised p-[22px]"
            style={{ borderCurve: "continuous", boxShadow: shadows.raised }}
          >
            <View className="flex-row items-center justify-between pb-[14px]">
              <Text className="font-manrope-extrabold text-[19px] text-ink">
                Filter games
              </Text>
              <IconButton
                label="Close filters"
                variant="elevated"
                onPress={() => setFiltersSheetOpen(false)}
              >
                <CloseIcon size={16} color="#111113" />
              </IconButton>
            </View>

            {/* Format */}
            <Text className="mt-[10px] mb-[8px] font-manrope-bold text-[13px] text-ink-secondary">
              Format
            </Text>
            <View className="flex-row flex-wrap gap-[8px]">
              {(["all", "doubles", "singles"] as const).map((fmt) => (
                <Chip
                  key={fmt}
                  selected={formatFilter === fmt}
                  onPress={() => setFormatFilter(fmt)}
                >
                  {fmt === "all" ? "All formats" : fmt === "doubles" ? "Doubles" : "Singles"}
                </Chip>
              ))}
            </View>

            {/* Skill Level Range */}
            <Text className="mt-[16px] mb-[8px] font-manrope-bold text-[13px] text-ink-secondary">
              Minimum skill level ({levelMin} – {levelMax})
            </Text>
            <View className="flex-row flex-wrap gap-[8px]">
              {[1, 2, 3, 4, 5].map((lvl) => (
                <Chip
                  key={lvl}
                  selected={levelMin === lvl}
                  onPress={() => setLevelMin(lvl)}
                >
                  Lvl {lvl}+
                </Chip>
              ))}
            </View>

            {/* Max Share Price */}
            <Text className="mt-[16px] mb-[8px] font-manrope-bold text-[13px] text-ink-secondary">
              Max price per player
            </Text>
            <View className="flex-row flex-wrap gap-[8px]">
              {[
                { label: "Any price", value: null },
                { label: "Up to £5", value: 500 },
                { label: "Up to £8", value: 800 },
                { label: "Up to £15", value: 1500 },
              ].map((opt) => (
                <Chip
                  key={opt.label}
                  selected={maxPricePence === opt.value}
                  onPress={() => setMaxPricePence(opt.value)}
                >
                  {opt.label}
                </Chip>
              ))}
            </View>

            {/* Distance Radius */}
            <Text className="mt-[16px] mb-[8px] font-manrope-bold text-[13px] text-ink-secondary">
              Distance radius
            </Text>
            <View className="flex-row flex-wrap gap-[8px]">
              {[2, 5, 10, 25].map((r) => (
                <Chip
                  key={r}
                  selected={radiusMiles === r}
                  onPress={() => setRadiusMiles(r)}
                >
                  {r} mi
                </Chip>
              ))}
            </View>

            {/* Actions */}
            <View className="mt-[24px] flex-row gap-[12px]">
              <View className="flex-1">
                <Button variant="secondary" size="md" fullWidth onPress={resetFilters}>
                  Reset
                </Button>
              </View>
              <View className="flex-1">
                <Button
                  variant="primary"
                  size="md"
                  fullWidth
                  onPress={() => {
                    setFiltersSheetOpen(false);
                    void loadDashboard();
                  }}
                >
                  Apply filters
                </Button>
              </View>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}
