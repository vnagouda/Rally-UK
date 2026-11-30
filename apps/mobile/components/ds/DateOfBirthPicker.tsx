import * as Haptics from "expo-haptics";
import { type ComponentRef, useEffect, useMemo, useRef, useState } from "react";
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";

import { Button } from "./Button";
import { IconButton } from "./IconButton";
import { PressableScale } from "./PressableScale";
import { CalendarIcon, ChevronLeftIcon, ChevronRightIcon, CloseIcon } from "./icons";
import { shadows } from "./shadows";

const MONTHS = [
  { number: 1, short: "Jan", full: "January" },
  { number: 2, short: "Feb", full: "February" },
  { number: 3, short: "Mar", full: "March" },
  { number: 4, short: "Apr", full: "April" },
  { number: 5, short: "May", full: "May" },
  { number: 6, short: "Jun", full: "June" },
  { number: 7, short: "Jul", full: "July" },
  { number: 8, short: "Aug", full: "August" },
  { number: 9, short: "Sep", full: "September" },
  { number: 10, short: "Oct", full: "October" },
  { number: 11, short: "Nov", full: "November" },
  { number: 12, short: "Dec", full: "December" },
];

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const ITEM_HEIGHT = 44;
const VISIBLE_ITEMS = 5;
const WHEEL_HEIGHT = ITEM_HEIGHT * VISIBLE_ITEMS;

function getDaysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function parseIsoDob(value?: string): { year: number; month: number; day: number } {
  if (value && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [y, m, d] = value.split("-").map((n) => parseInt(n, 10));
    if (y && m && d && m >= 1 && m <= 12) {
      const maxD = getDaysInMonth(y, m);
      return { year: y, month: m, day: Math.min(d, maxD) };
    }
  }
  return { year: 1998, month: 5, day: 15 };
}

function toIsoDate(year: number, month: number, day: number): string {
  const maxDay = getDaysInMonth(year, month);
  const safeDay = Math.min(Math.max(1, day), maxDay);
  const yyyy = String(year).padStart(4, "0");
  const mm = String(month).padStart(2, "0");
  const dd = String(safeDay).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function formatDisplayDob(value?: string): string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return "Select your date of birth";
  }
  const { year, month, day } = parseIsoDob(value);
  const monthObj = MONTHS[month - 1];
  return `${day} ${monthObj?.full ?? "May"} ${year}`;
}

function calculateAgeYears(year: number, month: number, day: number): number {
  const now = new Date();
  let age = now.getFullYear() - year;
  const mDiff = now.getMonth() + 1 - month;
  if (mDiff < 0 || (mDiff === 0 && now.getDate() < day)) {
    age--;
  }
  return age;
}

function triggerSelectionHaptic() {
  if (Platform.OS !== "web") {
    Haptics.selectionAsync().catch(() => undefined);
  }
}

export interface DateOfBirthPickerProps {
  value: string;
  onChange: (isoDate: string) => void;
}

