import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "../components/ds/Button";
import { Chip } from "../components/ds/Chip";
import { getHoveringTopBarScrollPadding, HoveringTopBar } from "../components/ds/HoveringTopBar";
import { IconButton } from "../components/ds/IconButton";
import { KeyboardAwareScroll, triggerKeyboardScrollIntoView } from "../components/ds/KeyboardAwareScroll";
import { AlertCircleIcon, ChevronLeftIcon } from "../components/ds/icons";
import { shadows } from "../components/ds/shadows";
import { apiRequest } from "../lib/apiClient";

const REPORT_CATEGORIES = [
  { id: "no_show", label: "Repeated no-show / walk-out" },
  { id: "abuse", label: "Verbal abuse or unsporting behaviour" },
  { id: "harassment", label: "Harassment or unwelcome contact" },
  { id: "underage_or_safeguarding", label: "Underage or safeguarding concern (Urgent)" },
  { id: "fake_profile", label: "Fake profile or skill misrepresentation" },
  { id: "other", label: "Other issue" },
] as const;

export default function ReportUserScreen() {
  const insets = useSafeAreaInsets();
  const { userId, displayName, gameId } = useLocalSearchParams<{
    userId?: string;
    displayName?: string;
    gameId?: string;
  }>();

  const [category, setCategory] = useState<string>("abuse");
  const [text, setText] = useState("");
  const [detailsFocused, setDetailsFocused] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const handleSubmit = async () => {
    if (text.trim().length < 5) {
      setFeedback({ type: "error", text: "Please provide a brief description of what happened." });
      return;
    }
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await apiRequest("/v1/reports", {
        method: "POST",
        body: JSON.stringify({
          userId: userId || "usr_player_3",
          gameId: gameId || undefined,
          category,
          text: text.trim(),
        }),
      });
      if (res.error) {
        setFeedback({ type: "error", text: res.error.message });
        return;
      }
      setFeedback({
        type: "success",
        text:
          category === "underage_or_safeguarding"
            ? "Report received — an immediate priority safeguarding alert has been dispatched to our safety team."
            : "Report received. Our moderation team will review it promptly.",
      });
      setTimeout(() => router.back(), 1000);
    } catch (e: any) {
      setFeedback({ type: "error", text: e.message || "Could not submit report." });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <KeyboardAwareScroll
      header={
        <HoveringTopBar horizontalPadding={20}>
          <View className="flex-row items-center gap-[12px]">
            <IconButton label="Back" variant="elevated" onPress={() => router.back()}>
              <ChevronLeftIcon color="#111113" />
            </IconButton>
            <Text
              className="flex-1 font-manrope-extrabold text-[22px] tracking-[-0.4px] text-ink"
              numberOfLines={1}
            >
              Report {displayName || "player"}
            </Text>
          </View>
        </HoveringTopBar>
      }
      contentContainerStyle={{
        paddingTop: getHoveringTopBarScrollPadding(insets.top, 14),
        paddingHorizontal: 20,
        paddingBottom: 48,
      }}
    >
      <Text className="font-manrope text-[14px] leading-[20px] text-ink-secondary">
        Reports are confidential and immediately place peer ratings between you on hold.
      </Text>

      {feedback && (
        <View
          className="mt-[14px] rounded-[16px] p-[14px]"
          style={{
            borderCurve: "continuous",
            backgroundColor: feedback.type === "error" ? "#FEE2E2" : "#DCFCE7",
          }}
        >
          <Text
            className="font-manrope-semibold text-[13px] leading-[18px]"
            style={{ color: feedback.type === "error" ? "#991B1B" : "#15803D" }}
          >
            {feedback.text}
          </Text>
        </View>
      )}

      {/* Warm Apricot Safeguarding Banner */}
      <View
        className="mt-[16px] flex-row items-start gap-[10px] rounded-[18px] p-[14px]"
        style={{ backgroundColor: "#FDE8DC", borderCurve: "continuous" }}
      >
        <AlertCircleIcon size={18} color="#EA580C" />
        <Text className="flex-1 font-manrope-semibold text-[13px] leading-[18px] text-[#9A2E0D]">
          {category === "underage_or_safeguarding"
            ? "Priority Safeguarding Alert: Underage and safeguarding reports immediately notify Platform Administration via SMS and email."
            : "18+ Safeguarding Protection: Select 'Underage or safeguarding concern' below to trigger immediate safety escalation."}
        </Text>
      </View>

      <Text className="mt-[20px] mb-[10px] font-manrope-bold text-[14px] text-ink">
        Reason for report
      </Text>
      <View className="flex-row flex-wrap gap-[8px]">
        {REPORT_CATEGORIES.map((c) => (
          <Chip key={c.id} selected={category === c.id} onPress={() => setCategory(c.id)}>
            {c.label}
          </Chip>
        ))}
      </View>

      <Text className="mt-[20px] mb-[8px] font-manrope-bold text-[14px] text-ink">
        What happened?
      </Text>
      <View
        className="bg-surface-raised"
        style={{
          borderRadius: 18,
          borderCurve: "continuous",
          boxShadow: detailsFocused ? `${shadows.focusRing}, ${shadows.pill}` : shadows.pill,
        }}
      >
        <TextInput
          value={text}
          onChangeText={setText}
          onFocus={() => {
            setDetailsFocused(true);
            triggerKeyboardScrollIntoView();
          }}
          onBlur={() => setDetailsFocused(false)}
          multiline
          numberOfLines={5}
          placeholder="Describe dates, court details, or behaviour for our moderation team..."
          placeholderTextColor="#8E8E93"
          className="p-[16px] font-manrope text-[15px] leading-[22px] text-ink"
          style={{
            minHeight: 132,
            textAlignVertical: "top",
          }}
        />
      </View>

      <View className="mt-[26px]">
        <Button
          size="lg"
          variant="primary"
          fullWidth
          disabled={submitting}
          onPress={() => void handleSubmit()}
        >
          {submitting ? "Sending report..." : "Submit Confidential Report"}
        </Button>
      </View>
    </KeyboardAwareScroll>
  );
}
