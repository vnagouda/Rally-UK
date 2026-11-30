import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  ScrollView,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Badge } from "../../../components/ds/Badge";
import { BrandAvatar } from "../../../components/ds/BrandWidgets";
import { Button } from "../../../components/ds/Button";
import { Chip } from "../../../components/ds/Chip";
import { getHoveringTopBarScrollPadding, HoveringTopBar } from "../../../components/ds/HoveringTopBar";
import { PressableScale } from "../../../components/ds/PressableScale";
import { TopBarAvatar } from "../../../components/ds/TopBarAvatar";
import { AlertCircleIcon } from "../../../components/ds/icons";
import { shadows } from "../../../components/ds/shadows";
import { apiRequest } from "../../../lib/apiClient";

interface RateeFormItem {
  userId: string;
  displayName: string;
  canEdit: boolean;
  existingRating?: {
    id: string;
    level: number | null;
    noShow: boolean;
  } | null;
}

const FALLBACK_RATEES: RateeFormItem[] = [
  { userId: "usr_player_1", displayName: "David S.", canEdit: true, existingRating: null },
  { userId: "usr_player_3", displayName: "Marcus T.", canEdit: true, existingRating: null },
  { userId: "usr_player_4", displayName: "Emma W.", canEdit: true, existingRating: null },
];

const SKILL_LABELS: Record<number, string> = {
  1: "Beginner",
  2: "Improver",
  3: "Social",
  4: "Intermediate",
  5: "Club",
  6: "League",
  7: "County+",
};

