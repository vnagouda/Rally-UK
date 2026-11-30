import { router, useLocalSearchParams } from "expo-router";
import { ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Badge } from "../../components/ds/Badge";
import { Button } from "../../components/ds/Button";
import { CourtBanner } from "../../components/ds/CourtBanner";
import { HoveringTopBar } from "../../components/ds/HoveringTopBar";
import { IconButton } from "../../components/ds/IconButton";
import { ChevronLeftIcon } from "../../components/ds/icons";
import { shadows } from "../../components/ds/shadows";
import { EVENTS, isFull } from "../../lib/eventsData";

export default function EventDetailScreen() {
  useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const event = EVENTS.find((e) => e.id === Number(id)) ?? EVENTS[0];
  const full = isFull(event);

  return (
    <View className="flex-1 bg-page">
      <HoveringTopBar overHero horizontalPadding={16}>
        <IconButton
          label="Back"
          variant="elevated"
          onPress={() => (router.canGoBack() ? router.back() : router.replace("/(main)/games"))}
        >
          <ChevronLeftIcon color="#111113" />
        </IconButton>
      </HoveringTopBar>

      <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
        <View className="bg-surface-raised">
          <CourtBanner variant="event" fadeToColor="#FFFFFF" height={210} badgeText={event.format} />
          <View className="px-[20px] pb-[20px] pt-[8px]">
            <Text className="font-manrope-extrabold text-[26px] leading-[32px] tracking-[-0.5px] text-ink">
              {event.name}
            </Text>
            <View className="mt-[10px] flex-row gap-[8px]">
              <Badge tone="obsidian">{event.sport}</Badge>
              <Badge tone="apricot">{event.format}</Badge>
            </View>
            <Text className="mt-[14px] font-manrope text-[15px] leading-[22px] text-ink-secondary">
              {event.description}
            </Text>
          </View>
        </View>

        <View className="px-[20px] pt-[20px]">
          <View
            className="gap-[10px] rounded-[24px] bg-surface-raised p-[16px]"
            style={{ borderCurve: "continuous", boxShadow: shadows.card }}
          >
            <View className="flex-row items-center justify-between rounded-[14px] bg-surface-subtle px-[14px] py-[12px]">
              <Text className="font-manrope-medium text-[13px] text-ink-secondary">Date</Text>
              <Text className="font-manrope-bold text-[13px] text-ink">
                {event.date}
              </Text>
            </View>
            <View className="flex-row items-center justify-between gap-[12px] rounded-[14px] bg-surface-subtle px-[14px] py-[12px]">
              <Text className="font-manrope-medium text-[13px] text-ink-secondary">Venue</Text>
              <Text className="flex-1 text-right font-manrope-bold text-[13px] text-ink">
                {event.venue}
              </Text>
            </View>
            <View className="flex-row items-center justify-between rounded-[14px] bg-surface-subtle px-[14px] py-[12px]">
              <Text className="font-manrope-medium text-[13px] text-ink-secondary">Entry fee</Text>
              <Text
                className="font-manrope-bold text-[14px] text-ink"
                style={{ fontVariant: ["tabular-nums"] }}
              >
                £{event.fee}
              </Text>
            </View>
          </View>

          <View className="mt-[24px]">
            <Button
              variant="primary"
              size="lg"
              fullWidth
              disabled={full}
              onPress={() =>
                router.push({ pathname: "/event-register/[id]", params: { id: String(event.id) } })
              }
            >
              {full ? "Entry full" : "Register"}
            </Button>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}
