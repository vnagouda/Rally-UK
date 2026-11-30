import { useCallback, useMemo, useRef, useState } from "react";
import { router, useFocusEffect } from "expo-router";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";

import { Badge } from "../../components/ds/Badge";
import { BrandedMapView } from "../../components/ds/BrandedMapView";
import { CourtBanner } from "../../components/ds/CourtBanner";
import { getHoveringTopBarScrollPadding, HoveringTopBar } from "../../components/ds/HoveringTopBar";
import { IconButton } from "../../components/ds/IconButton";
import { PressableScale } from "../../components/ds/PressableScale";
import { TopBarAvatar } from "../../components/ds/TopBarAvatar";
import { shadows } from "../../components/ds/shadows";
import {
  ClockIcon,
  CloseIcon,
  MapPinIcon,
  SearchIcon,
} from "../../components/ds/icons";
import { Icon } from "../../src/components/Icon";
import { apiRequest } from "../../lib/apiClient";
import { profileStore, useProfile } from "../../lib/profileStore";

interface VenueCardData {
  id: string;
  clubId: string;
  name: string;
  addressLine1: string;
  postcode: string;
  latitude?: number;
  longitude?: number;
  distanceMiles: number;
  fromPricePence: number;
  amenities: string[];
  photos: string[];
  nextSlots: string[];
}

const FALLBACK_VENUES: VenueCardData[] = [
  {
    id: "ven_wrfc",
    clubId: "club_wrfc",
    name: "Wimbledon Racquets & Fitness Club (WRFC)",
    addressLine1: "Cranbrook Road",
    postcode: "SW19 4HD",
    latitude: 51.4215,
    longitude: -0.2064,
    distanceMiles: 0.8,
    fromPricePence: 1000,
    amenities: ["parking", "showers", "lockers", "cafe", "bar", "pro_shop", "wifi"],
    photos: ["https://images.unsplash.com/photo-1626224583764-f87db24ac4ea"],
    nextSlots: ["18:00", "19:00", "20:00"],
  },
  {
    id: "ven_hackney",
    clubId: "club_hackney",
    name: "Hackney Marshes — Badminton Centre",
    addressLine1: "Homerton Rd",
    postcode: "E9 5PY",
    latitude: 51.5473,
    longitude: -0.0253,
    distanceMiles: 3.4,
    fromPricePence: 2600,
    amenities: ["parking", "showers", "floodlit"],
    photos: ["https://images.unsplash.com/photo-1546519638-68e109498ffc"],
    nextSlots: ["17:30", "18:30", "19:30"],
  },
];

const RADIUS_OPTIONS = [2, 5, 10, 15];

const TIME_WINDOWS = [
  { id: "all", label: "Any time" },
  { id: "morning", label: "Morning (06:00–12:00)" },
  { id: "afternoon", label: "Afternoon (12:00–17:00)" },
  { id: "evening", label: "Evening (17:00–23:00)" },
];

function getNext7Days(): { label: string; dateStr: string; dayName: string }[] {
  const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const result: { label: string; dateStr: string; dayName: string }[] = [];
  const today = new Date();

  for (let i = 0; i < 7; i++) {
    const d = new Date(today);
    d.setDate(today.getDate() + i);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    const dateStr = `${yyyy}-${mm}-${dd}`;
    const dayName = i === 0 ? "Today" : i === 1 ? "Tomorrow" : days[d.getDay()]!;
    result.push({
      label: `${dayName} ${d.getDate()}`,
      dateStr,
      dayName,
    });
  }
  return result;
}

