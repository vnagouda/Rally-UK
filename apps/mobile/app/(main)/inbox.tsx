import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { ActivityIndicator, Image, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { illustrations } from "../../assets";
import { Badge } from "../../components/ds/Badge";
import { Chip } from "../../components/ds/Chip";
import { getHoveringTopBarScrollPadding, HoveringTopBar } from "../../components/ds/HoveringTopBar";
import { PressableScale } from "../../components/ds/PressableScale";
import { TopBarAvatar } from "../../components/ds/TopBarAvatar";
import { CalendarIcon, TrophyIcon, UsersIcon } from "../../components/ds/icons";
import { shadows } from "../../components/ds/shadows";
import { apiRequest } from "../../lib/apiClient";

interface ApiNotification {
  id: string;
  type: string;
  title: string;
  body: string;
  critical?: boolean;
  data?: { bookingId?: string; gameId?: string };
  readAt: string | null;
  createdAt: string;
}

interface InboxMessage {
  id: string;
  category: "booking" | "game" | "club";
  title: string;
  description: string;
  timeAgo: string;
  read: boolean;
  data?: { bookingId?: string; gameId?: string };
}

function classifyType(type: string): "booking" | "game" | "club" {
  if (type.includes("booking")) return "booking";
  if (type.includes("game") || type.includes("spot") || type.includes("join") || type.includes("player") || type.includes("chat")) {
    return "game";
  }
  return "club";
}

function formatRelativeTime(iso: string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return "Just now";
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return `${Math.floor(diffSec / 86400)}d ago`;
}

export default function InboxScreen() {
  const insets = useSafeAreaInsets();
  const [activeTab, setActiveTab] = useState<"all" | "booking" | "game" | "club">("all");
  const [messages, setMessages] = useState<InboxMessage[]>([]);
  const [loading, setLoading] = useState(true);

  const loadInbox = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ notifications?: ApiNotification[] }>("/v1/me/notifications");
      if (res.data?.notifications) {
        setMessages(
          res.data.notifications.map((n) => ({
            id: n.id,
            category: classifyType(n.type),
            title: n.title,
            description: n.body,
            timeAgo: formatRelativeTime(n.createdAt),
            read: Boolean(n.readAt),
            data: n.data,
          }))
        );
      }
    } catch {
      // Keep existing state
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadInbox();
    }, [loadInbox])
  );

  const filtered = messages.filter((m) => {
    if (activeTab === "all") return true;
    return m.category === activeTab;
  });

  const unreadCount = messages.filter((m) => !m.read).length;

  const handleOpenItem = async (item: InboxMessage) => {
    if (!item.read) {
      setMessages((prev) =>
        prev.map((m) => (m.id === item.id ? { ...m, read: true } : m))
      );
      void apiRequest(`/v1/me/notifications/${item.id}/read`, { method: "POST" });
    }
    if (item.data?.gameId) {
      router.push({ pathname: "/game/[id]" as any, params: { id: item.data.gameId } });
    } else if (item.data?.bookingId) {
      router.push({ pathname: "/booking/[id]" as any, params: { id: item.data.bookingId } });
    }
  };

  const markAllAsRead = async () => {
    setMessages((prev) => prev.map((m) => ({ ...m, read: true })));
    void apiRequest("/v1/me/notifications/read-all", { method: "POST" });
  };

  return (
    <View className="flex-1 bg-page">
      {/* Hovering Top App Bar */}
      <HoveringTopBar horizontalPadding={20}>
        <TopBarAvatar title="Inbox" showInboxBell unreadCount={unreadCount} />
      </HoveringTopBar>

      <ScrollView
        className="flex-1"
        contentContainerStyle={{
          paddingTop: getHoveringTopBarScrollPadding(insets.top, 14),
          paddingHorizontal: 20,
          paddingBottom: 40,
        }}
      >
        {unreadCount > 0 && (
        <View className="mb-[16px] flex-row items-center justify-between">
          <Badge tone="apricot">{unreadCount} unread</Badge>
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel="Mark all read"
            onPress={() => void markAllAsRead()}
            hitSlop={8}
          >
            <View
              className="rounded-pill bg-surface-raised px-[14px] py-[7px]"
              style={{ boxShadow: shadows.pill }}
            >
              <Text className="font-manrope-semibold text-[12px] text-apricot">
                Mark all read
              </Text>
            </View>
          </PressableScale>
        </View>
      )}

      {/* Filter Pills */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        className="mb-[20px]"
        contentContainerStyle={{ gap: 8 }}
      >
        {(
          [
            { id: "all", label: "All" },
            { id: "booking", label: "Bookings" },
            { id: "game", label: "Games" },
            { id: "club", label: "Club" },
          ] as const
        ).map((tab) => (
          <Chip
            key={tab.id}
            selected={activeTab === tab.id}
            onPress={() => setActiveTab(tab.id)}
          >
            {tab.label}
          </Chip>
        ))}
      </ScrollView>

      {loading ? (
        <View className="items-center py-[56px]">
          <ActivityIndicator size="large" color="#18181B" />
        </View>
      ) : filtered.length === 0 ? (
        <View
          className="items-center justify-center rounded-[24px] bg-surface-raised p-[32px]"
          style={{ boxShadow: shadows.card, borderCurve: "continuous" }}
        >
          <Image
            source={illustrations["empty-no-notifications"]}
            style={{ width: 130, height: 110 }}
            resizeMode="contain"
          />
          <Text className="mt-[12px] font-manrope-bold text-[17px] text-ink">
            You're all caught up
          </Text>
          <Text className="mt-[6px] text-center font-manrope text-[14px] leading-[20px] text-ink-secondary">
            Booking confirmations, game joins, chat updates, and club notices appear here live.
          </Text>
        </View>
      ) : (
        <View className="gap-[12px]">
          {filtered.map((item) => {
            const unread = !item.read;
            const iconColor = unread ? "#EA580C" : "#18181B";
            return (
              <PressableScale
                key={item.id}
                accessibilityRole="button"
                scaleTo={0.98}
                onPress={() => void handleOpenItem(item)}
              >
                <View
                  className="rounded-[20px] bg-surface-raised p-[16px]"
                  style={{ boxShadow: shadows.card, borderCurve: "continuous" }}
                >
                  <View className="flex-row items-start gap-[12px]">
                    <View
                      className="h-[38px] w-[38px] items-center justify-center rounded-full"
                      style={{
                        backgroundColor: unread ? "#FDE8DC" : "#F8F8FA",
                      }}
                    >
                      {item.category === "booking" && <CalendarIcon color={iconColor} size={18} />}
                      {item.category === "game" && <UsersIcon color={iconColor} size={18} />}
                      {item.category === "club" && <TrophyIcon color={iconColor} size={18} />}
                    </View>

                    <View className="flex-1">
                      <View className="flex-row items-center justify-between gap-[8px]">
                        <View className="flex-1 flex-row items-center gap-[6px]">
                          {unread && (
                            <View className="h-[8px] w-[8px] rounded-full bg-apricot" />
                          )}
                          <Text
                            className="flex-1 font-manrope-bold text-[15px] leading-[20px] text-ink"
                            numberOfLines={2}
                          >
                            {item.title}
                          </Text>
                        </View>
                        <Text
                          className="font-manrope-semibold text-[12px]"
                          style={{
                            color: unread ? "#EA580C" : "#8E8E93",
                            fontVariant: ["tabular-nums"],
                          }}
                        >
                          {item.timeAgo}
                        </Text>
                      </View>
                      <Text className="mt-[4px] font-manrope text-[14px] leading-[20px] text-ink-secondary">
                        {item.description}
                      </Text>
                    </View>
                  </View>
                </View>
              </PressableScale>
            );
          })}
        </View>
      )}
      </ScrollView>
    </View>
  );
}
