import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "../../components/ds/Button";
import { Chip } from "../../components/ds/Chip";
import { getHoveringTopBarScrollPadding, HoveringTopBar } from "../../components/ds/HoveringTopBar";
import { IconButton } from "../../components/ds/IconButton";
import { CheckIcon, ChevronLeftIcon } from "../../components/ds/icons";
import { shadows } from "../../components/ds/shadows";
import { EVENTS } from "../../lib/eventsData";

const PAYMENT_METHODS = [
  { id: "card", label: "Card" },
  { id: "apple", label: "Apple Pay" },
  { id: "google", label: "Google Pay" },
] as const;

type PaymentMethod = (typeof PAYMENT_METHODS)[number]["id"];

export default function EventRegisterScreen() {
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const event = EVENTS.find((e) => e.id === Number(id)) ?? EVENTS[0];
  const [method, setMethod] = useState<PaymentMethod>("card");
  const [paid, setPaid] = useState(false);

  if (paid) {
    return (
      <View className="flex-1 bg-page px-[24px]" style={{ paddingTop: Math.max(insets.top + 14, 52) }}>
        <View className="items-center pt-[72px]">
          <View className="mb-[18px] h-[64px] w-[64px] items-center justify-center rounded-pill bg-emerald-subtle">
            <CheckIcon color="#16A34A" size={28} />
          </View>
          <Text className="font-manrope-extrabold text-[26px] tracking-[-0.5px] text-ink">
            You're registered
          </Text>
          <Text className="mt-[8px] text-center font-manrope text-[15px] text-ink-secondary">
            {event.name} · {event.date}
          </Text>
          <View className="mt-[28px] w-full">
            <Button variant="primary" size="lg" fullWidth onPress={() => router.dismissAll()}>
              Done
            </Button>
          </View>
        </View>
      </View>
    );
  }

  return (
    <View className="flex-1 bg-page">
      <HoveringTopBar horizontalPadding={20}>
        <IconButton label="Back" variant="elevated" onPress={() => router.back()}>
          <ChevronLeftIcon color="#111113" />
        </IconButton>
      </HoveringTopBar>

      <ScrollView
        className="flex-1"
        contentContainerStyle={{
          paddingTop: getHoveringTopBarScrollPadding(insets.top, 14),
          paddingHorizontal: 20,
          paddingBottom: 40,
        }}
      >
        <Text className="mb-[18px] font-manrope-extrabold text-[28px] leading-[36px] tracking-[-0.56px] text-ink">
          Confirm entry
        </Text>

      <View
        className="rounded-[24px] bg-surface-raised p-[18px]"
        style={{ borderCurve: "continuous", boxShadow: shadows.card }}
      >
        <Text className="font-manrope-bold text-[16px] text-ink">{event.name}</Text>
        <Text className="mt-[4px] font-manrope text-[13px] text-ink-secondary">
          {event.date} · {event.venue}
        </Text>
        <View className="mt-[14px] flex-row items-center justify-between rounded-[14px] bg-surface-subtle px-[14px] py-[12px]">
          <Text className="font-manrope-medium text-[14px] text-ink-secondary">Entry fee</Text>
          <Text
            className="font-manrope-bold text-[16px] text-ink"
            style={{ fontVariant: ["tabular-nums"] }}
          >
            £{event.fee}
          </Text>
        </View>
      </View>

      <Text className="mb-[10px] mt-[24px] font-manrope-bold text-[15px] text-ink">
        Payment method
      </Text>
      <View className="flex-row flex-wrap gap-[8px]">
        {PAYMENT_METHODS.map((m) => (
          <Chip key={m.id} selected={method === m.id} onPress={() => setMethod(m.id)}>
            {m.label}
          </Chip>
        ))}
      </View>

      <View className="mt-[28px]">
        <Button variant="primary" size="lg" fullWidth onPress={() => setPaid(true)}>
          Pay £{event.fee}
        </Button>
      </View>
      </ScrollView>
    </View>
  );
}
