import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { LinearGradient } from "expo-linear-gradient";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "../../../components/ds/Button";
import { IconButton } from "../../../components/ds/IconButton";
import { PressableScale } from "../../../components/ds/PressableScale";
import { shadows } from "../../../components/ds/shadows";
import {
  AlertCircleIcon,
  CheckIcon,
  ChevronLeftIcon,
  ClockIcon,
  CloseIcon,
  LockIcon,
} from "../../../components/ds/icons";
import { apiRequest } from "../../../lib/apiClient";
import { profileStore, useProfile } from "../../../lib/profileStore";

interface SlotItem {
  startUtc: string;
  endUtc: string;
  localLabel: string;
  facilityId: string;
  facilityName: string;
  pricePence: number;
  available: boolean;
}

interface DateOption {
  dayName: string;
  dateStr: string;
  dayNum: number;
  dayIndex: number;
}

const DURATIONS = [40, 60, 90, 120] as const;

function generate7Days(): DateOption[] {
  const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const list: DateOption[] = [];
  const today = new Date();

  for (let i = 0; i < 7; i++) {
    const d = new Date(today);
    d.setDate(today.getDate() + i);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    const dateStr = `${yyyy}-${mm}-${dd}`;
    const dayName = i === 0 ? "Today" : i === 1 ? "Tomorrow" : days[d.getDay()]!;
    list.push({
      dayName,
      dateStr,
      dayNum: d.getDate(),
      dayIndex: i,
    });
  }
  return list;
}

// Fallback generator for WRFC 7 badminton courts
function generateFallbackSlots(
  dateStr: string,
  durationMinutes: number,
  audience: "member" | "visitor"
): SlotItem[] {
  const courts = [
    { id: "fac_c1", name: "Court 1" },
    { id: "fac_c2", name: "Court 2" },
    { id: "fac_c3", name: "Court 3" },
    { id: "fac_c4", name: "Court 4" },
    { id: "fac_c5", name: "Court 5" },
    { id: "fac_c6", name: "Court 6" },
    { id: "fac_c7", name: "Court 7" },
  ];

  const hourlyRatePence = audience === "member" ? 1000 : 2600;
  const pricePence = Math.round((hourlyRatePence * durationMinutes) / 60);

  const hours = [
    "07:00", "08:00", "09:00", "10:00", "11:00", "12:00",
    "13:00", "14:00", "15:00", "16:00", "17:00", "18:00",
    "19:00", "20:00", "21:00"
  ];

  const items: SlotItem[] = [];
  for (const court of courts) {
    for (let i = 0; i < hours.length; i++) {
      const time = hours[i]!;
      const courtNum = parseInt(court.id.replace("fac_c", ""), 10) || 1;
      const isBooked = (courtNum + i) % 5 === 0;

      const [h, m] = time.split(":").map(Number);
      const endMinutesTotal = (h ?? 0) * 60 + (m ?? 0) + durationMinutes;
      const endH = String(Math.floor(endMinutesTotal / 60)).padStart(2, "0");
      const endM = String(endMinutesTotal % 60).padStart(2, "0");
      const endUtc = `${dateStr}T${endH}:${endM}:00Z`;

      items.push({
        startUtc: `${dateStr}T${time}:00Z`,
        endUtc,
        localLabel: `${time} (${durationMinutes}m)`,
        facilityId: court.id,
        facilityName: court.name,
        pricePence,
        available: !isBooked,
      });
    }
  }

  return items;
}