function ArrowUpRightIcon({ color = "#FFFFFF", size = 16 }: { color?: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M7 17L17 7M9 7h8v8"
        stroke={color}
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export default function BookScreen() {
  const insets = useSafeAreaInsets();
  const profile = useProfile();
  const isMember = profile.clubMembership?.status === "active";

  const [viewMode, setViewMode] = useState<"list" | "map">("list");
  const [postcode, setPostcode] = useState("SW19 4HD");
  const postcodeRef = useRef(postcode);
  postcodeRef.current = postcode;
  const [selectedRadius, setSelectedRadius] = useState(5);
  const [selectedTimeWindow, setSelectedTimeWindow] = useState("all");
  const dates = useMemo(() => getNext7Days(), []);
  const [selectedDateStr, setSelectedDateStr] = useState(dates[0]?.dateStr ?? "");

  const [loading, setLoading] = useState(false);
  const [geocoding, setGeocoding] = useState(false);
  const [geoNotice, setGeoNotice] = useState<string | null>(null);
  const [venues, setVenues] = useState<VenueCardData[]>(FALLBACK_VENUES);

  const fetchVenues = useCallback(async (pc: string, rad: number, dt: string) => {
    setLoading(true);
    setGeoNotice(null);
    try {
      const cleanPc = pc.trim();
      let queryUrl = `/v1/venues?radius=${rad}&sport=sport_badminton&date=${dt}`;
      if (cleanPc) {
        queryUrl += `&postcode=${encodeURIComponent(cleanPc)}`;
      }

      const res = await apiRequest(queryUrl);
      if (res.status === 200 && res.data?.venues && res.data.venues.length > 0) {
        setVenues(res.data.venues);
      } else {
        const filtered = FALLBACK_VENUES.filter((v) => v.distanceMiles <= rad);
        setVenues(filtered.length > 0 ? filtered : FALLBACK_VENUES);
      }
    } catch {
      setVenues(FALLBACK_VENUES);
    } finally {
      setLoading(false);
    }
  }, []);

  const syncMembershipStatus = useCallback(async () => {
    try {
      const memRes = await apiRequest<{ memberships?: any[] }>("/v1/me/memberships");
      if (memRes.status === 200 && Array.isArray(memRes.data?.memberships)) {
        const activeMem =
          memRes.data.memberships.find((m: any) => m.status === "active") ||
          memRes.data.memberships[0];
        if (activeMem) {
          profileStore.updateProfile({
            clubMembership: {
              clubId: activeMem.clubId || "club_wrfc",
              clubName: activeMem.clubName || "WRFC",
              membershipNumber: activeMem.membershipNumber,
              status: activeMem.status || "active",
            },
          });
        }
      }
    } catch {
      // Non-fatal
    }
  }, []);

  const handlePostcodeLookup = async () => {
    const cleanPc = postcode.trim();
    if (!cleanPc) return;
    setGeocoding(true);
    setGeoNotice(null);
    try {
      const res = await apiRequest(`/v1/geo/postcode/${encodeURIComponent(cleanPc)}`);
      if (res.status === 200 && res.data?.postcode) {
        setGeoNotice(`Found: ${res.data.postcode} (${res.data.adminDistrict ?? "Greater London"})`);
        void fetchVenues(res.data.postcode, selectedRadius, selectedDateStr);
      } else {
        setGeoNotice(`Showing clubs near ${cleanPc}`);
        void fetchVenues(cleanPc, selectedRadius, selectedDateStr);
      }
    } catch {
      setGeoNotice(`Searching around ${cleanPc}`);
      void fetchVenues(cleanPc, selectedRadius, selectedDateStr);
    } finally {
      setGeocoding(false);
    }
  };

  useFocusEffect(
    useCallback(() => {
      void fetchVenues(postcodeRef.current, selectedRadius, selectedDateStr);
      void syncMembershipStatus();
    }, [fetchVenues, syncMembershipStatus, selectedRadius, selectedDateStr])
  );

  const venueMapMarkers = useMemo(() => {
    return venues.map((v) => {
      const isWrfc = v.id === "ven_wrfc" || v.clubId === "club_wrfc";
      const rateGbp = isWrfc
        ? isMember
          ? (v.fromPricePence / 100).toFixed(0)
          : "26"
        : (v.fromPricePence / 100).toFixed(0);
      return {
        id: v.id,
        title: v.name,
        subtitle: `${v.addressLine1}, ${v.postcode} · Next: ${v.nextSlots.slice(0, 3).join(", ")}`,
        priceLabel: `£${rateGbp}/hr`,
        latitude: v.latitude ?? (isWrfc ? 51.4215 : 51.5473),
        longitude: v.longitude ?? (isWrfc ? -0.2064 : -0.0253),
        ctaLabel: "Slots",
        onPress: () =>
          router.push({
            pathname: "/venue/[id]/slots" as any,
            params: {
              id: v.id,
              date: selectedDateStr,
              audience: isMember ? "member" : "visitor",
            },
          }),
      };
    });
  }, [venues, isMember, selectedDateStr]);

  return (
    <View className="flex-1 bg-page">
      {/* Hovering Top App Bar: stays pinned at top while content scrolls underneath */}
      <HoveringTopBar horizontalPadding={16}>
        <TopBarAvatar
          showInboxBell
          leftSlot={
            <View className="flex-row items-center gap-[8px]">
              <IconButton
                label="My bookings"
                variant="elevated"
                onPress={() => router.push("/(main)/bookings" as any)}
              >
                <Icon name="calendar" size={18} color="#18181B" />
              </IconButton>

              <View className="flex-row rounded-pill bg-surface-sunken p-[3px]">
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setViewMode("map")}
                  className="rounded-pill px-[12px] py-[6px]"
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
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setViewMode("list")}
                  className="rounded-pill px-[12px] py-[6px]"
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
              </View>
            </View>
          }
        />
      </HoveringTopBar>

      <ScrollView
        className="flex-1"
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={{
          paddingTop: getHoveringTopBarScrollPadding(insets.top, 14),
          paddingHorizontal: 16,
          paddingBottom: 48,
        }}
        showsVerticalScrollIndicator={false}
      >

      <Text className="mb-[16px] font-manrope-extrabold text-[28px] leading-[34px] tracking-[-0.56px] text-ink">
        Find &amp; Book Courts
      </Text>

      {/* Postcode Search Bar */}
      <View
        className="mb-[12px] flex-row items-center rounded-[18px] bg-surface-raised px-[14px] py-[10px]"
        style={{ borderCurve: "continuous", boxShadow: shadows.pill }}
      >
        <SearchIcon color="#52525B" size={18} />
        <TextInput
          value={postcode}
          onChangeText={setPostcode}
          onSubmitEditing={handlePostcodeLookup}
          placeholder="Enter UK postcode (e.g. SW19 4HD)"
          placeholderTextColor="#8E8E93"
          returnKeyType="search"
          autoCapitalize="characters"
          className="ml-[10px] flex-1 font-manrope-medium text-[15px] text-ink"
        />
        {geocoding ? (
          <ActivityIndicator size="small" color="#EA580C" />
        ) : postcode.length > 0 ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Clear postcode"
            onPress={() => setPostcode("")}
            className="p-[4px]"
          >
            <CloseIcon size={16} color="#52525B" />
          </Pressable>
        ) : null}
      </View>

      {/* Geocode Notice or Quick Postcode Pills */}
      {geoNotice ? (
        <View className="mb-[14px] flex-row items-center gap-[6px] px-[4px]">
          <MapPinIcon size={13} color="#EA580C" />
          <Text className="font-manrope-semibold text-[12px] text-ink-secondary">
            {geoNotice}
          </Text>
        </View>
      ) : (
        <View className="mb-[14px] flex-row flex-wrap items-center gap-[8px]">
          <Text className="font-manrope-medium text-[12px] text-ink-muted">Popular:</Text>
          <PressableScale
            onPress={() => {
              setPostcode("SW19 4HD");
              void fetchVenues("SW19 4HD", selectedRadius, selectedDateStr);
            }}
          >
            <View
              className="rounded-pill bg-surface-raised px-[12px] py-[5px]"
              style={{ boxShadow: shadows.pill }}
            >
              <Text className="font-manrope-semibold text-[12px] text-ink">
                Wimbledon SW19
              </Text>
            </View>
          </PressableScale>
          <PressableScale
            onPress={() => {
              setPostcode("E9 5PY");
              void fetchVenues("E9 5PY", selectedRadius, selectedDateStr);
            }}
          >
            <View
              className="rounded-pill bg-surface-raised px-[12px] py-[5px]"
              style={{ boxShadow: shadows.pill }}
            >
              <Text className="font-manrope-semibold text-[12px] text-ink">
                Hackney E9
              </Text>
            </View>
          </PressableScale>
        </View>
      )}

      {/* 7-Day Date Filter Strip */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        className="mb-[12px]"
        contentContainerStyle={{ gap: 8, paddingBottom: 4 }}
      >
        {dates.map((d) => {
          const selected = selectedDateStr === d.dateStr;
          return (
            <PressableScale
              key={d.dateStr}
              accessibilityLabel={`Select ${d.label}`}
              accessibilityState={{ selected }}
              onPress={() => setSelectedDateStr(d.dateStr)}
            >
              <View
                className="items-center justify-center rounded-[16px] px-[14px] py-[9px]"
                style={{
                  borderCurve: "continuous",
                  backgroundColor: selected ? "#18181B" : "#FFFFFF",
                  boxShadow: selected ? shadows.obsidianPress : shadows.pill,
                }}
              >
                <Text
                  className="font-manrope-semibold text-[11px]"
                  style={{ color: selected ? "rgba(255,255,255,0.75)" : "#8E8E93" }}
                >
                  {d.dayName}
                </Text>
                <Text
                  className="font-manrope-extrabold text-[15px]"
                  style={{
                    color: selected ? "#FFFFFF" : "#111113",
                    fontVariant: ["tabular-nums"],
                  }}
                >
                  {d.dateStr.split("-")[2]}
                </Text>
              </View>
            </PressableScale>
          );
        })}
      </ScrollView>

      {/* Radius & Time Filter Row */}
      <View className="mb-[18px] flex-row flex-wrap items-center justify-between gap-[8px]">
        <View className="flex-row items-center gap-[6px]">
          <Text className="font-manrope-medium text-[12px] text-ink-secondary">Radius:</Text>
          {RADIUS_OPTIONS.map((r) => {
            const active = selectedRadius === r;
            return (
              <Pressable
                key={r}
                accessibilityRole="button"
                onPress={() => setSelectedRadius(r)}
                className="rounded-pill px-[10px] py-[5px]"
                style={{
                  backgroundColor: active ? "#18181B" : "#FFFFFF",
                  boxShadow: active ? shadows.obsidianPress : shadows.pill,
                }}
              >
                <Text
                  className="font-manrope-bold text-[11px]"
                  style={{
                    color: active ? "#FFFFFF" : "#52525B",
                    fontVariant: ["tabular-nums"],
                  }}
                >
                  {r}mi
                </Text>
              </Pressable>
            );
          })}
        </View>

        <PressableScale
          onPress={() => {
            const nextIdx =
              (TIME_WINDOWS.findIndex((w) => w.id === selectedTimeWindow) + 1) %
              TIME_WINDOWS.length;
            setSelectedTimeWindow(TIME_WINDOWS[nextIdx]!.id);
          }}
        >
          <View
            className="flex-row items-center gap-[6px] rounded-pill bg-surface-raised px-[11px] py-[6px]"
            style={{ boxShadow: shadows.pill }}
          >
            <ClockIcon size={13} color="#EA580C" />
            <Text className="font-manrope-semibold text-[12px] text-ink">
              {TIME_WINDOWS.find((w) => w.id === selectedTimeWindow)?.label}
            </Text>
          </View>
        </PressableScale>
      </View>

      {/* Branded Google Map when Map mode is active */}
      {viewMode === "map" && (
        <View className="mb-[18px]">
          <BrandedMapView
            markers={venueMapMarkers}
            height={252}
            headerBadgeText={`${venues.length} ${
              venues.length === 1 ? "club" : "clubs"
            } near ${postcode || "SW19"}`}
          />
        </View>
      )}

      {/* Loading Indicator */}
      {loading && (
        <View className="my-[24px] items-center">
          <ActivityIndicator size="small" color="#EA580C" />
          <Text className="mt-[8px] font-manrope-medium text-[13px] text-ink-secondary">
            Searching available badminton venues...
          </Text>
        </View>
      )}

      {/* Venues Feed */}
      {!loading && venues.length === 0 ? (
        <View
          className="items-center justify-center rounded-[24px] bg-surface-raised p-[32px]"
          style={{ borderCurve: "continuous", boxShadow: shadows.card }}
        >
          <Text className="font-manrope-bold text-[17px] text-ink">
            No venues found
          </Text>
          <Text className="mt-[6px] text-center font-manrope text-[13px] leading-[19px] text-ink-secondary">
            No courts match within {selectedRadius} miles of {postcode}. Try extending the radius or changing the date.
          </Text>
        </View>
      ) : (
        <View className="gap-[20px]">
          {venues.map((venue) => {
            const isWrfc = venue.id === "ven_wrfc" || venue.clubId === "club_wrfc";
            const effectiveRateGbp = isWrfc
              ? isMember
                ? (venue.fromPricePence / 100).toFixed(0)
                : "26"
              : (venue.fromPricePence / 100).toFixed(0);
            const categoryLabel = isWrfc
              ? `7 Badminton Courts · From £${effectiveRateGbp}/hr`
              : `Badminton Centre · From £${effectiveRateGbp}/hr`;

            const goToSlots = (slot?: string) => {
              router.push({
                pathname: "/venue/[id]/slots" as any,
                params: {
                  id: venue.id,
                  ...(slot ? { slot } : {}),
                  date: selectedDateStr,
                  audience: isMember ? "member" : "visitor",
                },
              });
            };

            return (
              <View
                key={venue.id}
                className="overflow-hidden rounded-[24px] bg-surface-raised"
                style={{ borderCurve: "continuous", boxShadow: shadows.card }}
              >
                {/* Court Hero Banner fading into white */}
                <PressableScale
                  accessibilityLabel={`View ${venue.name}`}
                  onPress={() =>
                    router.push({
                      pathname: "/venue/[id]" as any,
                      params: { id: venue.id },
                    })
                  }
                  scaleTo={0.99}
                >
                  <CourtBanner
                    variant="court"
                    height={172}
                    fadeToColor="#FFFFFF"
                  />

                  <View className="px-[18px] pt-[4px]">
                    {/* Warm Apricot Category Pill */}
                    <Badge tone="apricot">{categoryLabel}</Badge>

                    {/* Title */}
                    <Text className="mt-[10px] font-manrope-extrabold text-[20px] leading-[25px] tracking-[-0.3px] text-ink">
                      {venue.name}
                    </Text>

                    {/* Pin & Clock Metadata */}
                    <View className="mt-[8px] gap-[5px]">
                      <View className="flex-row items-center gap-[6px]">
                        <MapPinIcon size={14} color="#52525B" />
                        <Text className="font-manrope-medium text-[13px] text-ink-secondary">
                          {venue.addressLine1}, {venue.postcode} · {venue.distanceMiles} mi
                        </Text>
                      </View>
                      <View className="flex-row items-center gap-[6px]">
                        <ClockIcon size={14} color="#52525B" />
                        <Text className="font-manrope-medium text-[13px] text-ink-secondary">
                          Open · Next slots: {venue.nextSlots.slice(0, 3).join(", ")}
                        </Text>
                      </View>
                    </View>
                  </View>
                </PressableScale>

                {/* Quick Slot Chips + Bottom Obsidian CTA & Circular Icon Actions (Sibling Views) */}
                <View className="px-[18px] pb-[18px] pt-[14px]">
                  {/* Quick Slot Pills */}
                  <View className="mb-[14px] flex-row gap-[8px]">
                    {venue.nextSlots.slice(0, 3).map((slot) => (
                      <PressableScale
                        key={slot}
                        accessibilityLabel={`Book ${slot} at ${venue.name}`}
                        onPress={() => goToSlots(slot)}
                        className="flex-1"
                      >
                        <View
                          className="items-center rounded-[14px] bg-surface-subtle py-[8px]"
                          style={{ borderCurve: "continuous" }}
                        >
                          <Text
                            className="font-manrope-bold text-[13px] text-ink"
                            style={{ fontVariant: ["tabular-nums"] }}
                          >
                            {slot}
                          </Text>
                          <Text className="font-manrope-semibold text-[10px] text-apricot">
                            Available
                          </Text>
                        </View>
                      </PressableScale>
                    ))}
                  </View>

                  {/* Bottom Obsidian Capsule CTA + Circular Icon Actions */}
                  <View className="flex-row items-center gap-[10px]">
                    <PressableScale
                      accessibilityLabel={`View slots at ${venue.name}`}
                      onPress={() => goToSlots()}
                      className="flex-1"
                    >
                      <View
                        className="flex-row items-center justify-center gap-[8px] rounded-pill px-[20px] py-[13px]"
                        style={{
                          backgroundColor: "#18181B",
                          boxShadow: shadows.obsidian,
                        }}
                      >
                        <ArrowUpRightIcon color="#FFFFFF" size={16} />
                        <Text className="font-manrope-bold text-[15px] text-white">
                          View Slots
                        </Text>
                      </View>
                    </PressableScale>

                    <IconButton
                      label={`Venue details for ${venue.name}`}
                      variant="elevated"
                      className="h-[44px] w-[44px]"
                      onPress={() =>
                        router.push({
                          pathname: "/venue/[id]" as any,
                          params: { id: venue.id },
                        })
                      }
                    >
                      <Icon name="info" size={18} color="#18181B" />
                    </IconButton>

                    <IconButton
                      label={`Full schedule for ${venue.name}`}
                      variant="elevated"
                      className="h-[44px] w-[44px]"
                      onPress={() => goToSlots()}
                    >
                      <Icon name="calendar" size={18} color="#18181B" />
                    </IconButton>
                  </View>
                </View>
              </View>
            );
          })}
        </View>
      )}
      </ScrollView>
    </View>
  );
}
