import React, { useState } from "react";
import {
  View,
  Text,
  ScrollView,
} from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button } from "../../components/ds/Button";
import { getHoveringTopBarScrollPadding, HoveringTopBar } from "../../components/ds/HoveringTopBar";
import { IconButton } from "../../components/ds/IconButton";
import { PressableScale } from "../../components/ds/PressableScale";
import { ChevronLeftIcon } from "../../components/ds/icons";
import { shadows } from "../../components/ds/shadows";
import { apiRequest } from "../../lib/apiClient";
import { onboardingStore } from "../../lib/onboardingStore";
import { profileStore } from "../../lib/profileStore";

const SKILL_LEVELS = [
  { level: 1, name: "Complete Beginner", desc: "Just started playing, learning basic rules and strokes" },
  { level: 2, name: "Recreational", desc: "Rallies at relaxed pace, plays socially with friends" },
  { level: 3, name: "Improver", desc: "Consistent serve, understands basic court positioning" },
  { level: 4, name: "Intermediate", desc: "Consistent overhead clears, footwork, varied strokes" },
  { level: 5, name: "Upper Intermediate", desc: "Strong smash, drop shots, tactical match awareness" },
  { level: 6, name: "Advanced", desc: "Regular club match player or local league competitor" },
  { level: 7, name: "County / Pro", desc: "County or national tournament level competitor" },
];

const FORMATS = [
  { id: "singles", label: "Singles" },
  { id: "doubles", label: "Doubles" },
  { id: "both", label: "Both" },
] as const;

export default function LevelScreen() {
  const insets = useSafeAreaInsets();
  const [selectedLevel, setSelectedLevel] = useState<number>(4);
  const [selectedFormat, setSelectedFormat] = useState<"singles" | "doubles" | "both">("both");
  const [submitting, setSubmitting] = useState(false);

  const handleContinue = async () => {
    setSubmitting(true);
    try {
      const res = await apiRequest<{
        level?: number;
        selfLevel?: number;
        effectiveLevel?: number;
        preferredFormat?: "singles" | "doubles" | "both";
      }>("/v1/me/sports/badminton/level", {
        method: "PUT",
        body: JSON.stringify({
          level: selectedLevel,
          preferredFormat: selectedFormat,
        }),
      });

      const resolvedLevel = res.data?.selfLevel ?? res.data?.level ?? selectedLevel;
      const resolvedEffective = res.data?.effectiveLevel ?? resolvedLevel;

      onboardingStore.update({
        sportLevel: resolvedLevel,
        preferredFormat: selectedFormat,
      });

      profileStore.updateProfile({
        selfLevel: resolvedLevel,
        effectiveLevel: resolvedEffective,
        preferredFormat: selectedFormat,
      });

      router.push("/onboarding/permissions" as any);
    } catch {
      profileStore.updateProfile({
        selfLevel: selectedLevel,
        effectiveLevel: selectedLevel,
      });
      // Continue to permissions
      router.push("/onboarding/permissions" as any);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <View className="flex-1 bg-page">
      <HoveringTopBar horizontalPadding={20}>
        <View className="flex-row items-center justify-between">
          <IconButton label="Back" variant="elevated" onPress={() => router.back()}>
            <ChevronLeftIcon color="#111113" />
          </IconButton>
          <View className="rounded-pill bg-apricot-subtle px-[12px] py-[6px]">
            <Text
              className="font-manrope-bold text-[12px]"
              style={{ color: "#C83E12", fontVariant: ["tabular-nums"] }}
            >
              2 of 3
            </Text>
          </View>
        </View>
      </HoveringTopBar>

      <ScrollView
        className="flex-1"
        contentContainerStyle={{
          paddingHorizontal: 20,
          paddingTop: getHoveringTopBarScrollPadding(insets.top, 14),
          paddingBottom: 40,
        }}
      >
        <Text className="mb-[8px] font-manrope-extrabold text-[28px] leading-[36px] tracking-[-0.56px] text-ink">
        What's your skill level?
      </Text>
      <Text className="mb-[22px] font-manrope text-[15px] leading-[22px] text-ink-secondary">
        Choose the level that best describes your badminton. You can change this later.
      </Text>

      {/* Preferred format toggle */}
      <View className="mb-[22px]">
        <Text className="mb-[10px] font-manrope-semibold text-[13px] text-ink-secondary">
          Preferred format
        </Text>
        <View className="flex-row gap-[10px]">
          {FORMATS.map((f) => {
            const active = selectedFormat === f.id;
            return (
              <PressableScale
                key={f.id}
                onPress={() => setSelectedFormat(f.id)}
                scaleTo={0.97}
                className="flex-1"
                accessibilityState={{ selected: active }}
              >
                <View
                  className="items-center justify-center rounded-pill py-[11px]"
                  style={{
                    backgroundColor: active ? "#18181B" : "#FFFFFF",
                    boxShadow: active ? shadows.obsidianPress : shadows.pill,
                  }}
                >
                  <Text
                    className="font-manrope-bold text-[14px]"
                    style={{ color: active ? "#FFFFFF" : "#111113" }}
                  >
                    {f.label}
                  </Text>
                </View>
              </PressableScale>
            );
          })}
        </View>
      </View>

      {/* 7 Level Cards */}
      <View className="mb-[28px] gap-[12px]">
        {SKILL_LEVELS.map((item) => {
          const isSelected = selectedLevel === item.level;
          return (
            <PressableScale
              key={item.level}
              onPress={() => setSelectedLevel(item.level)}
              scaleTo={0.985}
              accessibilityState={{ selected: isSelected }}
            >
              <View
                className="rounded-[20px] p-[16px]"
                style={{
                  borderCurve: "continuous",
                  backgroundColor: isSelected ? "#FDE8DC" : "#FFFFFF",
                  boxShadow: shadows.card,
                }}
              >
                <View className="mb-[4px] flex-row items-center justify-between gap-[12px]">
                  <Text
                    className="flex-1 font-manrope-bold text-[16px]"
                    style={{ color: isSelected ? "#9A2E0D" : "#111113" }}
                  >
                    Level {item.level} — {item.name}
                  </Text>
                  <View
                    className="h-[22px] w-[22px] items-center justify-center rounded-full"
                    style={{
                      backgroundColor: isSelected ? "#EA580C" : "#EFEFF2",
                    }}
                  >
                    {isSelected ? (
                      <View className="h-[8px] w-[8px] rounded-full bg-white" />
                    ) : null}
                  </View>
                </View>
                <Text className="font-manrope text-[13px] leading-[19px] text-ink-secondary">
                  {item.desc}
                </Text>
              </View>
            </PressableScale>
          );
        })}
      </View>

      <Button variant="primary" size="lg" fullWidth disabled={submitting} onPress={handleContinue}>
        {submitting ? "Saving..." : "Continue"}
      </Button>
      </ScrollView>
    </View>
  );
}
