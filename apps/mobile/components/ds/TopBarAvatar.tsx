import { router } from "expo-router";
import type { ReactNode } from "react";
import { Text, View } from "react-native";

import { useProfile } from "../../lib/profileStore";
import { BrandAvatar } from "./BrandWidgets";
import { IconButton } from "./IconButton";
import { PressableScale } from "./PressableScale";
import { BellIcon, ChevronLeftIcon } from "./icons";
import { shadows } from "./shadows";

export interface TopBarAvatarProps {
  title?: string;
  leftSlot?: ReactNode;
  showInboxBell?: boolean;
  showBack?: boolean;
  onBackPress?: () => void;
  darkSurface?: boolean;
  rightExtra?: ReactNode;
  unreadCount?: number;
  className?: string;
}

export function TopBarAvatar({
  title,
  leftSlot,
  showInboxBell = false,
  showBack = false,
  onBackPress,
  darkSurface = false,
  rightExtra,
  unreadCount = 0,
  className = "",
}: TopBarAvatarProps) {
  const profile = useProfile();
  const levelLabel = `Lvl ${(profile.effectiveLevel || 4.0).toFixed(1)}`;

  return (
    <View className={`flex-row items-center justify-between gap-[12px] ${className}`}>
      <View className="min-w-0 flex-1 flex-row items-center gap-[12px]">
        {showBack ? (
          <IconButton
            label="Back"
            variant={darkSurface ? "glass" : "elevated"}
            onPress={
              onBackPress ??
              (() => {
                if (router.canGoBack()) {
                  router.back();
                } else {
                  router.replace("/(main)/games");
                }
              })
            }
          >
            <ChevronLeftIcon color={darkSurface ? "#FFFFFF" : "#111113"} />
          </IconButton>
        ) : leftSlot ? (
          leftSlot
        ) : null}

        {title ? (
          <Text
            className="flex-shrink font-manrope-extrabold text-[22px] tracking-[-0.4px]"
            style={{ color: darkSurface ? "#FFFFFF" : "#111113" }}
            numberOfLines={1}
          >
            {title}
          </Text>
        ) : null}
      </View>

      <View className="flex-row items-center gap-[8px]">
        {rightExtra}

        {showInboxBell ? (
          <IconButton
            label="Inbox"
            variant={darkSurface ? "glass" : "elevated"}
            onPress={() => router.push("/(main)/inbox")}
          >
            <View className="relative">
              <BellIcon color={darkSurface ? "#FFFFFF" : "#18181B"} size={20} />
              {unreadCount > 0 ? (
                <View
                  className="absolute -right-[2px] -top-[2px] h-[8px] w-[8px] rounded-full bg-apricot"
                  style={{ borderWidth: 1.5, borderColor: darkSurface ? "#E85D26" : "#FFFFFF" }}
                />
              ) : null}
            </View>
          </IconButton>
        ) : null}

        <PressableScale
          accessibilityLabel="Open profile"
          accessibilityHint="Navigates to your player profile"
          onPress={() => router.push("/profile")}
          scaleTo={0.96}
          hitSlop={6}
        >
          <View
            className="flex-row items-center gap-[7px] rounded-pill py-[4px] pl-[4px] pr-[10px]"
            style={{
              backgroundColor: darkSurface ? "rgba(255, 255, 255, 0.22)" : "#FFFFFF",
              boxShadow: darkSurface ? "none" : shadows.pill,
            }}
          >
            <BrandAvatar userId={profile.userId || "usr_me"} size={28} />
            <Text
              className="font-manrope-bold text-[12px]"
              style={{
                color: darkSurface ? "#FFFFFF" : "#111113",
                fontVariant: ["tabular-nums"],
              }}
            >
              {levelLabel}
            </Text>
          </View>
        </PressableScale>
      </View>
    </View>
  );
}
