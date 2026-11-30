import React, { useState } from "react";
import { View, Text, ScrollView, Platform } from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button } from "../../components/ds/Button";
import { getHoveringTopBarScrollPadding, HoveringTopBar } from "../../components/ds/HoveringTopBar";
import { IconButton } from "../../components/ds/IconButton";
import { BellIcon, ChevronLeftIcon, MapPinIcon } from "../../components/ds/icons";
import { shadows } from "../../components/ds/shadows";
import { apiRequest } from "../../lib/apiClient";
import { profileStore } from "../../lib/profileStore";

export default function PermissionsScreen() {
  const insets = useSafeAreaInsets();
  const [submitting, setSubmitting] = useState(false);

  const handleFinish = async (enablePermissions: boolean) => {
    setSubmitting(true);
    try {
      if (enablePermissions) {
        // Register mock device push token
        await apiRequest("/v1/me/devices", {
          method: "POST",
          body: JSON.stringify({
            expoPushToken: "ExponentPushToken[local-dev-token]",
            installId: `install_${Date.now()}`,
            platform: Platform.OS,
          }),
        });
      }
    } catch {
      // Ignore in local dev
    } finally {
      profileStore.updateProfile({ onboarded: true });
      await profileStore.persistProfile();
      setSubmitting(false);
      if (router.canDismiss()) {
        router.dismissAll();
      }
      router.replace("/(main)/games");
    }
  };

  return (
    <View className="flex-1 bg-page">
      <HoveringTopBar horizontalPadding={24}>
        <View className="flex-row items-center justify-between">
          <IconButton label="Back" variant="elevated" onPress={() => router.back()}>
            <ChevronLeftIcon color="#111113" />
          </IconButton>
          <View className="rounded-pill bg-apricot-subtle px-[12px] py-[6px]">
            <Text
              className="font-manrope-bold text-[12px]"
              style={{ color: "#C83E12", fontVariant: ["tabular-nums"] }}
            >
              3 of 3
            </Text>
          </View>
        </View>
      </HoveringTopBar>

      <ScrollView
        className="flex-1"
        contentContainerStyle={{
          flexGrow: 1,
          paddingHorizontal: 24,
          paddingTop: getHoveringTopBarScrollPadding(insets.top, 14),
          paddingBottom: 40,
        }}
      >
        <Text className="mb-[8px] font-manrope-extrabold text-[28px] leading-[36px] tracking-[-0.56px] text-ink">
        Get the most out of Rally
      </Text>
      <Text className="mb-[32px] font-manrope text-[15px] leading-[23px] text-ink-secondary">
        Enable permissions so you never miss a match or court opening.
      </Text>

      <View className="mb-[40px] gap-[14px]">
        <View
          className="flex-row items-start gap-[14px] rounded-[24px] bg-surface-raised p-[20px]"
          style={{ borderCurve: "continuous", boxShadow: shadows.card }}
        >
          <View className="h-[44px] w-[44px] items-center justify-center rounded-full bg-apricot-subtle">
            <BellIcon color="#EA580C" size={22} />
          </View>
          <View className="flex-1">
            <Text className="mb-[4px] font-manrope-bold text-[17px] text-ink">
              Match & Booking Alerts
            </Text>
            <Text className="font-manrope text-[14px] leading-[20px] text-ink-secondary">
              Get notified when spots open up, players join your games, or court bookings are confirmed.
            </Text>
          </View>
        </View>

        <View
          className="flex-row items-start gap-[14px] rounded-[24px] bg-surface-raised p-[20px]"
          style={{ borderCurve: "continuous", boxShadow: shadows.card }}
        >
          <View className="h-[44px] w-[44px] items-center justify-center rounded-full bg-apricot-subtle">
            <MapPinIcon color="#EA580C" size={22} />
          </View>
          <View className="flex-1">
            <Text className="mb-[4px] font-manrope-bold text-[17px] text-ink">
              Find Nearby Courts
            </Text>
            <Text className="font-manrope text-[14px] leading-[20px] text-ink-secondary">
              Discover badminton clubs, view court availability, and search games happening near you.
            </Text>
          </View>
        </View>
      </View>

      <View className="mt-auto gap-[12px]">
        <Button
          variant="primary"
          size="lg"
          fullWidth
          disabled={submitting}
          onPress={() => handleFinish(true)}
        >
          {submitting ? "Setting up..." : "Enable all & start playing"}
        </Button>
        <Button
          variant="ghost"
          size="md"
          fullWidth
          onPress={() => handleFinish(false)}
        >
          Skip for now
        </Button>
      </View>
      </ScrollView>
    </View>
  );
}

