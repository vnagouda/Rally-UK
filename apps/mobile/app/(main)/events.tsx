import { router } from "expo-router";
import { useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Badge } from "../../components/ds/Badge";
import { Chip } from "../../components/ds/Chip";
import { CourtBanner } from "../../components/ds/CourtBanner";
import { PressableScale } from "../../components/ds/PressableScale";
import { shadows } from "../../components/ds/shadows";
import { EVENTS, eventSpotsLabel, isFull } from "../../lib/eventsData";

const FILTERS = ["All", "Knockout", "League", "Social"] as const;

export default function EventsScreen() {
  const insets = useSafeAreaInsets();
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>("All");
  const filtered = filter === "All" ? EVENTS : EVENTS.filter((e) => e.format === filter);

  return (
    <ScrollView
      className="flex-1 bg-page"
      contentContainerStyle={{ paddingTop: Math.max(insets.top + 14, 52), paddingHorizontal: 20, paddingBottom: 40 }}
    >
      <Text className="mb-[16px] font-manrope-extrabold text-[30px] leading-[36px] tracking-[-0.6px] text-ink">
        Local tournaments
      </Text>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        className="mb-[18px]"
        contentContainerStyle={{ gap: 8, paddingVertical: 4 }}
      >
        {FILTERS.map((f) => (
          <Chip key={f} selected={filter === f} onPress={() => setFilter(f)}>
            {f}
          </Chip>
        ))}
      </ScrollView>

      <View className="gap-[14px]">
        {filtered.map((e) => (
          <PressableScale
            key={e.id}
            scaleTo={0.98}
            accessibilityRole="button"
            onPress={() => router.push({ pathname: "/event/[id]", params: { id: String(e.id) } })}
          >
            <View
              className="overflow-hidden rounded-[24px] bg-surface-raised"
              style={{ borderCurve: "continuous", boxShadow: shadows.card }}
            >
              <CourtBanner
                variant="event"
                fadeToColor="#FFFFFF"
                height={124}
                badgeText={e.format}
              />
              <View className="px-[16px] pb-[16px] pt-[6px]">
                <View className="flex-row items-start justify-between gap-[10px]">
                  <Text className="flex-1 font-manrope-bold text-[16px] leading-[22px] text-ink">
                    {e.name}
                  </Text>
                  <Badge tone={isFull(e) ? "neutral" : "apricot"}>{eventSpotsLabel(e)}</Badge>
                </View>
                <Text className="mt-[4px] font-manrope text-[13px] text-ink-secondary">
                  {e.sport} · {e.date}
                </Text>
                <View className="mt-[12px] flex-row items-center justify-between rounded-[14px] bg-surface-subtle px-[12px] py-[10px]">
                  <Text className="font-manrope-medium text-[13px] text-ink-secondary">
                    Entry fee
                  </Text>
                  <Text
                    className="font-manrope-bold text-[15px] text-ink"
                    style={{ fontVariant: ["tabular-nums"] }}
                  >
                    £{e.fee}
                  </Text>
                </View>
              </View>
            </View>
          </PressableScale>
        ))}
      </View>
    </ScrollView>
  );
}