export function DateOfBirthPicker({ value, onChange }: DateOfBirthPickerProps) {
  const currentYear = new Date().getFullYear();
  const years = useMemo(() => {
    const list: number[] = [];
    for (let y = currentYear; y >= 1930; y--) {
      list.push(y);
    }
    return list;
  }, [currentYear]);

  const parsed = useMemo(() => parseIsoDob(value), [value]);
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<"wheel" | "calendar">("wheel");

  const [draftYear, setDraftYear] = useState(parsed.year);
  const [draftMonth, setDraftMonth] = useState(parsed.month);
  const [draftDay, setDraftDay] = useState(parsed.day);

  const dayScrollRef = useRef<ComponentRef<typeof ScrollView> | null>(null);
  const monthScrollRef = useRef<ComponentRef<typeof ScrollView> | null>(null);
  const yearScrollRef = useRef<ComponentRef<typeof ScrollView> | null>(null);

  const maxDays = useMemo(
    () => getDaysInMonth(draftYear, draftMonth),
    [draftYear, draftMonth]
  );

  const days = useMemo(
    () => Array.from({ length: maxDays }, (_, idx) => idx + 1),
    [maxDays]
  );

  useEffect(() => {
    if (draftDay > maxDays) {
      setDraftDay(maxDays);
    }
  }, [draftDay, maxDays]);

  const scrollWheelsToDraft = (y: number, m: number, d: number, animated = false) => {
    const dayIdx = Math.max(0, d - 1);
    const monthIdx = Math.max(0, m - 1);
    const yearIdx = Math.max(0, years.indexOf(y));

    dayScrollRef.current?.scrollTo({ y: dayIdx * ITEM_HEIGHT, animated });
    monthScrollRef.current?.scrollTo({ y: monthIdx * ITEM_HEIGHT, animated });
    yearScrollRef.current?.scrollTo({ y: yearIdx * ITEM_HEIGHT, animated });
  };

  const handleOpen = () => {
    const init = parseIsoDob(value);
    setDraftYear(init.year);
    setDraftMonth(init.month);
    setDraftDay(init.day);
    if (!value) {
      onChange(toIsoDate(init.year, init.month, init.day));
    }
    setOpen(true);
    setTimeout(() => {
      scrollWheelsToDraft(init.year, init.month, init.day, false);
    }, 60);
  };

  const updateDraft = (nextY: number, nextM: number, nextD: number) => {
    const maxD = getDaysInMonth(nextY, nextM);
    const clampedD = Math.min(Math.max(1, nextD), maxD);
    setDraftYear(nextY);
    setDraftMonth(nextM);
    setDraftDay(clampedD);
    onChange(toIsoDate(nextY, nextM, clampedD));
  };

  // Calendar grid helper
  const calendarCells = useMemo(() => {
    const firstUtcDay = new Date(Date.UTC(draftYear, draftMonth - 1, 1)).getUTCDay();
    // Convert Sunday=0..Saturday=6 into Monday=0..Sunday=6
    const leadingEmpty = (firstUtcDay + 6) % 7;
    const cells: (number | null)[] = [];
    for (let i = 0; i < leadingEmpty; i++) {
      cells.push(null);
    }
    for (let d = 1; d <= maxDays; d++) {
      cells.push(d);
    }
    return cells;
  }, [draftYear, draftMonth, maxDays]);

  const hasValue = Boolean(value && /^\d{4}-\d{2}-\d{2}$/.test(value));
  const ageYears = calculateAgeYears(
    hasValue ? parsed.year : draftYear,
    hasValue ? parsed.month : draftMonth,
    hasValue ? parsed.day : draftDay
  );
  const isAdult = ageYears >= 18;

  return (
    <>
      <PressableScale
        accessibilityLabel="Select date of birth"
        accessibilityHint="Opens scrollable year, month, and day date picker"
        onPress={handleOpen}
        scaleTo={0.985}
      >
        <View
          className="h-[56px] flex-row items-center justify-between rounded-[16px] bg-surface-raised px-[16px]"
          style={{
            borderCurve: "continuous",
            boxShadow: open ? `${shadows.focusRing}, ${shadows.pill}` : shadows.pill,
          }}
        >
          <View className="flex-row items-center gap-[12px] flex-1">
            <View
              className="h-[34px] w-[34px] items-center justify-center rounded-[10px]"
              style={{ backgroundColor: "#FDE8DC" }}
            >
              <CalendarIcon size={18} color="#EA580C" />
            </View>
            <View className="flex-1">
              <Text
                className="font-manrope-bold text-[15px]"
                style={{
                  color: hasValue ? "#111113" : "#8E8E93",
                  fontVariant: ["tabular-nums"],
                }}
              >
                {formatDisplayDob(value)}
              </Text>
              {hasValue ? (
                <Text
                  className="font-manrope-medium text-[11px] text-ink-muted"
                  style={{ fontVariant: ["tabular-nums"] }}
                >
                  {value} ·Scroll or calendar
                </Text>
              ) : null}
            </View>
          </View>

          {hasValue ? (
            <View
              className="rounded-pill px-[10px] py-[4px]"
              style={{
                backgroundColor: isAdult ? "#DCFCE7" : "#FEE2E2",
              }}
            >
              <Text
                className="font-manrope-bold text-[11px]"
                style={{
                  color: isAdult ? "#15803D" : "#B91C1C",
                  fontVariant: ["tabular-nums"],
                }}
              >
                {ageYears} yrs
              </Text>
            </View>
          ) : (
            <View className="rounded-pill bg-surface-sunken px-[10px] py-[5px]">
              <Text className="font-manrope-bold text-[12px] text-ink">
                Pick date
              </Text>
            </View>
          )}
        </View>
      </PressableScale>

      <Modal
        visible={open}
        transparent
        animationType="slide"
        onRequestClose={() => setOpen(false)}
      >
        <View className="flex-1 justify-end bg-black/45">
          <Pressable
            accessibilityLabel="Close date picker backdrop"
            className="flex-1"
            onPress={() => setOpen(false)}
          />
          <View
            className="rounded-t-[28px] bg-surface-raised px-[20px] pb-[28px] pt-[18px]"
            style={{ borderCurve: "continuous", boxShadow: shadows.raised }}
          >
            {/* Header Row */}
            <View className="flex-row items-center justify-between">
              <View>
                <Text className="font-manrope-extrabold text-[20px] tracking-[-0.3px] text-ink">
                  Date of Birth
                </Text>
                <Text
                  className="mt-[2px] font-manrope-semibold text-[13px] text-apricot"
                  style={{ fontVariant: ["tabular-nums"] }}
                >
                  {formatDisplayDob(toIsoDate(draftYear, draftMonth, draftDay))} ({ageYears} yrs)
                </Text>
              </View>

              <View className="flex-row items-center gap-[8px]">
                {/* Mode Toggle: Scroll Wheel vs Calendar */}
                <View className="flex-row rounded-pill bg-surface-sunken p-[3px]">
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => {
                      setMode("wheel");
                      setTimeout(() => {
                        scrollWheelsToDraft(draftYear, draftMonth, draftDay, false);
                      }, 40);
                    }}
                    className="rounded-pill px-[11px] py-[5px]"
                    style={
                      mode === "wheel"
                        ? { backgroundColor: "#FFFFFF", boxShadow: shadows.pill }
                        : undefined
                    }
                  >
                    <Text
                      className="font-manrope-bold text-[12px]"
                      style={{ color: mode === "wheel" ? "#111113" : "#8E8E93" }}
                    >
                      Scroll
                    </Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => setMode("calendar")}
                    className="rounded-pill px-[11px] py-[5px]"
                    style={
                      mode === "calendar"
                        ? { backgroundColor: "#FFFFFF", boxShadow: shadows.pill }
                        : undefined
                    }
                  >
                    <Text
                      className="font-manrope-bold text-[12px]"
                      style={{ color: mode === "calendar" ? "#111113" : "#8E8E93" }}
                    >
                      Calendar
                    </Text>
                  </Pressable>
                </View>

                <IconButton
                  label="Close date of birth picker"
                  variant="elevated"
                  onPress={() => setOpen(false)}
                >
                  <CloseIcon size={15} color="#111113" />
                </IconButton>
              </View>
            </View>

            {/* Quick Decade Jump Pills */}
            <View className="mt-[14px] flex-row items-center justify-between gap-[6px]">
              {[1975, 1985, 1995, 2000, 2005].map((yr) => {
                const isSelectedDecade = Math.abs(draftYear - yr) <= 4;
                return (
                  <Pressable
                    key={yr}
                    accessibilityRole="button"
                    onPress={() => {
                      triggerSelectionHaptic();
                      updateDraft(yr, draftMonth, draftDay);
                      scrollWheelsToDraft(yr, draftMonth, draftDay, true);
                    }}
                    className="flex-1 items-center rounded-pill py-[6px]"
                    style={{
                      backgroundColor: isSelectedDecade ? "#18181B" : "#F4F4F6",
                    }}
                  >
                    <Text
                      className="font-manrope-bold text-[12px]"
                      style={{
                        color: isSelectedDecade ? "#FFFFFF" : "#52525B",
                        fontVariant: ["tabular-nums"],
                      }}
                    >
                      {yr}s
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {mode === "wheel" ? (
              <View className="mt-[16px]">
                {/* Column Labels */}
                <View className="mb-[6px] flex-row px-[8px]">
                  <Text className="w-[76px] text-center font-manrope-bold text-[11px] uppercase tracking-[0.6px] text-ink-muted">
                    Day
                  </Text>
                  <Text className="flex-1 text-center font-manrope-bold text-[11px] uppercase tracking-[0.6px] text-ink-muted">
                    Month
                  </Text>
                  <Text className="w-[96px] text-center font-manrope-bold text-[11px] uppercase tracking-[0.6px] text-ink-muted">
                    Year
                  </Text>
                </View>

                {/* 3-Column Scrollable Wheel Container */}
                <View
                  className="relative flex-row overflow-hidden rounded-[20px] bg-surface-subtle px-[8px]"
                  style={{ height: WHEEL_HEIGHT, borderCurve: "continuous" }}
                >
                  {/* Center Selection Highlight Bar */}
                  <View
                    pointerEvents="none"
                    className="absolute left-[10px] right-[10px] rounded-[14px]"
                    style={{
                      top: ITEM_HEIGHT * 2,
                      height: ITEM_HEIGHT,
                      backgroundColor: "#FFFFFF",
                      boxShadow: shadows.pill,
                    }}
                  />

                  {/* DAY WHEEL */}
                  <View style={{ width: 76, height: WHEEL_HEIGHT }}>
                    <ScrollView
                      ref={dayScrollRef}
                      showsVerticalScrollIndicator={false}
                      snapToInterval={ITEM_HEIGHT}
                      decelerationRate="fast"
                      nestedScrollEnabled
                      contentContainerStyle={{
                        paddingVertical: ITEM_HEIGHT * 2,
                      }}
                      onMomentumScrollEnd={(e) => {
                        const idx = Math.round(
                          e.nativeEvent.contentOffset.y / ITEM_HEIGHT
                        );
                        const nextD = days[Math.min(Math.max(0, idx), days.length - 1)] ?? 1;
                        if (nextD !== draftDay) {
                          triggerSelectionHaptic();
                          updateDraft(draftYear, draftMonth, nextD);
                        }
                      }}
                    >
                      {days.map((d) => {
                        const active = d === draftDay;
                        return (
                          <Pressable
                            key={d}
                            onPress={() => {
                              triggerSelectionHaptic();
                              updateDraft(draftYear, draftMonth, d);
                              dayScrollRef.current?.scrollTo({
                                y: (d - 1) * ITEM_HEIGHT,
                                animated: true,
                              });
                            }}
                            style={{ height: ITEM_HEIGHT }}
                            className="items-center justify-center"
                          >
                            <Text
                              className={
                                active
                                  ? "font-manrope-extrabold text-[17px] text-ink"
                                  : "font-manrope-medium text-[15px] text-ink-muted"
                              }
                              style={{ fontVariant: ["tabular-nums"] }}
                            >
                              {String(d).padStart(2, "0")}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </ScrollView>
                  </View>

                  {/* MONTH WHEEL */}
                  <View className="flex-1" style={{ height: WHEEL_HEIGHT }}>
                    <ScrollView
                      ref={monthScrollRef}
                      showsVerticalScrollIndicator={false}
                      snapToInterval={ITEM_HEIGHT}
                      decelerationRate="fast"
                      nestedScrollEnabled
                      contentContainerStyle={{
                        paddingVertical: ITEM_HEIGHT * 2,
                      }}
                      onMomentumScrollEnd={(e) => {
                        const idx = Math.round(
                          e.nativeEvent.contentOffset.y / ITEM_HEIGHT
                        );
                        const nextM =
                          MONTHS[Math.min(Math.max(0, idx), MONTHS.length - 1)]
                            ?.number ?? 1;
                        if (nextM !== draftMonth) {
                          triggerSelectionHaptic();
                          updateDraft(draftYear, nextM, draftDay);
                        }
                      }}
                    >
                      {MONTHS.map((m) => {
                        const active = m.number === draftMonth;
                        return (
                          <Pressable
                            key={m.number}
                            onPress={() => {
                              triggerSelectionHaptic();
                              updateDraft(draftYear, m.number, draftDay);
                              monthScrollRef.current?.scrollTo({
                                y: (m.number - 1) * ITEM_HEIGHT,
                                animated: true,
                              });
                            }}
                            style={{ height: ITEM_HEIGHT }}
                            className="items-center justify-center"
                          >
                            <Text
                              className={
                                active
                                  ? "font-manrope-extrabold text-[16px] text-ink"
                                  : "font-manrope-medium text-[15px] text-ink-muted"
                              }
                            >
                              {m.full}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </ScrollView>
                  </View>

                  {/* YEAR WHEEL */}
                  <View style={{ width: 96, height: WHEEL_HEIGHT }}>
                    <ScrollView
                      ref={yearScrollRef}
                      showsVerticalScrollIndicator={false}
                      snapToInterval={ITEM_HEIGHT}
                      decelerationRate="fast"
                      nestedScrollEnabled
                      contentContainerStyle={{
                        paddingVertical: ITEM_HEIGHT * 2,
                      }}
                      onMomentumScrollEnd={(e) => {
                        const idx = Math.round(
                          e.nativeEvent.contentOffset.y / ITEM_HEIGHT
                        );
                        const nextY =
                          years[Math.min(Math.max(0, idx), years.length - 1)] ??
                          1998;
                        if (nextY !== draftYear) {
                          triggerSelectionHaptic();
                          updateDraft(nextY, draftMonth, draftDay);
                        }
                      }}
                    >
                      {years.map((y, idx) => {
                        const active = y === draftYear;
                        return (
                          <Pressable
                            key={y}
                            onPress={() => {
                              triggerSelectionHaptic();
                              updateDraft(y, draftMonth, draftDay);
                              yearScrollRef.current?.scrollTo({
                                y: idx * ITEM_HEIGHT,
                                animated: true,
                              });
                            }}
                            style={{ height: ITEM_HEIGHT }}
                            className="items-center justify-center"
                          >
                            <Text
                              className={
                                active
                                  ? "font-manrope-extrabold text-[17px] text-apricot"
                                  : "font-manrope-medium text-[15px] text-ink-muted"
                              }
                              style={{ fontVariant: ["tabular-nums"] }}
                            >
                              {y}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </ScrollView>
                  </View>
                </View>
              </View>
            ) : (
              /* CALENDAR GRID VIEW */
              <View className="mt-[16px] rounded-[20px] bg-surface-subtle p-[14px]">
                {/* Year & Month Navigator */}
                <View className="mb-[12px] flex-row items-center justify-between">
                  <View className="flex-row items-center gap-[6px]">
                    <IconButton
                      label="Previous year"
                      variant="elevated"
                      onPress={() => {
                        triggerSelectionHaptic();
                        updateDraft(Math.max(1930, draftYear - 1), draftMonth, draftDay);
                      }}
                    >
                      <ChevronLeftIcon size={16} color="#111113" />
                    </IconButton>
                    <Text
                      className="min-w-[54px] text-center font-manrope-extrabold text-[16px] text-ink"
                      style={{ fontVariant: ["tabular-nums"] }}
                    >
                      {draftYear}
                    </Text>
                    <IconButton
                      label="Next year"
                      variant="elevated"
                      onPress={() => {
                        triggerSelectionHaptic();
                        updateDraft(
                          Math.min(currentYear, draftYear + 1),
                          draftMonth,
                          draftDay
                        );
                      }}
                    >
                      <ChevronRightIcon color="#111113" />
                    </IconButton>
                  </View>

                  <View className="flex-row items-center gap-[6px]">
                    <IconButton
                      label="Previous month"
                      variant="elevated"
                      onPress={() => {
                        triggerSelectionHaptic();
                        if (draftMonth === 1) {
                          updateDraft(Math.max(1930, draftYear - 1), 12, draftDay);
                        } else {
                          updateDraft(draftYear, draftMonth - 1, draftDay);
                        }
                      }}
                    >
                      <ChevronLeftIcon size={16} color="#111113" />
                    </IconButton>
                    <Text className="min-w-[82px] text-center font-manrope-bold text-[15px] text-ink">
                      {MONTHS[draftMonth - 1]?.short}
                    </Text>
                    <IconButton
                      label="Next month"
                      variant="elevated"
                      onPress={() => {
                        triggerSelectionHaptic();
                        if (draftMonth === 12) {
                          updateDraft(Math.min(currentYear, draftYear + 1), 1, draftDay);
                        } else {
                          updateDraft(draftYear, draftMonth + 1, draftDay);
                        }
                      }}
                    >
                      <ChevronRightIcon color="#111113" />
                    </IconButton>
                  </View>
                </View>

                {/* Weekday Headers */}
                <View className="mb-[6px] flex-row">
                  {WEEKDAYS.map((wd) => (
                    <Text
                      key={wd}
                      className="flex-1 text-center font-manrope-bold text-[11px] text-ink-muted"
                    >
                      {wd}
                    </Text>
                  ))}
                </View>

                {/* Day Cells */}
                <View className="flex-row flex-wrap">
                  {calendarCells.map((cellDay, i) => {
                    const selected = cellDay !== null && cellDay === draftDay;
                    return (
                      <View
                        key={i}
                        style={{ width: "14.2857%" }}
                        className="items-center py-[3px]"
                      >
                        {cellDay !== null ? (
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={`Day ${cellDay}`}
                            onPress={() => {
                              triggerSelectionHaptic();
                              updateDraft(draftYear, draftMonth, cellDay);
                            }}
                            className="h-[36px] w-[36px] items-center justify-center rounded-full"
                            style={{
                              backgroundColor: selected ? "#18181B" : "transparent",
                            }}
                          >
                            <Text
                              className="font-manrope-bold text-[13px]"
                              style={{
                                color: selected ? "#FFFFFF" : "#111113",
                                fontVariant: ["tabular-nums"],
                              }}
                            >
                              {cellDay}
                            </Text>
                          </Pressable>
                        ) : (
                          <View className="h-[36px] w-[36px]" />
                        )}
                      </View>
                    );
                  })}
                </View>
              </View>
            )}

            <View className="mt-[20px]">
              <Button
                variant="primary"
                size="lg"
                fullWidth
                onPress={() => {
                  onChange(toIsoDate(draftYear, draftMonth, draftDay));
                  setOpen(false);
                }}
              >
                Confirm Date of Birth
              </Button>
            </View>
          </View>
        </View>
      </Modal>
    </>
  );
}
