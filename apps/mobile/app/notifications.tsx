import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Image,
  ScrollView,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { illustrations } from "../assets";
import { Badge } from "../components/ds/Badge";
import { Button } from "../components/ds/Button";
import { getHoveringTopBarScrollPadding, HoveringTopBar } from "../components/ds/HoveringTopBar";
import { IconButton } from "../components/ds/IconButton";
import { PressableScale } from "../components/ds/PressableScale";
import { BellIcon, ChevronLeftIcon } from "../components/ds/icons";
import { shadows } from "../components/ds/shadows";
import { apiRequest } from "../lib/apiClient";

interface NotificationItem {
  id: string;
  type: string;
  title: string;
  body: string;
  critical: boolean;
  data?: { bookingId?: string; gameId?: string };
  readAt: string | null;
  createdAt: string;
}

function formatRelativeTime(iso: string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return "Just now";
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return `${Math.floor(diffSec / 86400)}d ago`;
}

export default function NotificationsInboxScreen() {
  const insets = useSafeAreaInsets();
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ notifications?: NotificationItem[] }>("/v1/me/notifications");
      if (res.data?.notifications) {
        setItems(res.data.notifications);
      }
    } catch {
      // Keep cached items
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadNotifications();
    }, [loadNotifications])
  );

  const handleMarkAllRead = async () => {
    setItems((prev) => prev.map((n) => ({ ...n, readAt: n.readAt || new Date().toISOString() })));
    try {
      await apiRequest("/v1/me/notifications/read-all", { method: "POST" });
    } catch {}
  };

  const handleTapItem = async (item: NotificationItem) => {
    if (!item.readAt) {
      setItems((prev) =>
        prev.map((n) => (n.id === item.id ? { ...n, readAt: new Date().toISOString() } : n))
      );
      try {
        await apiRequest(`/v1/me/notifications/${item.id}/read`, { method: "POST" });
      } catch {}
    }
    if (item.data?.gameId) {
      router.push({ pathname: "/game/[id]" as any, params: { id: item.data.gameId } });
    } else if (item.data?.bookingId) {
      router.push({ pathname: "/booking/[id]" as any, params: { id: item.data.bookingId } });
    }
  };

  const unreadCount = items.filter((n) => !n.readAt).length;

  return (
    <View className="flex-1 bg-page">
      <HoveringTopBar horizontalPadding={20}>
        <View className="flex-row items-center justify-between gap-[12px]">
          <View className="flex-row items-center gap-[12px]">
            <IconButton label="Back" variant="elevated" onPress={() => router.back()}>
              <ChevronLeftIcon color="#111113" />
            </IconButton>
            <Text className="font-manrope-extrabold text-[22px] tracking-[-0.4px] text-ink">
              Notifications
            </Text>
          </View>
          {unreadCount > 0 && (
            <Button size="sm" variant="secondary" onPress={() => void handleMarkAllRead()}>
              Mark all read
            </Button>
          )}
        </View>
      </HoveringTopBar>

      <ScrollView
        className="flex-1"
        contentContainerStyle={{
          paddingTop: getHoveringTopBarScrollPadding(insets.top, 14),
          paddingHorizontal: 20,
          paddingBottom: 48,
        }}
      >
        <View className="mb-[16px] flex-row items-center justify-between">
        <Badge tone={unreadCount > 0 ? "apricot" : "neutral"}>
          {unreadCount} unread
        </Badge>
      </View>

      {loading ? (
        <View className="items-center py-[56px]">
          <ActivityIndicator size="large" color="#18181B" />
        </View>
      ) : items.length === 0 ? (
        <View
          className="items-center rounded-[24px] bg-surface-raised p-[32px]"
          style={{ boxShadow: shadows.card, borderCurve: "continuous" }}
        >
          <Image
            source={illustrations["empty-no-notifications"]}
            style={{ width: 140, height: 120 }}
            resizeMode="contain"
          />
          <Text className="mt-[12px] font-manrope-bold text-[17px] text-ink">
            All caught up
          </Text>
          <Text className="mt-[6px] text-center font-manrope text-[14px] leading-[20px] text-ink-secondary">
            Match invites, waitlist offers, and refunds appear here.
          </Text>
        </View>
      ) : (
        <View className="gap-[12px]">
          {items.map((item) => {
            const unread = !item.readAt;
            return (
              <PressableScale
                key={item.id}
                accessibilityRole="button"
                scaleTo={0.98}
                onPress={() => void handleTapItem(item)}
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
                      <BellIcon color={unread ? "#EA580C" : "#18181B"} size={18} />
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
                        {item.critical ? (
                          <Badge tone="danger">Urgent</Badge>
                        ) : (
                          <Text
                            className="font-manrope-semibold text-[12px]"
                            style={{
                              color: unread ? "#EA580C" : "#8E8E93",
                              fontVariant: ["tabular-nums"],
                            }}
                          >
                            {formatRelativeTime(item.createdAt)}
                          </Text>
                        )}
                      </View>
                      <Text className="mt-[4px] font-manrope text-[14px] leading-[20px] text-ink-secondary">
                        {item.body}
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