export default function RatePlayersScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const gameId = String(id || "1");
  const insets = useSafeAreaInsets();

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [venueName, setVenueName] = useState("Wimbledon Racquets & Fitness Club");
  const [ratees, setRatees] = useState<RateeFormItem[]>([]);
  const [levels, setLevels] = useState<Record<string, number>>({});
  const [noShows, setNoShows] = useState<Record<string, boolean>>({});
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const loadForm = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{
        venueName?: string;
        ratees?: RateeFormItem[];
      }>(`/v1/games/${gameId}/rating-form`);
      const list = res.data?.ratees?.length ? res.data.ratees : FALLBACK_RATEES;
      setRatees(list);
      if (res.data?.venueName) setVenueName(res.data.venueName);
      const initLevels: Record<string, number> = {};
      const initNoShows: Record<string, boolean> = {};
      for (const r of list) {
        initLevels[r.userId] = r.existingRating?.level ?? 4;
        initNoShows[r.userId] = Boolean(r.existingRating?.noShow);
      }
      setLevels(initLevels);
      setNoShows(initNoShows);
    } catch {
      setRatees(FALLBACK_RATEES);
    } finally {
      setLoading(false);
    }
  }, [gameId]);

  useEffect(() => {
    void loadForm();
  }, [loadForm]);

  const handleSubmit = async () => {
    setSubmitting(true);
    setFeedback(null);
    try {
      const ratingsPayload = ratees.map((r) => ({
        rateeId: r.userId,
        level: noShows[r.userId] ? null : levels[r.userId] ?? 4,
        noShow: Boolean(noShows[r.userId]),
      }));
      const res = await apiRequest(`/v1/games/${gameId}/ratings`, {
        method: "POST",
        body: JSON.stringify({ ratings: ratingsPayload }),
      });
      if (res.error) {
        setFeedback({ type: "error", text: res.error.message });
        return;
      }
      setFeedback({
        type: "success",
        text: "Anonymous peer ratings recorded. You may edit once within 3 hours.",
      });
      setTimeout(() => router.back(), 900);
    } catch (e: any) {
      setFeedback({ type: "error", text: e.message || "Could not submit ratings." });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <View className="flex-1 bg-page">
      <HoveringTopBar horizontalPadding={20}>
        <TopBarAvatar showBack />
      </HoveringTopBar>

      <ScrollView
        contentContainerStyle={{
          paddingTop: getHoveringTopBarScrollPadding(insets.top, 14),
          paddingHorizontal: 20,
          paddingBottom: 48,
        }}
      >
        <Text className="font-manrope-extrabold text-[26px] tracking-[-0.5px] text-ink">
          Rate co-players
        </Text>
        <Text className="mt-[4px] font-manrope text-[14px] text-ink-secondary">
          {venueName} · Anonymous skill &amp; attendance feedback
        </Text>

        {feedback && (
          <View
            className={`mt-[14px] rounded-[16px] p-[14px] ${
              feedback.type === "error" ? "bg-[#FEE2E2]" : "bg-emerald-subtle"
            }`}
          >
            <Text
              className={`font-manrope-semibold text-[13px] ${
                feedback.type === "error" ? "text-[#991B1B]" : "text-[#15803D]"
              }`}
              selectable
            >
              {feedback.text}
            </Text>
          </View>
        )}

        <View className="mt-[14px] flex-row items-start gap-[10px] rounded-[16px] bg-surface-sunken p-[14px]">
          <AlertCircleIcon size={16} color="#EA580C" />
          <Text className="flex-1 font-manrope text-[12px] leading-[17px] text-ink-secondary">
            Feedback is anonymous and updates a player&apos;s rating only once 3 or more players have rated them. You can edit within 3 hours.
          </Text>
        </View>

        {loading ? (
          <View className="py-[48px] items-center justify-center">
            <ActivityIndicator size="large" color="#18181B" />
          </View>
        ) : (
          <View className="mt-[18px] gap-[14px]">
            {ratees.map((r) => {
              const isNoShow = Boolean(noShows[r.userId]);
              const selectedLevel = levels[r.userId] ?? 4;

              return (
                <View
                  key={r.userId}
                  className="rounded-[22px] bg-surface p-[18px]"
                  style={{ borderCurve: "continuous", boxShadow: shadows.card }}
                >
                  <View className="flex-row items-center justify-between gap-[10px]">
                    <PressableScale
                      scaleTo={0.97}
                      onPress={() =>
                        router.push({
                          pathname: "/player/[id]" as any,
                          params: { id: r.userId },
                        })
                      }
                    >
                      <View className="flex-row items-center gap-[10px]">
                        <BrandAvatar userId={r.userId} size={36} />
                        <Text className="font-manrope-bold text-[16px] text-ink">
                          {r.displayName}
                        </Text>
                      </View>
                    </PressableScale>
                    <Badge tone={isNoShow ? "danger" : "apricot"}>
                      {isNoShow
                        ? "No-show flagged"
                        : `Lvl ${selectedLevel} · ${SKILL_LABELS[selectedLevel]}`}
                    </Badge>
                  </View>

                  {/* No-Show Toggle */}
                  <PressableScale
                    accessibilityRole="switch"
                    accessibilityState={{ checked: isNoShow }}
                    scaleTo={0.98}
                    onPress={() =>
                      setNoShows((prev) => ({ ...prev, [r.userId]: !isNoShow }))
                    }
                  >
                    <View
                      className={`mt-[14px] flex-row items-center justify-between rounded-[14px] p-[12px] ${
                        isNoShow ? "bg-[#FEE2E2]" : "bg-surface-subtle"
                      }`}
                    >
                      <Text
                        className={`font-manrope-semibold text-[13px] ${
                          isNoShow ? "text-[#991B1B]" : "text-ink-secondary"
                        }`}
                      >
                        Didn&apos;t show up
                      </Text>
                      <View
                        className="h-[24px] w-[44px] justify-center rounded-pill"
                        style={{
                          backgroundColor: isNoShow ? "#DC2626" : "#D4D4D8",
                        }}
                      >
                        <View
                          className="h-[18px] w-[18px] rounded-pill bg-white"
                          style={{
                            transform: [{ translateX: isNoShow ? 23 : 3 }],
                            boxShadow: shadows.switchThumb,
                          }}
                        />
                      </View>
                    </View>
                  </PressableScale>

                  {isNoShow ? (
                    <Text className="mt-[10px] font-manrope text-[12px] leading-[17px] text-[#DC2626]">
                      No-shows are only recorded when most players in the match report them.
                    </Text>
                  ) : (
                    <>
                      <Text className="mt-[14px] mb-[10px] font-manrope-semibold text-[12px] text-ink-secondary">
                        Badminton level played today (1–7)
                      </Text>
                      <View className="flex-row flex-wrap gap-[8px]">
                        {[1, 2, 3, 4, 5, 6, 7].map((lvl) => (
                          <Chip
                            key={lvl}
                            selected={selectedLevel === lvl}
                            onPress={() =>
                              setLevels((prev) => ({ ...prev, [r.userId]: lvl }))
                            }
                          >
                            {lvl}
                          </Chip>
                        ))}
                      </View>
                    </>
                  )}
                </View>
              );
            })}
          </View>
        )}

        <View className="mt-[24px]">
          <Button
            size="lg"
            variant="primary"
            fullWidth
            disabled={submitting || loading || ratees.length === 0}
            onPress={() => void handleSubmit()}
          >
            {submitting ? "Submitting..." : "Submit anonymous ratings"}
          </Button>
        </View>
      </ScrollView>
    </View>
  );
}