export default function SlotSelectionGridScreen() {
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{
    id?: string;
    slot?: string;
    date?: string;
    audience?: "member" | "visitor";
  }>();

  const venueId = params.id || "ven_wrfc";
  const profile = useProfile();
  const [audience, setAudience] = useState<"member" | "visitor">(() => {
    if (params.audience === "member" || params.audience === "visitor") {
      return params.audience;
    }
    return profileStore.getProfile().clubMembership?.status === "active"
      ? "member"
      : "visitor";
  });

  useEffect(() => {
    if (profile.clubMembership?.status === "active") {
      setAudience("member");
    }
  }, [profile.clubMembership?.status]);

  const dates = useMemo(() => generate7Days(), []);
  const [selectedDateIdx, setSelectedDateIdx] = useState(() => {
    if (params.date) {
      const idx = dates.findIndex((d) => d.dateStr === params.date);
      if (idx >= 0) return idx;
    }
    return 0;
  });
  const selectedDate = dates[selectedDateIdx]!;

  const [duration, setDuration] = useState<number>(60);
  const [mode, setMode] = useState<"grid" | "any">("grid");

  const [slots, setSlots] = useState<SlotItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedSlot, setSelectedSlot] = useState<SlotItem | null>(null);

  // Slot Taken Modal State
  const [slotTakenModal, setSlotTakenModal] = useState<{
    visible: boolean;
    takenSlot: SlotItem | null;
    alternatives: SlotItem[];
  }>({
    visible: false,
    takenSlot: null,
    alternatives: [],
  });

  // Advance Booking Window Gating (WRFC: 0 days for visitor, 14 days for member)
  const advanceLimitDays = audience === "member" ? 14 : 0;
  const isDateGated = (dateIdx: number) => dateIdx > advanceLimitDays;
  const [gatedNotice, setGatedNotice] = useState<string | null>(null);

  useEffect(() => {
    if (isDateGated(selectedDateIdx)) {
      setSelectedDateIdx(0);
      setSelectedSlot(null);
    }
  }, [audience, selectedDateIdx, advanceLimitDays]);

  const fetchAvailability = useCallback(
    async (isPolling = false) => {
      if (!isPolling) setLoading(true);

      try {
        const res = await apiRequest(
          `/v1/venues/${venueId}/availability?date=${selectedDate.dateStr}&duration=${duration}&audience=${audience}`
        );

        if (res.status === 200 && Array.isArray(res.data) && res.data.length > 0) {
          setSlots(res.data);
        } else {
          const fb = generateFallbackSlots(selectedDate.dateStr, duration, audience);
          setSlots(fb);
        }
      } catch {
        const fb = generateFallbackSlots(selectedDate.dateStr, duration, audience);
        setSlots(fb);
      } finally {
        if (!isPolling) setLoading(false);
      }
    },
    [venueId, selectedDate.dateStr, duration, audience]
  );

  useEffect(() => {
    setSelectedSlot(null);
    void fetchAvailability(false);
  }, [fetchAvailability]);

  // Immediate refresh on back-navigation so booked slots and WRFC member rates sync live
  useFocusEffect(
    useCallback(() => {
      void fetchAvailability(true);
      apiRequest<{ memberships?: any[] }>("/v1/me/memberships")
        .then((memRes) => {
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
        })
        .catch(() => {});
    }, [fetchAvailability])
  );

  // 20-Second Availability Polling
  const pollTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  useEffect(() => {
    pollTimerRef.current = setInterval(() => {
      void fetchAvailability(true);
    }, 20_000);

    return () => {
      if (pollTimerRef.current) {
        clearInterval(pollTimerRef.current);
      }
    };
  }, [fetchAvailability]);

  const times = useMemo(() => {
    const set = new Set<string>();
    for (const s of slots) {
      const timeStr = s.localLabel.split(" ")[0] ?? "";
      if (timeStr) set.add(timeStr);
    }
    return Array.from(set).sort();
  }, [slots]);

  const courts = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of slots) {
      map.set(s.facilityId, s.facilityName);
    }
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [slots]);

  const getSlot = (courtId: string, time: string): SlotItem | undefined => {
    return slots.find(
      (s) => s.facilityId === courtId && s.localLabel.startsWith(time)
    );
  };

  const handleSlotSelect = (slot: SlotItem) => {
    if (!slot.available) {
      const alts = slots
        .filter((s) => s.available && s.facilityId !== slot.facilityId)
        .slice(0, 3);
      setSlotTakenModal({
        visible: true,
        takenSlot: slot,
        alternatives: alts,
      });
      return;
    }

    if (
      selectedSlot?.facilityId === slot.facilityId &&
      selectedSlot?.startUtc === slot.startUtc
    ) {
      setSelectedSlot(null);
    } else {
      setSelectedSlot(slot);
    }
  };

  const anyCourtRows = useMemo(() => {
    return times.map((t) => {
      const availableForTime = slots.filter(
        (s) => s.localLabel.startsWith(t) && s.available
      );
      const lowestCourt = availableForTime.sort((a, b) =>
        a.facilityName.localeCompare(b.facilityName)
      )[0];

      return {
        time: t,
        availableCount: availableForTime.length,
        totalCount: courts.length,
        assignedSlot: lowestCourt ?? null,
      };
    });
  }, [times, slots, courts]);

  const handleDateSelect = (idx: number) => {
    if (isDateGated(idx)) {
      setGatedNotice(
        `Advance Window Restricted: Non-members can only book courts on the day of play (today). WRFC members can book up to 14 days in advance.`
      );
      return;
    }
    setGatedNotice(null);
    setSelectedDateIdx(idx);
    setSelectedSlot(null);
  };

  const formattedSelectedPrice = selectedSlot
    ? `£${(selectedSlot.pricePence / 100).toFixed(2)}`
    : `£${(((audience === "member" ? 1000 : 2600) * duration) / 6000).toFixed(2)}`;

  return (
    <View className="flex-1 bg-page">
      {/* Top Header */}
      <View
        className="flex-row items-center justify-between gap-[10px] px-[16px]"
        style={{ paddingTop: Math.max(insets.top + 8, 52) }}
      >
        <IconButton label="Back" variant="elevated" onPress={() => router.back()}>
          <ChevronLeftIcon color="#111113" />
        </IconButton>

        <View className="flex-1 items-center px-[4px]">
          <Text className="font-manrope-extrabold text-[17px] text-ink" numberOfLines={1}>
            Select Court &amp; Time
          </Text>
          <Text className="font-manrope-medium text-[12px] text-ink-secondary" numberOfLines={1}>
            Wimbledon Racquets &amp; Fitness Club
          </Text>
        </View>

        <PressableScale
          accessibilityLabel={`Switch rate tier, currently ${audience}`}
          onPress={() =>
            setAudience((prev) => (prev === "visitor" ? "member" : "visitor"))
          }
        >
          <View
            className="rounded-pill px-[12px] py-[7px]"
            style={{
              backgroundColor: audience === "member" ? "#DCFCE7" : "#FDE8DC",
            }}
          >
            <Text
              className="font-manrope-bold text-[11px]"
              style={{
                color: audience === "member" ? "#15803D" : "#C83E12",
              }}
            >
              {audience === "member" ? "Member" : "Visitor"}
            </Text>
          </View>
        </PressableScale>
      </View>

      <ScrollView
        contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 16, paddingBottom: 130 }}
        showsVerticalScrollIndicator={false}
      >
        {/* 7-Day Date Strip with Obsidian Selected Pills */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 8, paddingBottom: 4 }}
        >
          {dates.map((d, i) => {
            const selected = i === selectedDateIdx;
            const gated = isDateGated(i);

            return (
              <PressableScale
                key={d.dateStr}
                accessibilityLabel={`Select ${d.dayName} ${d.dayNum}`}
                accessibilityState={{ selected }}
                onPress={() => handleDateSelect(i)}
              >
                <View
                  className="h-[72px] w-[58px] items-center justify-center rounded-[18px] p-[4px]"
                  style={{
                    borderCurve: "continuous",
                    backgroundColor: gated
                      ? "#EFEFF2"
                      : selected
                        ? "#18181B"
                        : "#FFFFFF",
                    opacity: gated ? 0.65 : 1,
                    boxShadow: gated
                      ? "none"
                      : selected
                        ? shadows.obsidianPress
                        : shadows.pill,
                  }}
                >
                  {gated && (
                    <View className="mb-[2px]">
                      <LockIcon size={12} color="#8E8E93" />
                    </View>
                  )}
                  <Text
                    className="font-manrope-semibold text-[11px]"
                    style={{
                      color: selected ? "rgba(255,255,255,0.75)" : "#8E8E93",
                    }}
                  >
                    {d.dayName}
                  </Text>
                  <Text
                    className="font-manrope-extrabold text-[16px]"
                    style={{
                      color: selected ? "#FFFFFF" : "#111113",
                      fontVariant: ["tabular-nums"],
                    }}
                  >
                    {d.dayNum}
                  </Text>
                </View>
              </PressableScale>
            );
          })}
        </ScrollView>

        {/* Gated Date Explanatory Banner (Borderless) */}
        {gatedNotice && (
          <View
            className="mt-[12px] flex-row items-start gap-[10px] rounded-[20px] p-[14px]"
            style={{ backgroundColor: "#FDE8DC", borderCurve: "continuous" }}
          >
            <AlertCircleIcon size={18} color="#EA580C" />
            <View className="flex-1">
              <Text className="font-manrope-bold text-[12px] text-ink">
                Advance Booking Policy
              </Text>
              <Text className="mt-[2px] font-manrope text-[11px] leading-[16px] text-ink-secondary">
                {gatedNotice}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Dismiss advance booking notice"
              onPress={() => setGatedNotice(null)}
              hitSlop={8}
              className="p-[2px]"
            >
              <CloseIcon size={14} color="#52525B" />
            </Pressable>
          </View>
        )}

        {/* Controls: Duration Pills (Obsidian) & Mode Toggle */}
        <View className="mt-[16px] flex-row flex-wrap items-center justify-between gap-y-[10px]">
          <View className="flex-row items-center gap-[6px]">
            <Text className="font-manrope-medium text-[12px] text-ink-secondary">
              Duration:
            </Text>
            {DURATIONS.map((dur) => {
              const active = duration === dur;
              return (
                <Pressable
                  key={dur}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  onPress={() => setDuration(dur)}
                  className="rounded-pill px-[11px] py-[6px]"
                  style={{
                    backgroundColor: active ? "#18181B" : "#FFFFFF",
                    boxShadow: active ? shadows.obsidianPress : shadows.pill,
                  }}
                >
                  <Text
                    className="font-manrope-bold text-[11px]"
                    style={{
                      color: active ? "#FFFFFF" : "#111113",
                      fontVariant: ["tabular-nums"],
                    }}
                  >
                    {dur}m
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <View className="flex-row rounded-pill bg-surface-sunken p-[3px]">
            <Pressable
              accessibilityRole="button"
              onPress={() => setMode("grid")}
              className="rounded-pill px-[11px] py-[5px]"
              style={
                mode === "grid"
                  ? { backgroundColor: "#FFFFFF", boxShadow: shadows.pill }
                  : undefined
              }
            >
              <Text
                className="font-manrope-bold text-[11px]"
                style={{ color: mode === "grid" ? "#111113" : "#8E8E93" }}
              >
                Court Grid
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => setMode("any")}
              className="rounded-pill px-[11px] py-[5px]"
              style={
                mode === "any"
                  ? { backgroundColor: "#FFFFFF", boxShadow: shadows.pill }
                  : undefined
              }
            >
              <Text
                className="font-manrope-bold text-[11px]"
                style={{ color: mode === "any" ? "#111113" : "#8E8E93" }}
              >
                Any Court
              </Text>
            </Pressable>
          </View>
        </View>

        {/* Live availability status */}
        <View className="mt-[14px] flex-row items-center justify-between px-[4px]">
          <View className="flex-row items-center gap-[6px]">
            <View className="h-[7px] w-[7px] rounded-full bg-emerald" />
            <Text className="font-manrope-medium text-[11px] text-ink-secondary">
              Live updates active (20s)
            </Text>
          </View>
          <Text
            className="font-manrope-bold text-[11px] text-ink-secondary"
            style={{ fontVariant: ["tabular-nums"] }}
          >
            {audience === "member" ? "Member Rate: £10/hr" : "Visitor Rate: £26/hr"}
          </Text>
        </View>

        {loading ? (
          <View className="my-[40px] items-center">
            <ActivityIndicator size="small" color="#EA580C" />
            <Text className="mt-[8px] font-manrope-medium text-[12px] text-ink-secondary">
              Loading court availability...
            </Text>
          </View>
        ) : mode === "grid" ? (
          /* Mode 1: Full Court Grid Matrix */
          <ScrollView horizontal showsHorizontalScrollIndicator={false} className="mt-[14px]">
            <View>
              {/* Grid Header */}
              <View className="flex-row pb-[8px]">
                <View className="w-[58px] justify-center">
                  <Text className="font-manrope-semibold text-[11px] text-ink-muted">
                    Time
                  </Text>
                </View>
                {courts.map((court) => (
                  <View key={court.id} className="w-[82px] items-center">
                    <Text className="font-manrope-bold text-[12px] text-ink">
                      {court.name}
                    </Text>
                  </View>
                ))}
              </View>

              {/* Grid Rows */}
              {times.map((time) => (
                <View key={time} className="mb-[7px] flex-row items-center">
                  <View className="w-[58px]">
                    <Text
                      className="font-manrope-bold text-[12px] text-ink-secondary"
                      style={{ fontVariant: ["tabular-nums"] }}
                    >
                      {time}
                    </Text>
                  </View>
                  {courts.map((court) => {
                    const slot = getSlot(court.id, time);
                    if (!slot) {
                      return (
                        <View
                          key={court.id}
                          className="mx-[3px] h-[54px] w-[76px] items-center justify-center rounded-[14px] bg-surface-sunken"
                          style={{ borderCurve: "continuous" }}
                        >
                          <Text className="font-manrope text-[10px] text-ink-muted">
                            Closed
                          </Text>
                        </View>
                      );
                    }

                    const isSelected =
                      selectedSlot?.facilityId === slot.facilityId &&
                      selectedSlot?.startUtc === slot.startUtc;

                    const priceStr = `£${(slot.pricePence / 100).toFixed(0)}`;

                    return (
                      <Pressable
                        key={court.id}
                        accessibilityRole="button"
                        accessibilityState={{ selected: isSelected }}
                        onPress={() => handleSlotSelect(slot)}
                        className="mx-[3px] h-[54px] w-[76px] items-center justify-center rounded-[14px]"
                        style={{
                          borderCurve: "continuous",
                          backgroundColor: isSelected
                            ? "#18181B"
                            : slot.available
                              ? "#FFFFFF"
                              : "#EFEFF2",
                          boxShadow: isSelected
                            ? shadows.obsidianPress
                            : slot.available
                              ? shadows.pill
                              : "none",
                        }}
                      >
                        <Text
                          className="font-manrope-bold text-[12px]"
                          style={{
                            color: isSelected
                              ? "#FFFFFF"
                              : slot.available
                                ? "#111113"
                                : "#8E8E93",
                            fontVariant: ["tabular-nums"],
                          }}
                        >
                          {slot.available ? priceStr : "Booked"}
                        </Text>
                        <Text
                          className="font-manrope-semibold text-[10px]"
                          style={{
                            color: isSelected
                              ? "#F9B487"
                              : slot.available
                                ? "#EA580C"
                                : "#8E8E93",
                            fontVariant: ["tabular-nums"],
                          }}
                        >
                          {slot.available ? `${duration}m` : "Taken"}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              ))}
            </View>
          </ScrollView>
        ) : (
          /* Mode 2: Any Court Simplified List */
          <View className="mt-[14px] gap-[10px]">
            {anyCourtRows.map((row) => {
              const isAvailable = row.availableCount > 0 && row.assignedSlot !== null;
              const isSelected =
                selectedSlot &&
                row.assignedSlot &&
                selectedSlot.facilityId === row.assignedSlot.facilityId &&
                selectedSlot.startUtc === row.assignedSlot.startUtc;

              const slotPrice = row.assignedSlot
                ? `£${(row.assignedSlot.pricePence / 100).toFixed(2)}`
                : formattedSelectedPrice;

              return (
                <PressableScale
                  key={row.time}
                  disabled={!isAvailable}
                  accessibilityState={{ selected: !!isSelected, disabled: !isAvailable }}
                  onPress={() => {
                    if (row.assignedSlot) {
                      handleSlotSelect(row.assignedSlot);
                    }
                  }}
                >
                  <View
                    className="flex-row items-center justify-between rounded-[20px] p-[16px]"
                    style={{
                      borderCurve: "continuous",
                      backgroundColor: isSelected
                        ? "#FDE8DC"
                        : isAvailable
                          ? "#FFFFFF"
                          : "#EFEFF2",
                      opacity: isAvailable ? 1 : 0.65,
                      boxShadow: isSelected
                        ? shadows.apricot
                        : isAvailable
                          ? shadows.card
                          : "none",
                    }}
                  >
                    <View className="flex-1 pr-[10px]">
                      <View className="flex-row items-center gap-[7px]">
                        <ClockIcon
                          size={15}
                          color={isSelected ? "#EA580C" : "#18181B"}
                        />
                        <Text
                          className="font-manrope-bold text-[15px] text-ink"
                          style={{ fontVariant: ["tabular-nums"] }}
                        >
                          {row.time} ({duration} mins)
                        </Text>
                      </View>
                      <Text className="mt-[3px] font-manrope text-[12px] text-ink-secondary">
                        {isAvailable
                          ? `${row.availableCount} courts available · assigns ${row.assignedSlot?.facilityName}`
                          : "All 7 courts booked"}
                      </Text>
                    </View>

                    <View className="items-end">
                      <Text
                        className="font-manrope-extrabold text-[15px] text-ink"
                        style={{ fontVariant: ["tabular-nums"] }}
                      >
                        {isAvailable ? slotPrice : "Full"}
                      </Text>
                      {isAvailable && (
                        <View className="mt-[2px] flex-row items-center gap-[4px]">
                          {isSelected && <CheckIcon size={13} color="#C83E12" />}
                          <Text
                            className="font-manrope-bold text-[11px]"
                            style={{ color: isSelected ? "#C83E12" : "#EA580C" }}
                          >
                            {isSelected ? "Selected" : "Select"}
                          </Text>
                        </View>
                      )}
                    </View>
                  </View>
                </PressableScale>
              );
            })}
          </View>
        )}
      </ScrollView>

      {/* Bottom Sticky Action Bar */}
      <LinearGradient
        colors={["rgba(245,245,247,0)", "#F5F5F7", "#F5F5F7"]}
        locations={[0, 0.4, 1]}
        className="absolute bottom-0 left-0 right-0"
        style={{
          paddingTop: 16,
          paddingHorizontal: 16,
          paddingBottom: Math.max(insets.bottom + 12, 26),
        }}
      >
        <Button
          size="lg"
          variant="primary"
          fullWidth
          disabled={!selectedSlot}
          onPress={() => {
            if (!selectedSlot) return;
            const timeLabel = selectedSlot.localLabel.split(" ")[0] ?? "";
            router.push({
              pathname: "/booking-checkout",
              params: {
                venueId,
                facilityId: selectedSlot.facilityId,
                courtName: selectedSlot.facilityName,
                start: selectedSlot.startUtc,
                duration: String(duration),
                dateIdx: String(selectedDateIdx),
                slotIdx: String(times.indexOf(timeLabel)),
                audience,
              },
            });
          }}
        >
          {selectedSlot
            ? `Continue · ${selectedSlot.facilityName} at ${selectedSlot.localLabel.split(" ")[0]} · £${(selectedSlot.pricePence / 100).toFixed(2)}`
            : "Select an available slot"}
        </Button>
      </LinearGradient>

      {/* Slot Just Taken Modal (no HTTP status codes) */}
      <Modal
        visible={slotTakenModal.visible}
        transparent
        animationType="fade"
        onRequestClose={() =>
          setSlotTakenModal((prev) => ({ ...prev, visible: false }))
        }
      >
        <View className="flex-1 items-center justify-center bg-black/50 px-[24px]">
          <View
            className="w-full max-w-[340px] rounded-[28px] bg-surface-raised p-[22px]"
            style={{ borderCurve: "continuous", boxShadow: shadows.raised }}
          >
            <View className="flex-row items-center gap-[8px]">
              <AlertCircleIcon size={24} color="#EA580C" />
              <Text className="font-manrope-extrabold text-[18px] text-ink">
                Slot Just Taken
              </Text>
            </View>

            <Text className="mt-[8px] font-manrope text-[13px] leading-[19px] text-ink-secondary">
              Someone just reserved this court slot. Here are the closest available times at WRFC:
            </Text>

            <View className="my-[16px] gap-[8px]">
              {slotTakenModal.alternatives.map((alt) => (
                <PressableScale
                  key={`${alt.facilityId}-${alt.startUtc}`}
                  onPress={() => {
                    setSelectedSlot(alt);
                    setSlotTakenModal({
                      visible: false,
                      takenSlot: null,
                      alternatives: [],
                    });
                  }}
                >
                  <View
                    className="flex-row items-center justify-between rounded-[16px] p-[13px]"
                    style={{ backgroundColor: "#FDE8DC", borderCurve: "continuous" }}
                  >
                    <View>
                      <Text className="font-manrope-bold text-[13px] text-ink">
                        {alt.facilityName} · {alt.localLabel.split(" ")[0]}
                      </Text>
                      <Text className="font-manrope text-[11px] text-ink-secondary">
                        Available now · {duration} min
                      </Text>
                    </View>
                    <Text
                      className="font-manrope-extrabold text-[13px]"
                      style={{ color: "#C83E12", fontVariant: ["tabular-nums"] }}
                    >
                      £{(alt.pricePence / 100).toFixed(2)}
                    </Text>
                  </View>
                </PressableScale>
              ))}
            </View>

            <Button
              variant="secondary"
              fullWidth
              onPress={() =>
                setSlotTakenModal((prev) => ({ ...prev, visible: false }))
              }
            >
              Close
            </Button>
          </View>
        </View>
      </Modal>
    </View>
  );
}
