import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useState } from "react";
import { ActivityIndicator, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Badge } from "../../components/ds/Badge";
import { BrandAvatar, ReliabilityBadgeImage, SkillBadgeImage } from "../../components/ds/BrandWidgets";
import { Button } from "../../components/ds/Button";
import { getHoveringTopBarScrollPadding, HoveringTopBar } from "../../components/ds/HoveringTopBar";
import { IconButton } from "../../components/ds/IconButton";
import { PressableScale } from "../../components/ds/PressableScale";
import { AlertCircleIcon, ChevronLeftIcon } from "../../components/ds/icons";
import { shadows } from "../../components/ds/shadows";
import { apiRequest } from "../../lib/apiClient";
import { profileStore } from "../../lib/profileStore";

interface PublicProfileDto {
  userId: string;
  displayName: string;
  effectiveLevel: number;
  communityLevel: number | null;
  communityRaterCount: number;
  reliabilityPct: number;
  reliabilityStatus: string;
  gamesPlayed: number;
}

export default function PublicProfileScreen() {
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const targetUserId = String(id || "usr_player_1");
  const isSelf = targetUserId === profileStore.getProfile().userId;

  const [profile, setProfile] = useState<PublicProfileDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [blocked, setBlocked] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "info" | "error"; text: string } | null>(null);

  const loadProfile = useCallback(async () => {
    setLoading(true);
    try {
      const [res, blocksRes] = await Promise.all([
        apiRequest<PublicProfileDto>(`/v1/users/${targetUserId}/profile`),
        apiRequest<{ blocked?: Array<{ userId: string }> }>("/v1/me/blocks"),
      ]);
      if (blocksRes.data?.blocked) {
        setBlocked(blocksRes.data.blocked.some((b) => b.userId === targetUserId));
      }
      if (res.data) {
        setProfile(res.data);
      } else {
        setProfile({
          userId: targetUserId,
          displayName: "David S.",
          effectiveLevel: 4.0,
          communityLevel: null,
          communityRaterCount: 0,
          reliabilityPct: 95,
          reliabilityStatus: "NORMAL",
          gamesPlayed: 8,
        });
      }
    } catch {
      setProfile({
        userId: targetUserId,
        displayName: "David S.",
        effectiveLevel: 4.0,
        communityLevel: null,
        communityRaterCount: 0,
        reliabilityPct: 95,
        reliabilityStatus: "NORMAL",
        gamesPlayed: 8,
      });
    } finally {
      setLoading(false);
    }
  }, [targetUserId]);

  useFocusEffect(
    useCallback(() => {
      void loadProfile();
    }, [loadProfile])
  );

  const handleToggleBlock = async () => {
    setActionBusy(true);
    setFeedback(null);
    try {
      if (blocked) {
        await apiRequest(`/v1/users/${targetUserId}/block`, { method: "DELETE" });
        setBlocked(false);
        setFeedback({ type: "info", text: `${profile?.displayName} has been unblocked.` });
      } else {
        await apiRequest(`/v1/users/${targetUserId}/block`, { method: "POST" });
        setBlocked(true);
        setFeedback({
          type: "info",
          text: "Player blocked. You will no longer see each other's games or join the same courts.",
        });
      }
    } catch (e: any) {
      setFeedback({ type: "error", text: e.message || "Unable to update block status." });
    } finally {
      setActionBusy(false);
    }
  };

  if (loading || !profile) {
    return (
      <View className="flex-1 items-center justify-center bg-page">
        <ActivityIndicator size="large" color="#18181B" />
      </View>
    );
  }

  return (
    <View className="flex-1 bg-page">
      <HoveringTopBar horizontalPadding={20}>
        <IconButton
          label="Back"
          variant="elevated"
          onPress={() => router.back()}
        >
          <ChevronLeftIcon color="#111113" />
        </IconButton>
      </HoveringTopBar>

      <ScrollView
        className="flex-1"
        contentContainerStyle={{
          paddingTop: getHoveringTopBarScrollPadding(insets.top, 12),
          paddingHorizontal: 20,
          paddingBottom: 48,
        }}
      >
        <View className="items-center">
        <View
          className="rounded-full bg-surface-raised p-[3px]"
          style={{ boxShadow: shadows.card }}
        >
          <BrandAvatar userId={profile.userId} size={84} />
        </View>
        <Text className="mt-[14px] font-manrope-extrabold text-[24px] tracking-[-0.4px] text-ink">
          {profile.displayName}
        </Text>
        <Text className="mt-[2px] font-manrope text-[13px] text-ink-muted">
          Player profile
        </Text>
        <View className="mt-[12px] flex-row flex-wrap items-center justify-center gap-[8px]">
          <View className="flex-row items-center gap-[5px]">
            <SkillBadgeImage level={profile.effectiveLevel} size={26} />
            <Badge tone="obsidian">Level {profile.effectiveLevel.toFixed(1)}</Badge>
          </View>
          <View className="flex-row items-center gap-[5px]">
            <ReliabilityBadgeImage
              pct={profile.reliabilityPct}
              status={profile.reliabilityStatus}
              size={22}
            />
            <Badge
              tone={
                profile.reliabilityStatus === "SUSPENDED"
                  ? "danger"
                  : profile.reliabilityStatus === "REQUEST_ONLY"
                    ? "apricot"
                    : "emerald"
              }
            >
              {profile.reliabilityPct}% reliable
            </Badge>
          </View>
        </View>
      </View>

      {feedback && (
        <View
          className="mt-[18px] rounded-[16px] p-[14px]"
          style={{
            borderCurve: "continuous",
            backgroundColor: feedback.type === "error" ? "#FEE2E2" : "#FDE8DC",
          }}
        >
          <Text
            className="font-manrope-semibold text-[13px] leading-[18px]"
            style={{ color: feedback.type === "error" ? "#991B1B" : "#9A2E0D" }}
          >
            {feedback.text}
          </Text>
        </View>
      )}

      <View
        className="mt-[22px] rounded-[24px] bg-surface-raised p-[18px]"
        style={{ boxShadow: shadows.card, borderCurve: "continuous" }}
      >
        <Text className="font-manrope-bold text-[16px] text-ink">
          Badminton Stats
        </Text>
        <View className="mt-[12px] gap-[10px]">
          <View className="flex-row items-center justify-between">
            <Text className="font-manrope text-[14px] text-ink-secondary">Games played</Text>
            <Text
              className="font-manrope-bold text-[14px] text-ink"
              style={{ fontVariant: ["tabular-nums"] }}
            >
              {profile.gamesPlayed}
            </Text>
          </View>
          <View style={{ height: 1, backgroundColor: "#EFEFF2" }} />
          <View className="flex-row items-center justify-between">
            <Text className="font-manrope text-[14px] text-ink-secondary">Community raters</Text>
            <Text
              className="font-manrope-bold text-[14px] text-ink"
              style={{ fontVariant: ["tabular-nums"] }}
            >
              {profile.communityRaterCount}
            </Text>
          </View>
          {profile.communityLevel !== null && (
            <>
              <View style={{ height: 1, backgroundColor: "#EFEFF2" }} />
              <View className="flex-row items-center justify-between">
                <Text className="font-manrope text-[14px] text-ink-secondary">Community level</Text>
                <Text
                  className="font-manrope-bold text-[14px] text-apricot"
                  style={{ fontVariant: ["tabular-nums"] }}
                >
                  {profile.communityLevel.toFixed(1)}
                </Text>
              </View>
            </>
          )}
        </View>
      </View>

      {!isSelf && (
        <View className="mt-[24px] gap-[12px]">
          <Button
            size="lg"
            variant="secondary"
            fullWidth
            disabled={actionBusy}
            onPress={() => void handleToggleBlock()}
          >
            {blocked ? "Unblock player" : "Block player"}
          </Button>

          <PressableScale
            accessibilityRole="button"
            accessibilityLabel="Report user or safeguarding concern"
            onPress={() =>
              router.push({
                pathname: "/report" as any,
                params: { userId: profile.userId, displayName: profile.displayName },
              })
            }
          >
            <View
              className="flex-row items-center justify-center gap-[8px] rounded-pill bg-surface-raised px-[22px] py-[15px]"
              style={{ boxShadow: shadows.pill }}
            >
              <AlertCircleIcon size={17} color="#DC2626" />
              <Text className="font-manrope-bold text-[15px] text-[#DC2626]">
                Report user or safeguarding concern
              </Text>
            </View>
          </PressableScale>
        </View>
      )}
      </ScrollView>
    </View>
  );
}
