import { router, useFocusEffect } from "expo-router";
import { type ComponentRef, useCallback, useRef, useState } from "react";
import { Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Badge } from "../components/ds/Badge";
import { Button } from "../components/ds/Button";
import { getHoveringTopBarScrollPadding, HoveringTopBar } from "../components/ds/HoveringTopBar";
import { IconButton } from "../components/ds/IconButton";
import { KeyboardAwareScroll, triggerKeyboardScrollIntoView } from "../components/ds/KeyboardAwareScroll";
import { ChevronLeftIcon } from "../components/ds/icons";
import { shadows } from "../components/ds/shadows";
import { apiRequest } from "../lib/apiClient";

interface TicketItem {
  id: string;
  subject: string;
  body: string;
  status: string;
  createdAt: string;
}

type FocusField = "subject" | "bookingId" | "body" | null;

export default function SupportScreen() {
  const insets = useSafeAreaInsets();
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [bookingId, setBookingId] = useState("");
  const [focusedField, setFocusedField] = useState<FocusField>(null);
  const [submitting, setSubmitting] = useState(false);
  const [tickets, setTickets] = useState<TicketItem[]>([]);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const bookingIdRef = useRef<ComponentRef<typeof TextInput> | null>(null);
  const detailsRef = useRef<ComponentRef<typeof TextInput> | null>(null);

  const loadTickets = useCallback(async () => {
    try {
      const res = await apiRequest<{ tickets?: TicketItem[] }>("/v1/me/tickets");
      if (res.data?.tickets) {
        setTickets(res.data.tickets);
      }
    } catch {}
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadTickets();
    }, [loadTickets])
  );

  const handleSubmit = async () => {
    if (!subject.trim() || !body.trim()) {
      setFeedback({ type: "error", text: "Please enter a subject and details." });
      return;
    }
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await apiRequest<TicketItem>("/v1/support/tickets", {
        method: "POST",
        body: JSON.stringify({
          subject: subject.trim(),
          body: body.trim(),
          bookingId: bookingId.trim() || undefined,
        }),
      });
      if (res.error) {
        setFeedback({ type: "error", text: res.error.message });
        return;
      }
      setSubject("");
      setBody("");
      setBookingId("");
      await loadTickets();
      setFeedback({
        type: "success",
        text: "Support ticket logged! Our UK support team will respond within 48 hours.",
      });
    } catch (e: any) {
      setFeedback({ type: "error", text: e.message || "Could not submit ticket." });
    } finally {
      setSubmitting(false);
    }
  };

  const getInputBoxStyle = (field: FocusField) => ({
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    borderCurve: "continuous" as const,
    boxShadow: focusedField === field ? `${shadows.focusRing}, ${shadows.pill}` : shadows.pill,
  });

  return (
    <KeyboardAwareScroll
      header={
        <HoveringTopBar horizontalPadding={20}>
          <View className="flex-row items-center gap-[12px]">
            <IconButton label="Back" variant="elevated" onPress={() => router.back()}>
              <ChevronLeftIcon color="#111113" />
            </IconButton>
            <Text className="font-manrope-extrabold text-[22px] tracking-[-0.4px] text-ink">
              Help &amp; Support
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
        48h response SLA. Adding an optional booking reference attaches full court and payment context automatically.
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

      <View className="mt-[22px] gap-[16px]">
        <View>
          <Text className="mb-[6px] font-manrope-semibold text-[13px] text-ink-secondary">
            Subject
          </Text>
          <View style={getInputBoxStyle("subject")}>
            <TextInput
              value={subject}
              onChangeText={setSubject}
              placeholder="e.g. Question about court entry PIN or refund"
              placeholderTextColor="#8E8E93"
              returnKeyType="next"
              blurOnSubmit={false}
              onFocus={() => setFocusedField("subject")}
              onBlur={() => setFocusedField((prev) => (prev === "subject" ? null : prev))}
              onSubmitEditing={() => bookingIdRef.current?.focus()}
              className="px-[14px] py-[13px] font-manrope text-[15px] text-ink"
            />
          </View>
        </View>

        <View>
          <Text className="mb-[6px] font-manrope-semibold text-[13px] text-ink-secondary">
            Booking Reference (Optional)
          </Text>
          <View style={getInputBoxStyle("bookingId")}>
            <TextInput
              ref={bookingIdRef}
              value={bookingId}
              onChangeText={setBookingId}
              placeholder="Optional booking reference"
              placeholderTextColor="#8E8E93"
              returnKeyType="next"
              blurOnSubmit={false}
              onFocus={() => setFocusedField("bookingId")}
              onBlur={() => setFocusedField((prev) => (prev === "bookingId" ? null : prev))}
              onSubmitEditing={() => detailsRef.current?.focus()}
              className="px-[14px] py-[13px] font-manrope text-[15px] text-ink"
            />
          </View>
        </View>

        <View>
          <Text className="mb-[6px] font-manrope-semibold text-[13px] text-ink-secondary">
            Details
          </Text>
          <View style={getInputBoxStyle("body")}>
            <TextInput
              ref={detailsRef}
              value={body}
              onChangeText={setBody}
              onFocus={() => {
                setFocusedField("body");
                triggerKeyboardScrollIntoView();
              }}
              onBlur={() => setFocusedField((prev) => (prev === "body" ? null : prev))}
              multiline
              numberOfLines={5}
              placeholder="Tell us how we can help..."
              placeholderTextColor="#8E8E93"
              className="p-[14px] font-manrope text-[15px] leading-[22px] text-ink"
              style={{ minHeight: 128, textAlignVertical: "top" }}
            />
          </View>
        </View>
      </View>

      <View className="mt-[26px]">
        <Button
          size="lg"
          variant="primary"
          fullWidth
          disabled={submitting}
          onPress={() => void handleSubmit()}
        >
          {submitting ? "Sending..." : "Submit Support Ticket"}
        </Button>
      </View>

      {tickets.length > 0 && (
        <View className="mt-[28px] gap-[12px]">
          <Text
            className="font-manrope-bold text-[16px] text-ink"
            style={{ fontVariant: ["tabular-nums"] }}
          >
            Your Support Tickets ({tickets.length})
          </Text>
          {tickets.map((t) => (
            <View
              key={t.id}
              className="rounded-[20px] bg-surface-raised p-[16px]"
              style={{ boxShadow: shadows.card, borderCurve: "continuous" }}
            >
              <View className="flex-row items-center justify-between gap-[8px]">
                <Text className="flex-1 font-manrope-bold text-[15px] text-ink">
                  {t.subject}
                </Text>
                <Badge tone={t.status === "resolved" ? "emerald" : "apricot"}>
                  {t.status}
                </Badge>
              </View>
              <Text className="mt-[6px] font-manrope text-[13px] leading-[19px] text-ink-secondary">
                {t.body}
              </Text>
            </View>
          ))}
        </View>
      )}
    </KeyboardAwareScroll>
  );
}
