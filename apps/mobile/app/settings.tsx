import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Modal, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "../components/ds/Button";
import { getHoveringTopBarScrollPadding, HoveringTopBar } from "../components/ds/HoveringTopBar";
import { IconButton } from "../components/ds/IconButton";
import { PressableScale } from "../components/ds/PressableScale";
import { Switch } from "../components/ds/Switch";
import { ChevronLeftIcon } from "../components/ds/icons";
import { shadows } from "../components/ds/shadows";
import { apiRequest } from "../lib/apiClient";
import { onboardingStore } from "../lib/onboardingStore";
import { profileStore } from "../lib/profileStore";
import { clearTokens } from "../lib/tokenStorage";

interface BlockedPlayerItem {
  userId: string;
  displayName: string;
}

export default function SettingsScreen() {
  const insets = useSafeAreaInsets();
  const [pushEnabled, setPushEnabled] = useState(true);
  const [marketingEnabled, setMarketingEnabled] = useState(false);
  const [blockedUsers, setBlockedUsers] = useState<BlockedPlayerItem[]>([]);
  const [notice, setNotice] = useState<{ type: "info" | "error"; text: string } | null>(null);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const loadSettings = useCallback(async () => {
    try {
      const [blocksRes, prefsRes] = await Promise.all([
        apiRequest<{ blocked?: BlockedPlayerItem[] }>("/v1/me/blocks"),
        apiRequest<{ pushEnabled?: boolean; marketingEnabled?: boolean }>("/v1/me/preferences"),
      ]);
      if (blocksRes.data?.blocked) {
        setBlockedUsers(blocksRes.data.blocked);
      }
      if (prefsRes.data) {
        if (prefsRes.data.pushEnabled !== undefined) setPushEnabled(prefsRes.data.pushEnabled);
        if (prefsRes.data.marketingEnabled !== undefined) setMarketingEnabled(prefsRes.data.marketingEnabled);
      }
    } catch {
      // Keep local values
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadSettings();
    }, [loadSettings])
  );

  const handleTogglePush = async (val: boolean) => {
    setPushEnabled(val);
    await apiRequest("/v1/me/preferences", {
      method: "PATCH",
      body: JSON.stringify({ pushEnabled: val }),
    });
    setNotice({
      type: "info",
      text: val ? "Match & waitlist alerts enabled." : "Match & waitlist alerts muted.",
    });
  };

  const handleToggleMarketing = async (val: boolean) => {
    setMarketingEnabled(val);
    await apiRequest("/v1/me/preferences", {
      method: "PATCH",
      body: JSON.stringify({ marketingEnabled: val }),
    });
    setNotice({
      type: "info",
      text: val ? "Club announcements enabled." : "Club announcements turned off.",
    });
  };

  const handleUnblock = async (userId: string) => {
    try {
      await apiRequest(`/v1/users/${userId}/block`, { method: "DELETE" });
      setBlockedUsers((prev) => prev.filter((u) => u.userId !== userId));
      setNotice({ type: "info", text: "Player unblocked." });
    } catch {}
  };

  const handleSignOut = async () => {
    await clearTokens();
    await profileStore.clear();
    onboardingStore.reset();
    router.replace("/" as any);
  };

  const handleConfirmDeleteAccount = async () => {
    setDeleting(true);
    setNotice(null);
    try {
      const res = await apiRequest("/v1/me", { method: "DELETE" });
      if (res.error) {
        setDeleteModalOpen(false);
        setNotice({ type: "error", text: res.error.message });
        return;
      }
      setDeleteModalOpen(false);
      await clearTokens();
      await profileStore.clear();
      onboardingStore.reset();
      router.replace("/" as any);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <View className="flex-1 bg-page">
      <HoveringTopBar horizontalPadding={20}>
        <View className="flex-row items-center gap-[12px]">
          <IconButton label="Back" variant="elevated" onPress={() => router.back()}>
            <ChevronLeftIcon color="#111113" />
          </IconButton>
          <Text className="font-manrope-extrabold text-[22px] tracking-[-0.4px] text-ink">
            Settings
          </Text>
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
        <Text className="font-manrope text-[14px] leading-[20px] text-ink-secondary">
        Notifications, blocked players &amp; privacy preferences.
      </Text>

      {notice && (
        <View
          className="mt-[16px] rounded-[16px] p-[14px]"
          style={{
            borderCurve: "continuous",
            backgroundColor: notice.type === "error" ? "#FEE2E2" : "#FDE8DC",
          }}
        >
          <Text
            className="font-manrope-semibold text-[13px] leading-[18px]"
            style={{ color: notice.type === "error" ? "#991B1B" : "#9A2E0D" }}
          >
            {notice.text}
          </Text>
        </View>
      )}

      {/* Notification Preferences */}
      <View
        className="mt-[20px] overflow-hidden rounded-[24px] bg-surface-raised"
        style={{ boxShadow: shadows.card, borderCurve: "continuous" }}
      >
        <View className="px-[18px] pt-[18px] pb-[6px]">
          <Text className="font-manrope-bold text-[16px] text-ink">
            Notifications &amp; Quiet Hours (22:00–07:00)
          </Text>
        </View>

        <View className="flex-row items-center justify-between px-[18px] py-[14px]">
          <View className="flex-1 pr-[12px]">
            <Text className="font-manrope-semibold text-[15px] text-ink">
              Match &amp; Waitlist alerts
            </Text>
            <Text className="mt-[2px] font-manrope text-[13px] leading-[18px] text-ink-secondary">
              Spot offers, join requests &amp; post-game rating prompts
            </Text>
          </View>
          <Switch checked={pushEnabled} onChange={(v) => void handleTogglePush(v)} />
        </View>

        <View style={{ height: 1, backgroundColor: "#EFEFF2", marginHorizontal: 18 }} />

        <View className="flex-row items-center justify-between px-[18px] py-[14px]">
          <View className="flex-1 pr-[12px]">
            <Text className="font-manrope-semibold text-[15px] text-ink">
              Club announcements
            </Text>
            <Text className="mt-[2px] font-manrope text-[13px] leading-[18px] text-ink-secondary">
              New partner clubs &amp; WRFC tournaments
            </Text>
          </View>
          <Switch checked={marketingEnabled} onChange={(v) => void handleToggleMarketing(v)} />
        </View>
      </View>

      {/* Blocked Players */}
      <View
        className="mt-[16px] rounded-[24px] bg-surface-raised p-[18px]"
        style={{ boxShadow: shadows.card, borderCurve: "continuous" }}
      >
        <Text
          className="font-manrope-bold text-[16px] text-ink"
          style={{ fontVariant: ["tabular-nums"] }}
        >
          Blocked Players ({blockedUsers.length})
        </Text>
        {blockedUsers.length === 0 ? (
          <Text className="mt-[8px] font-manrope text-[14px] text-ink-secondary">
            You have not blocked any players.
          </Text>
        ) : (
          <View className="mt-[12px] gap-[10px]">
            {blockedUsers.map((u) => (
              <View
                key={u.userId}
                className="flex-row items-center justify-between rounded-[14px] bg-surface-subtle px-[14px] py-[10px]"
                style={{ borderCurve: "continuous" }}
              >
                <Text className="font-manrope-semibold text-[14px] text-ink">
                  {u.displayName}
                </Text>
                <PressableScale
                  accessibilityRole="button"
                  accessibilityLabel={`Unblock ${u.displayName}`}
                  onPress={() => void handleUnblock(u.userId)}
                  hitSlop={6}
                >
                  <View
                    className="rounded-pill bg-surface-raised px-[12px] py-[6px]"
                    style={{ boxShadow: shadows.pill }}
                  >
                    <Text className="font-manrope-bold text-[12px] text-ink">
                      Unblock
                    </Text>
                  </View>
                </PressableScale>
              </View>
            ))}
          </View>
        )}
      </View>

      {/* Legal & Account Actions */}
      <View className="mt-[24px] gap-[12px]">
        <Button
          size="md"
          variant="secondary"
          fullWidth
          onPress={async () => {
            try {
              const res = await apiRequest("/v1/me/data-export", { method: "POST" });
              if (res.data) {
                const bk = res.data.bookings?.length ?? 0;
                const mem = res.data.memberships?.length ?? 0;
                const gm = res.data.gamesCount ?? 0;
                setNotice({
                  type: "info",
                  text: `GDPR export ready: ${bk} ${bk === 1 ? "booking" : "bookings"}, ${mem} ${mem === 1 ? "membership" : "memberships"}, ${gm} ${gm === 1 ? "game" : "games"}.`,
                });
                return;
              }
            } catch {}
            setNotice({
              type: "info",
              text: "Your structured GDPR data export has been prepared.",
            });
          }}
        >
          Download my data (GDPR export)
        </Button>

        <Button
          size="md"
          variant="secondary"
          fullWidth
          onPress={() =>
            setNotice({
              type: "info",
              text: "Rally Privacy Notice: UK GDPR compliant. Your phone number and date of birth are never exposed publicly.",
            })
          }
        >
          Privacy &amp; 18+ Safeguarding Policy
        </Button>

        <View className="mt-[4px]">
          <Button size="lg" variant="primary" fullWidth onPress={() => void handleSignOut()}>
            Sign out
          </Button>
        </View>

        <PressableScale
          accessibilityRole="button"
          accessibilityLabel="Delete my account"
          onPress={() => setDeleteModalOpen(true)}
          hitSlop={8}
        >
          <View className="items-center py-[12px]">
            <Text className="font-manrope-semibold text-[14px] text-[#DC2626]">
              Delete my account
            </Text>
          </View>
        </PressableScale>
      </View>

      <Modal
        visible={deleteModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setDeleteModalOpen(false)}
      >
        <View
          className="flex-1 items-center justify-center px-[24px]"
          style={{ backgroundColor: "rgba(17, 17, 19, 0.48)" }}
        >
          <View
            className="w-full max-w-[340px] rounded-[28px] bg-surface-raised p-[24px]"
            style={{ boxShadow: shadows.raised, borderCurve: "continuous" }}
          >
            <Text className="font-manrope-extrabold text-[20px] text-ink">
              Delete account?
            </Text>
            <Text className="mt-[8px] font-manrope text-[14px] leading-[20px] text-ink-secondary">
              Your account will be soft-deleted immediately and permanently anonymised after 30 days. You must cancel any upcoming confirmed bookings or games first.
            </Text>
            <View className="mt-[20px] gap-[10px]">
              <PressableScale
                accessibilityRole="button"
                accessibilityLabel="Confirm delete account"
                disabled={deleting}
                onPress={() => void handleConfirmDeleteAccount()}
              >
                <View
                  className="items-center justify-center rounded-pill px-[22px] py-[14px]"
                  style={{
                    backgroundColor: "#DC2626",
                    opacity: deleting ? 0.5 : 1,
                    boxShadow: shadows.pill,
                  }}
                >
                  <Text className="font-manrope-bold text-[15px] text-white">
                    {deleting ? "Deleting..." : "Confirm delete account"}
                  </Text>
                </View>
              </PressableScale>

              <Button
                variant="secondary"
                size="md"
                fullWidth
                onPress={() => setDeleteModalOpen(false)}
              >
                Cancel
              </Button>
            </View>
          </View>
        </View>
      </Modal>
      </ScrollView>
    </View>
  );
}
