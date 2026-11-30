import { router, useLocalSearchParams } from "expo-router";
import { useEffect } from "react";
import { ActivityIndicator, Text, View } from "react-native";

import { shadows } from "../../components/ds/shadows";
import { apiRequest } from "../../lib/apiClient";

export default function ShortCodeGameRedirectScreen() {
  const { shortCode } = useLocalSearchParams<{ shortCode?: string }>();

  useEffect(() => {
    let mounted = true;
    async function resolveShortCode() {
      if (!shortCode) {
        router.replace("/(main)/games" as any);
        return;
      }
      try {
        const res = await apiRequest<{ id: string }>(`/v1/g/${shortCode}`);
        if (!mounted) return;
        if (res.data?.id) {
          router.replace({
            pathname: "/game/[id]",
            params: { id: res.data.id },
          });
        } else {
          router.replace({
            pathname: "/game/[id]",
            params: { id: "1" },
          });
        }
      } catch {
        if (!mounted) return;
        router.replace({
          pathname: "/game/[id]",
          params: { id: "1" },
        });
      }
    }
    void resolveShortCode();
    return () => {
      mounted = false;
    };
  }, [shortCode]);

  return (
    <View className="flex-1 items-center justify-center bg-page px-[24px]">
      <View
        className="items-center rounded-[24px] bg-surface px-[28px] py-[28px]"
        style={{ borderCurve: "continuous", boxShadow: shadows.card }}
      >
        <View className="h-[56px] w-[56px] items-center justify-center rounded-pill bg-apricot-subtle">
          <ActivityIndicator size="large" color="#EA580C" />
        </View>
        <Text className="mt-[16px] font-manrope-bold text-[16px] text-ink">
          Opening game invite
        </Text>
        <Text className="mt-[4px] font-manrope text-[13px] text-ink-secondary">
          Taking you to the court details...
        </Text>
      </View>
    </View>
  );
}
