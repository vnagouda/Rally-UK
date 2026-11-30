import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useRef, useState } from "react";
import {
  ActivityIndicator,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Badge } from "../../../components/ds/Badge";
import { Button } from "../../../components/ds/Button";
import { getHoveringTopBarScrollPadding, HoveringTopBar } from "../../../components/ds/HoveringTopBar";
import { KeyboardAwareScroll, type ScrollViewInstance } from "../../../components/ds/KeyboardAwareScroll";
import { TopBarAvatar } from "../../../components/ds/TopBarAvatar";
import { AlertCircleIcon } from "../../../components/ds/icons";
import { shadows } from "../../../components/ds/shadows";
import { apiRequest } from "../../../lib/apiClient";

interface ChatMessageDto {
  id: string;
  senderUserId: string;
  senderDisplayName: string;
  body: string;
  createdAt: string;
}

export default function GameChatScreen() {
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const gameId = String(id || "gm_wrfc_open_1");

  const [messages, setMessages] = useState<ChatMessageDto[]>([]);
  const [isClosed, setIsClosed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const scrollRef = useRef<ScrollViewInstance | null>(null);

  const loadMessages = useCallback(async () => {
    setLoading(true);
    setErrorBanner(null);
    try {
      const res = await apiRequest<{
        messages?: ChatMessageDto[];
        isClosed?: boolean;
      }>(`/v1/games/${gameId}/messages`);
      if (res.error) {
        setErrorBanner(res.error.message);
      } else if (res.data?.messages) {
        setMessages(res.data.messages);
        setIsClosed(Boolean(res.data.isClosed));
      }
    } catch (e: any) {
      setErrorBanner(e.message || "Could not load messages.");
    } finally {
      setLoading(false);
    }
  }, [gameId]);

  useFocusEffect(
    useCallback(() => {
      void loadMessages();
    }, [loadMessages])
  );

  const handleSend = async () => {
    if (!draft.trim()) return;
    setSending(true);
    setErrorBanner(null);
    try {
      const res = await apiRequest<ChatMessageDto>(`/v1/games/${gameId}/messages`, {
        method: "POST",
        body: JSON.stringify({ body: draft.trim() }),
      });
      if (res.error) {
        setErrorBanner(res.error.message);
        return;
      }
      if (res.data) {
        setMessages((prev) => [...prev, res.data!]);
        setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 80);
      }
      setDraft("");
    } catch (e: any) {
      setErrorBanner(e.message || "Could not send message.");
    } finally {
      setSending(false);
    }
  };

  return (
    <KeyboardAwareScroll
      scrollRef={scrollRef}
      scrollToEndOnKeyboardShow
      header={
        <HoveringTopBar horizontalPadding={20}>
          <TopBarAvatar showBack />
        </HoveringTopBar>
      }
      contentContainerStyle={{
        paddingTop: getHoveringTopBarScrollPadding(insets.top, 14),
        paddingHorizontal: 20,
        paddingBottom: 24,
      }}
      footer={
        !isClosed ? (
          <View className="border-t border-neutral-200 bg-surface-raised p-[14px] flex-row items-center gap-[8px]">
            <TextInput
              value={draft}
              onChangeText={(t) => {
                setDraft(t);
                if (errorBanner) setErrorBanner(null);
              }}
              onSubmitEditing={() => void handleSend()}
              returnKeyType="send"
              maxLength={500}
              placeholder="Coordinate shuttles or court number..."
              className="flex-1 rounded-xl border border-neutral-200 bg-page px-[12px] py-[10px] font-manrope text-[13px] text-neutral-800"
            />
            <Button
              size="sm"
              variant="accent"
              disabled={sending || !draft.trim()}
              onPress={() => void handleSend()}
            >
              Send
            </Button>
          </View>
        ) : undefined
      }
    >
      <View className="flex-row items-center justify-between">
        <Text className="font-manrope-bold text-[22px] text-neutral-800">
          Game Message Board
        </Text>
        <Badge tone={isClosed ? "neutral" : "primary"}>
          {isClosed ? "Closed" : "Open"}
        </Badge>
      </View>

      <View className="mt-[12px] flex-row items-start gap-[8px] rounded-xl bg-surface-sunken p-[10px]">
        <AlertCircleIcon size={15} color="#3f6d63" />
        <Text className="flex-1 font-manrope text-[11px] leading-[16px] text-neutral-600">
          Confirmed participants only (500 chars max). Phone numbers, emails &amp; links are blocked for player safety. Closes 24h after game end.
        </Text>
      </View>

      {errorBanner && (
        <View className="mt-[12px] rounded-xl bg-red-50 border border-red-200 p-[12px]">
          <Text className="font-manrope-semibold text-[13px] text-red-800">
            {errorBanner}
          </Text>
        </View>
      )}

      {loading ? (
        <View className="py-[48px] items-center">
          <ActivityIndicator size="large" color="#3f6d63" />
        </View>
      ) : messages.length === 0 ? (
        <Text className="mt-[28px] text-center font-manrope text-[13px] text-neutral-500">
          No messages yet. Say hello to your court partners!
        </Text>
      ) : (
        <View className="mt-[16px] gap-[10px]">
          {messages.map((m) => (
            <View
              key={m.id}
              className="rounded-xl bg-surface-raised p-[12px]"
              style={{ boxShadow: shadows.card }}
            >
              <Text className="font-manrope-bold text-[12px] text-primary">
                {m.senderDisplayName}
              </Text>
              <Text className="mt-[4px] font-manrope text-[14px] text-neutral-800">
                {m.body}
              </Text>
            </View>
          ))}
        </View>
      )}
    </KeyboardAwareScroll>
  );
}
