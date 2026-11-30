import { router, useFocusEffect } from "expo-router";
import { useCallback } from "react";
import { ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Badge } from "../../components/ds/Badge";
import { BrandAvatar, ReliabilityBadgeImage, SkillBadgeImage } from "../../components/ds/BrandWidgets";
import { Button } from "../../components/ds/Button";
import { getHoveringTopBarScrollPadding, HoveringTopBar } from "../../components/ds/HoveringTopBar";
import { IconButton } from "../../components/ds/IconButton";
import { PressableScale } from "../../components/ds/PressableScale";
import { SilkWaveHero } from "../../components/ds/SilkWaveHero";
import {
  AlertCircleIcon,
  BellIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  InboxIcon,
  LockIcon,
  TrophyIcon,
} from "../../components/ds/icons";
import { shadows } from "../../components/ds/shadows";
import { apiRequest } from "../../lib/apiClient";
import { profileStore, useProfile, type UserProfileState } from "../../lib/profileStore";

const SKILL_BAND_NAMES: Record<number, string> = {
  1: "Complete Beginner",
  2: "Recreational",
  3: "Improver",
  4: "Intermediate",
  5: "Upper Intermediate",
  6: "Advanced",
  7: "County / Pro",
};

export default function ProfileScreen() {
  const insets = useSafeAreaInsets();
  const profile = useProfile();

  const loadOwnProfile = useCallback(async () => {
    const local = profileStore.getProfile();

    try {
      const meRes = await apiRequest<{
        user?: {
          id?: string;
          firstName?: string;
          lastName?: string;
          email?: string;
          bio?: string;
          selfLevel?: number;
          effectiveLevel?: number;
          preferredFormat?: "singles" | "doubles" | "both";
        };
      }>("/v1/me");
      const user = meRes.data?.user;
      const uid = user?.id || local.userId || "usr_player_1";

      let updatedState: Partial<UserProfileState> = {};
      if (user) {
        updatedState = {
          userId: user.id || uid,
          firstName: user.firstName || local.firstName,
          lastName: user.lastName || local.lastName,
          email: user.email ?? local.email,
          bio: user.bio ?? local.bio,
          preferredFormat: user.preferredFormat ?? local.preferredFormat,
          ...(user.selfLevel !== undefined ? { selfLevel: user.selfLevel } : {}),
          ...(user.effectiveLevel !== undefined ? { effectiveLevel: user.effectiveLevel } : {}),
        };
      }

      const pubRes = await apiRequest<any>(`/v1/users/${uid}/profile`);
      if (pubRes.data && pubRes.data.userId) {
        updatedState = {
          ...updatedState,
          userId: pubRes.data.userId,
          displayName: pubRes.data.displayName || updatedState.displayName || local.displayName,
          selfLevel: pubRes.data.selfLevel ?? updatedState.selfLevel ?? local.selfLevel,
          effectiveLevel: pubRes.data.effectiveLevel ?? updatedState.effectiveLevel ?? local.effectiveLevel,
          communityLevel: pubRes.data.communityLevel ?? null,
          communityRaterCount: pubRes.data.communityRaterCount ?? 0,
          reliabilityPct: pubRes.data.reliabilityPct ?? 100,
          reliabilityStatus: pubRes.data.reliabilityStatus ?? "NEW",
          gamesPlayed: pubRes.data.gamesPlayed ?? 0,
        };
      }

      try {
        const memRes = await apiRequest<{ memberships?: any[] }>("/v1/me/memberships");
        if (memRes.data?.memberships && memRes.data.memberships.length > 0) {
          const activeMem =
            memRes.data.memberships.find((m: any) => m.status === "active") ||
            memRes.data.memberships[0];
          updatedState.clubMembership = {
            clubId: activeMem.clubId || "club_wrfc",
            clubName: activeMem.clubName || "WRFC",
            membershipNumber: activeMem.membershipNumber,
            status: activeMem.status || "active",
          };
        }
      } catch {
        // Keep local membership state
      }

      if (Object.keys(updatedState).length > 0) {
        profileStore.updateProfile(updatedState);
      }
    } catch {
      // Offline fallback: keep local profile
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadOwnProfile();
    }, [loadOwnProfile])
  );

  const roundedLevel = Math.min(7, Math.max(1, Math.round(profile.effectiveLevel || 4)));
  const skillBandLabel = SKILL_BAND_NAMES[roundedLevel] || "Intermediate";
  const displayTitle =
    profile.displayName ||
    (profile.firstName
      ? `${profile.firstName}${profile.lastName ? ` ${profile.lastName[0]}.` : ""}`
      : "You");

  const stats = [
    { value: String(profile.gamesPlayed ?? 0), label: "Games" },
    {
      value: `${(profile.effectiveLevel ?? 4).toFixed(1)}`,
      label: "Skill Level",
    },
    { value: `${profile.reliabilityPct ?? 100}%`, label: "Reliability" },
  ];

  const accountRows = [
    {
      title: "Notifications inbox",
      subtitle: "Match invites, spot alerts & updates",
      route: "/notifications",
      icon: <BellIcon color="#18181B" size={18} />,
    },
    {
      title: "Club membership · WRFC",
      subtitle:
        profile.clubMembership?.status === "active"
          ? "Active · £10/hr member rate"
          : profile.clubMembership?.status === "pending"
            ? "Pending club verification"
            : "Link your WRFC pass",
      route: "/membership",
      icon: <TrophyIcon color="#EA580C" size={18} />,
    },
    {
      title: "Help & support tickets",
      subtitle: "Booking queries & 48h UK support",
      route: "/support",
      icon: <InboxIcon color="#18181B" size={18} />,
    },
    {
      title: "Settings, blocked players & privacy",
      subtitle: "Alerts, GDPR export & safety controls",
      route: "/settings",
      icon: <LockIcon color="#18181B" size={18} />,
    },
  ] as const;

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace("/(main)/games");
    }
  };

  return (
    <View className="flex-1 bg-page">
      <HoveringTopBar overHero horizontalPadding={20}>
        <View className="flex-row items-center justify-between" pointerEvents="box-none">
          <IconButton label="Back" variant="elevated" onPress={handleBack}>
            <ChevronLeftIcon color="#111113" />
          </IconButton>

          {profile.clubMembership?.status === "active" ? (
            <View
              className="rounded-pill bg-surface-raised px-[12px] py-[6px]"
              style={{ boxShadow: shadows.pill }}
            >
              <Text className="font-manrope-bold text-[12px] text-emerald">
                WRFC Member · £10/hr
              </Text>
            </View>
          ) : profile.clubMembership?.status === "pending" ? (
            <View
              className="rounded-pill bg-surface-raised px-[12px] py-[6px]"
              style={{ boxShadow: shadows.pill }}
            >
              <Text className="font-manrope-semibold text-[12px] text-ink-secondary">
                Membership Pending
              </Text>
            </View>
          ) : null}
        </View>
      </HoveringTopBar>

      <ScrollView
        className="flex-1"
        contentContainerStyle={{ paddingBottom: 44 }}
      >
        <SilkWaveHero variant="profile" borderBottomRadius={32}>
          <View
            style={{
              paddingTop: getHoveringTopBarScrollPadding(insets.top, 8),
              paddingHorizontal: 20,
              paddingBottom: 46,
            }}
          >
            <View className="items-center">
            <View
              className="rounded-full bg-surface-raised p-[3px]"
              style={{ boxShadow: shadows.raised }}
            >
              <BrandAvatar userId={profile.userId} size={82} />
            </View>

            <Text
              className="mt-[12px] font-manrope-extrabold text-[24px] tracking-[-0.4px] text-white"
              style={{
                textShadowColor: "rgba(24, 24, 27, 0.24)",
                textShadowOffset: { width: 0, height: 1 },
                textShadowRadius: 6,
              }}
            >
              {displayTitle}
            </Text>

            {profile.bio ? (
              <Text
                className="mt-[4px] px-[16px] text-center font-manrope-medium text-[14px] leading-[20px] text-white/95"
                style={{
                  textShadowColor: "rgba(24, 24, 27, 0.2)",
                  textShadowOffset: { width: 0, height: 1 },
                  textShadowRadius: 4,
                }}
              >
                {profile.bio}
              </Text>
            ) : null}

            <View className="mt-[12px] flex-row flex-wrap items-center justify-center gap-[8px]">
              <View className="flex-row items-center gap-[5px]">
                <SkillBadgeImage level={profile.effectiveLevel} size={26} />
                <Badge tone="obsidian">
                  Lvl {(profile.effectiveLevel ?? 4).toFixed(1)} · {skillBandLabel}
                </Badge>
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
                  {profile.reliabilityStatus === "NEW"
                    ? "New player"
                    : `${profile.reliabilityPct}% reliable`}
                </Badge>
              </View>
            </View>
          </View>
        </View>
      </SilkWaveHero>

      <View style={{ paddingHorizontal: 20 }}>
        {/* Overlapping Stats Strip */}
        <View
          className="flex-row rounded-[24px] bg-surface-raised"
          style={{ marginTop: -24, boxShadow: shadows.raised, borderCurve: "continuous" }}
        >
          {stats.map((stat, index) => (
            <View key={stat.label} className="flex-1 flex-row items-center">
              <View className="flex-1 items-center px-[8px] py-[16px]">
                <Text
                  className="font-manrope-extrabold text-[20px] text-ink"
                  style={{ fontVariant: ["tabular-nums"] }}
                >
                  {stat.value}
                </Text>
                <Text className="mt-[2px] font-manrope-semibold text-[11px] uppercase tracking-[0.22px] text-ink-muted">
                  {stat.label}
                </Text>
              </View>
              {index < stats.length - 1 && (
                <View style={{ width: 1, height: 30, backgroundColor: "#EFEFF2" }} />
              )}
            </View>
          ))}
        </View>

        {/* Self vs Community Skill Breakdown */}
        <View
          className="mt-[16px] rounded-[24px] bg-surface-raised p-[18px]"
          style={{ boxShadow: shadows.card, borderCurve: "continuous" }}
        >
          <Text className="font-manrope-bold text-[16px] text-ink">
            Skill &amp; Peer Rating
          </Text>
          <View className="mt-[12px] gap-[10px]">
            <View className="flex-row items-center justify-between">
              <Text className="font-manrope text-[14px] text-ink-secondary">
                Self-assessed level
              </Text>
              <Text
                className="font-manrope-semibold text-[14px] text-ink"
                style={{ fontVariant: ["tabular-nums"] }}
              >
                {(profile.selfLevel ?? 4).toFixed(1)} / 7 ·{" "}
                {SKILL_BAND_NAMES[Math.round(profile.selfLevel ?? 4)] || "Intermediate"}
              </Text>
            </View>
            <View className="flex-row items-center justify-between">
              <Text className="font-manrope text-[14px] text-ink-secondary">
                Preferred format
              </Text>
              <Text className="font-manrope-semibold text-[14px] capitalize text-ink">
                {profile.preferredFormat || "Both"}
              </Text>
            </View>
            <View className="flex-row items-center justify-between">
              <Text className="font-manrope text-[14px] text-ink-secondary">
                Community rating ({profile.communityRaterCount}{" "}
                {profile.communityRaterCount === 1 ? "rater" : "raters"})
              </Text>
              <Text
                className="font-manrope-semibold text-[14px] text-apricot"
                style={{ fontVariant: ["tabular-nums"] }}
              >
                {profile.communityLevel !== null
                  ? `${profile.communityLevel.toFixed(2)} (Active)`
                  : `Needs ${Math.max(0, 3 - profile.communityRaterCount)} more`}
              </Text>
            </View>
          </View>

          {profile.driftPromptPending && (
            <View
              className="mt-[14px] flex-row items-start gap-[10px] rounded-[16px] p-[12px]"
              style={{ backgroundColor: "#FEF3C7", borderCurve: "continuous" }}
            >
              <AlertCircleIcon size={18} color="#D97706" />
              <Text className="flex-1 font-manrope-medium text-[13px] leading-[18px] text-[#92400E]">
                Your community rating differs from your self-assessed level by ≥1.5. Consider updating your level in Edit Profile.
              </Text>
            </View>
          )}
        </View>

        <View className="mt-[18px]">
          <Button
            variant="primary"
            size="lg"
            fullWidth
            onPress={() => router.push("/profile/edit" as any)}
          >
            Edit profile &amp; skill level
          </Button>
        </View>

        {/* Grouped Account Navigation */}
        <View
          className="mt-[18px] overflow-hidden rounded-[24px] bg-surface-raised"
          style={{ boxShadow: shadows.card, borderCurve: "continuous" }}
        >
          {accountRows.map((row, index) => (
            <View key={row.route}>
              <PressableScale
                accessibilityRole="button"
                accessibilityLabel={row.title}
                scaleTo={0.99}
                onPress={() => router.push(row.route as any)}
              >
                <View className="flex-row items-center gap-[12px] px-[16px] py-[14px]">
                  <View className="h-[38px] w-[38px] items-center justify-center rounded-full bg-surface-subtle">
                    {row.icon}
                  </View>
                  <View className="flex-1">
                    <Text className="font-manrope-semibold text-[15px] text-ink">
                      {row.title}
                    </Text>
                    <Text className="mt-[1px] font-manrope text-[12px] text-ink-muted">
                      {row.subtitle}
                    </Text>
                  </View>
                  <ChevronRightIcon color="#8E8E93" />
                </View>
              </PressableScale>
              {index < accountRows.length - 1 && (
                <View style={{ height: 1, backgroundColor: "#EFEFF2", marginLeft: 66, marginRight: 16 }} />
              )}
            </View>
          ))}
        </View>
      </View>
      </ScrollView>
    </View>
  );
}
