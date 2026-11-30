import { router, useFocusEffect } from "expo-router";
import { type ComponentRef, useCallback, useRef, useState } from "react";
import { Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Badge } from "../components/ds/Badge";
import { BrandAvatar } from "../components/ds/BrandWidgets";
import { Button } from "../components/ds/Button";
import { getHoveringTopBarScrollPadding, HoveringTopBar } from "../components/ds/HoveringTopBar";
import { IconButton } from "../components/ds/IconButton";
import { KeyboardAwareScroll, triggerKeyboardScrollIntoView } from "../components/ds/KeyboardAwareScroll";
import { SilkWaveHero } from "../components/ds/SilkWaveHero";
import { ChevronLeftIcon } from "../components/ds/icons";
import { shadows } from "../components/ds/shadows";
import { apiRequest } from "../lib/apiClient";
import { profileStore, useProfile } from "../lib/profileStore";

interface MembershipDto {
  id: string;
  clubId: string;
  membershipNumber: string;
  surname: string;
  status: "pending" | "active" | "rejected" | "expired";
  expiresAt?: string;
}

export default function ClubMembershipScreen() {
  const insets = useSafeAreaInsets();
  const profile = useProfile();
  const [membershipNumber, setMembershipNumber] = useState("");
  const [surname, setSurname] = useState(profile.lastName || "");
  const [focusedField, setFocusedField] = useState<"number" | "surname" | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [memberships, setMemberships] = useState<MembershipDto[]>([]);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const surnameRef = useRef<ComponentRef<typeof TextInput> | null>(null);

  const loadMemberships = useCallback(async () => {
    try {
      const res = await apiRequest<{ memberships?: MembershipDto[] }>("/v1/me/memberships");
      if (res.data?.memberships) {
        setMemberships(res.data.memberships);
        const active =
          res.data.memberships.find((m) => m.status === "active") || res.data.memberships[0];
        if (active) {
          profileStore.updateProfile({
            clubMembership: {
              clubId: active.clubId || "club_wrfc",
              clubName: "WRFC",
              membershipNumber: active.membershipNumber,
              status: active.status,
            },
          });
        }
      }
    } catch {
      // Offline preview
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadMemberships();
    }, [loadMemberships])
  );

  const handleLink = async () => {
    if (!membershipNumber.trim() || !surname.trim()) {
      setFeedback({
        type: "error",
        text: "Enter both your WRFC membership number and surname.",
      });
      return;
    }
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await apiRequest<MembershipDto>("/v1/memberships/link", {
        method: "POST",
        body: JSON.stringify({
          clubId: "club_wrfc",
          membershipNumber: membershipNumber.trim(),
          surname: surname.trim(),
        }),
      });
      if (res.error) {
        setFeedback({ type: "error", text: res.error.message });
        return;
      }
      if (res.data) {
        profileStore.updateProfile({
          clubMembership: {
            clubId: res.data.clubId || "club_wrfc",
            clubName: "WRFC",
            membershipNumber: res.data.membershipNumber,
            status: res.data.status,
          },
        });
      }
      setMembershipNumber("");
      await loadMemberships();
      setFeedback({
        type: "success",
        text:
          res.data?.status === "active"
            ? "Membership verified! Your WRFC £10/hr member rate and 14-day advance window are now active across Rally."
            : "Request submitted to WRFC reception for verification.",
      });
    } catch (e: any) {
      setFeedback({ type: "error", text: e.message || "Could not link membership." });
    } finally {
      setSubmitting(false);
    }
  };

  const activePass =
    memberships.find((m) => m.status === "active") ||
    memberships[0] ||
    profile.clubMembership;

  const passStatus = activePass?.status;
  const passCode =
    membershipNumber.trim().toUpperCase() ||
    activePass?.membershipNumber ||
    "Visitor Tier";

  const holderName =
    profile.displayName ||
    (profile.firstName
      ? `${profile.firstName}${profile.lastName ? ` ${profile.lastName[0]}.` : ""}`
      : "Rally Player");

  const statusText =
    passStatus === "active"
      ? "WRFC Member · £10/hr Rate"
      : passStatus === "pending"
        ? "Verification Pending"
        : "Visitor · Link Pass Below";

  return (
    <KeyboardAwareScroll
      header={
        <HoveringTopBar horizontalPadding={20}>
          <View className="flex-row items-center gap-[12px]">
            <IconButton label="Back" variant="elevated" onPress={() => router.back()}>
              <ChevronLeftIcon color="#111113" />
            </IconButton>
            <Text className="font-manrope-extrabold text-[22px] tracking-[-0.4px] text-ink">
              Club Membership
            </Text>
          </View>
        </HoveringTopBar>
      }
      contentContainerStyle={{
        paddingTop: getHoveringTopBarScrollPadding(insets.top, 14),
        paddingHorizontal: 20,
        paddingBottom: 48,
      }}
    >
      <Text className="font-manrope text-[14px] leading-[20px] text-ink-secondary">
        Unlock Wimbledon Racquets &amp; Fitness Club £10/hr member court rates and 14-day advance booking.
      </Text>

      {/* Live WRFC Digital Pass Preview */}
      <View
        className="mt-[18px] rounded-[24px]"
        style={{ boxShadow: shadows.raised, borderCurve: "continuous" }}
      >
        <SilkWaveHero variant="ecard" height={172}>
          <View className="flex-1 justify-between p-[20px]">
            <View className="flex-row items-center justify-between gap-[10px]">
              <Text className="font-manrope-extrabold text-[12px] uppercase tracking-[1px] text-white/90">
                WRFC Digital Pass
              </Text>
              <Text
                className="font-manrope-extrabold text-[15px] text-white"
                style={{
                  fontVariant: ["tabular-nums"],
                  textShadowColor: "rgba(24, 24, 27, 0.2)",
                  textShadowOffset: { width: 0, height: 1 },
                  textShadowRadius: 4,
                }}
              >
                {passCode}
              </Text>
            </View>

            <View className="flex-row items-center justify-between gap-[12px]">
              <View className="flex-1 flex-row items-center gap-[12px]">
                <View
                  className="rounded-full bg-white p-[2px]"
                  style={{ boxShadow: shadows.pill }}
                >
                  <BrandAvatar userId={profile.userId || "usr_me"} size={42} />
                </View>
                <View className="flex-1">
                  <Text
                    className="font-manrope-bold text-[17px] text-white"
                    numberOfLines={1}
                    style={{
                      textShadowColor: "rgba(24, 24, 27, 0.22)",
                      textShadowOffset: { width: 0, height: 1 },
                      textShadowRadius: 4,
                    }}
                  >
                    {holderName}
                  </Text>
                  <Text
                    className="mt-[2px] font-manrope-semibold text-[12px] text-white/90"
                    style={{ fontVariant: ["tabular-nums"] }}
                  >
                    Lvl {(profile.effectiveLevel || 4.0).toFixed(1)} · {statusText}
                  </Text>
                </View>
              </View>

              <Badge
                tone={
                  passStatus === "active"
                    ? "emerald"
                    : passStatus === "pending"
                      ? "apricot"
                      : "obsidian"
                }
              >
                {passStatus === "active"
                  ? "Active"
                  : passStatus === "pending"
                    ? "Pending"
                    : "Visitor"}
              </Badge>
            </View>
          </View>
        </SilkWaveHero>
      </View>

      {feedback && (
        <View
          className="mt-[16px] rounded-[16px] p-[14px]"
          style={{
            borderCurve: "continuous",
            backgroundColor: feedback.type === "error" ? "#FEE2E2" : "#DCFCE7",
          }}
        >
          <Text
            className="font-manrope-semibold text-[13px] leading-[18px]"
            style={{ color: feedback.type === "error" ? "#991B1B" : "#15803D" }}
          >
            {feedback.text}
          </Text>
        </View>
      )}

      <View
        className="mt-[18px] gap-[14px] rounded-[24px] bg-surface-raised p-[18px]"
        style={{ boxShadow: shadows.card, borderCurve: "continuous" }}
      >
        <View>
          <Text className="mb-[6px] font-manrope-semibold text-[13px] text-ink-secondary">
            WRFC Membership Number
          </Text>
          <View
            style={{
              backgroundColor: focusedField === "number" ? "#FFFFFF" : "#F8F8FA",
              borderRadius: 14,
              borderCurve: "continuous",
              boxShadow: focusedField === "number" ? shadows.focusRing : "none",
            }}
          >
            <TextInput
              value={membershipNumber}
              onChangeText={setMembershipNumber}
              placeholder="e.g. WRFC-1001"
              placeholderTextColor="#8E8E93"
              autoCapitalize="characters"
              returnKeyType="next"
              blurOnSubmit={false}
              onFocus={() => setFocusedField("number")}
              onBlur={() => setFocusedField((prev) => (prev === "number" ? null : prev))}
              onSubmitEditing={() => surnameRef.current?.focus()}
              className="px-[14px] py-[13px] font-manrope text-[15px] text-ink"
            />
          </View>
        </View>

        <View>
          <Text className="mb-[6px] font-manrope-semibold text-[13px] text-ink-secondary">
            Registered Surname
          </Text>
          <View
            style={{
              backgroundColor: focusedField === "surname" ? "#FFFFFF" : "#F8F8FA",
              borderRadius: 14,
              borderCurve: "continuous",
              boxShadow: focusedField === "surname" ? shadows.focusRing : "none",
            }}
          >
            <TextInput
              ref={surnameRef}
              value={surname}
              onChangeText={setSurname}
              onFocus={() => {
                setFocusedField("surname");
                triggerKeyboardScrollIntoView();
              }}
              onBlur={() => setFocusedField((prev) => (prev === "surname" ? null : prev))}
              placeholder="e.g. Smith"
              placeholderTextColor="#8E8E93"
              returnKeyType="done"
              onSubmitEditing={() => void handleLink()}
              className="px-[14px] py-[13px] font-manrope text-[15px] text-ink"
            />
          </View>
        </View>

        <View className="mt-[4px]">
          <Button
            size="lg"
            variant="primary"
            fullWidth
            disabled={submitting}
            onPress={() => void handleLink()}
          >
            {submitting ? "Verifying..." : "Link WRFC Membership"}
          </Button>
        </View>
      </View>

      {memberships.length > 0 && (
        <View className="mt-[22px] gap-[10px]">
          <Text className="font-manrope-bold text-[16px] text-ink">
            Your Linked Clubs
          </Text>
          {memberships.map((m) => (
            <View
              key={m.id}
              className="flex-row items-center justify-between rounded-[20px] bg-surface-raised p-[16px]"
              style={{ boxShadow: shadows.card, borderCurve: "continuous" }}
            >
              <View>
                <Text
                  className="font-manrope-bold text-[15px] text-ink"
                  style={{ fontVariant: ["tabular-nums"] }}
                >
                  WRFC · #{m.membershipNumber}
                </Text>
                <Text className="mt-[2px] font-manrope text-[13px] text-ink-secondary">
                  {m.surname}
                </Text>
              </View>
              <Badge
                tone={
                  m.status === "active"
                    ? "emerald"
                    : m.status === "rejected"
                      ? "danger"
                      : "apricot"
                }
              >
                {m.status}
              </Badge>
            </View>
          ))}
        </View>
      )}
    </KeyboardAwareScroll>
  );
}
