import { router } from "expo-router";
import { type ComponentRef, useRef, useState } from "react";
import { Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "../../components/ds/Button";
import { Chip } from "../../components/ds/Chip";
import { getHoveringTopBarScrollPadding, HoveringTopBar } from "../../components/ds/HoveringTopBar";
import { IconButton } from "../../components/ds/IconButton";
import { KeyboardAwareScroll, triggerKeyboardScrollIntoView } from "../../components/ds/KeyboardAwareScroll";
import { ChevronLeftIcon } from "../../components/ds/icons";
import { shadows } from "../../components/ds/shadows";
import { apiRequest } from "../../lib/apiClient";
import { profileStore } from "../../lib/profileStore";

const SKILL_NAMES: Record<number, string> = {
  1: "Beginner",
  2: "Recreational",
  3: "Improver",
  4: "Intermediate",
  5: "Upper Int.",
  6: "Advanced",
  7: "County / Pro",
};

type FocusField = "firstName" | "lastName" | "email" | "bio" | null;

export default function EditProfileScreen() {
  const insets = useSafeAreaInsets();
  const initial = profileStore.getProfile();
  const [firstName, setFirstName] = useState(initial.firstName || "");
  const [lastName, setLastName] = useState(initial.lastName || "");
  const [email, setEmail] = useState(initial.email || "");
  const [bio, setBio] = useState(initial.bio || "");
  const [level, setLevel] = useState<number>(Math.round(initial.selfLevel || 4));
  const [preferredFormat, setPreferredFormat] = useState<"doubles" | "singles" | "both">(
    initial.preferredFormat || "both",
  );
  const [focusedField, setFocusedField] = useState<FocusField>(null);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "warning" | "error"; text: string } | null>(null);
  const lastNameRef = useRef<ComponentRef<typeof TextInput> | null>(null);
  const emailRef = useRef<ComponentRef<typeof TextInput> | null>(null);
  const bioRef = useRef<ComponentRef<typeof TextInput> | null>(null);

  const handleSave = async () => {
    if (!firstName.trim() && !lastName.trim()) {
      setFeedback({ type: "error", text: "Please enter a name." });
      return;
    }

    const cleanFirst = firstName.trim() || lastName.trim() || "Player";
    const cleanLast = lastName.trim();

    setSaving(true);
    setFeedback(null);
    try {
      const pRes = await apiRequest<{ user?: any }>("/v1/me", {
        method: "PATCH",
        body: JSON.stringify({
          firstName: cleanFirst,
          lastName: cleanLast,
          email: email.trim() || undefined,
          bio: bio.trim(),
        }),
      });
      if (pRes.error) {
        setFeedback({ type: "error", text: pRes.error.message });
        return;
      }

      profileStore.updateProfile({
        firstName: cleanFirst,
        lastName: cleanLast,
        email: email.trim() || undefined,
        bio: bio.trim(),
      });

      const currentSelfLevel = Math.round(profileStore.getProfile().selfLevel || 4);
      const currentFormat = profileStore.getProfile().preferredFormat || "both";
      if (level !== currentSelfLevel || preferredFormat !== currentFormat) {
        const lRes = await apiRequest<{
          selfLevel?: number;
          effectiveLevel?: number;
          preferredFormat?: "doubles" | "singles" | "both";
        }>("/v1/me/sports/badminton/level", {
          method: "PUT",
          body: JSON.stringify({ level, preferredFormat }),
        });

        if (lRes.error && lRes.error.code === "COOLDOWN_ACTIVE") {
          setFeedback({
            type: "warning",
            text: `Profile details saved! Skill level unchanged: ${lRes.error.message}`,
          });
          setTimeout(() => router.back(), 1500);
          return;
        }
        if (lRes.error) {
          setFeedback({ type: "error", text: lRes.error.message });
          return;
        }

        profileStore.updateProfile({
          selfLevel: lRes.data?.selfLevel ?? level,
          effectiveLevel: lRes.data?.effectiveLevel ?? level,
          preferredFormat: lRes.data?.preferredFormat ?? preferredFormat,
        });
      }

      setFeedback({
        type: "success",
        text: "Profile updated! Syncing across Rally...",
      });
      setTimeout(() => router.back(), 700);
    } catch (e: any) {
      setFeedback({
        type: "error",
        text: e.message || "Could not save profile changes.",
      });
    } finally {
      setSaving(false);
    }
  };

  const getInputBoxStyle = (field: FocusField) => ({
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    borderCurve: "continuous" as const,
    boxShadow: focusedField === field ? `${shadows.focusRing}, ${shadows.pill}` : shadows.pill,
  });

  return (
    <KeyboardAwareScroll
      header={
        <HoveringTopBar horizontalPadding={20}>
          <View className="flex-row items-center gap-[12px]">
            <IconButton label="Back" variant="elevated" onPress={() => router.back()}>
              <ChevronLeftIcon color="#111113" />
            </IconButton>
            <Text className="font-manrope-extrabold text-[22px] tracking-[-0.4px] text-ink">
              Edit profile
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
        Only your first name and last initial are shown publicly to other players.
      </Text>

      {feedback && (
        <View
          className="mt-[14px] rounded-[16px] p-[14px]"
          style={{
            borderCurve: "continuous",
            backgroundColor:
              feedback.type === "error"
                ? "#FEE2E2"
                : feedback.type === "warning"
                  ? "#FEF3C7"
                  : "#DCFCE7",
          }}
        >
          <Text
            className="font-manrope-semibold text-[13px] leading-[18px]"
            style={{
              color:
                feedback.type === "error"
                  ? "#991B1B"
                  : feedback.type === "warning"
                    ? "#92400E"
                    : "#15803D",
            }}
          >
            {feedback.text}
          </Text>
        </View>
      )}

      <View className="mt-[22px] gap-[16px]">
        <View>
          <Text className="mb-[6px] font-manrope-semibold text-[13px] text-ink-secondary">
            First name
          </Text>
          <View style={getInputBoxStyle("firstName")}>
            <TextInput
              value={firstName}
              onChangeText={setFirstName}
              placeholder="First name"
              placeholderTextColor="#8E8E93"
              returnKeyType="next"
              blurOnSubmit={false}
              onFocus={() => setFocusedField("firstName")}
              onBlur={() => setFocusedField((prev) => (prev === "firstName" ? null : prev))}
              onSubmitEditing={() => lastNameRef.current?.focus()}
              className="px-[14px] py-[13px] font-manrope text-[15px] text-ink"
            />
          </View>
        </View>

        <View>
          <Text className="mb-[6px] font-manrope-semibold text-[13px] text-ink-secondary">
            Last name (private)
          </Text>
          <View style={getInputBoxStyle("lastName")}>
            <TextInput
              ref={lastNameRef}
              value={lastName}
              onChangeText={setLastName}
              placeholder="Last name"
              placeholderTextColor="#8E8E93"
              returnKeyType="next"
              blurOnSubmit={false}
              onFocus={() => setFocusedField("lastName")}
              onBlur={() => setFocusedField((prev) => (prev === "lastName" ? null : prev))}
              onSubmitEditing={() => emailRef.current?.focus()}
              className="px-[14px] py-[13px] font-manrope text-[15px] text-ink"
            />
          </View>
        </View>

        <View>
          <Text className="mb-[6px] font-manrope-semibold text-[13px] text-ink-secondary">
            Email address (receipts)
          </Text>
          <View style={getInputBoxStyle("email")}>
            <TextInput
              ref={emailRef}
              value={email}
              onChangeText={setEmail}
              placeholder="you@example.co.uk"
              placeholderTextColor="#8E8E93"
              keyboardType="email-address"
              autoCapitalize="none"
              returnKeyType="next"
              blurOnSubmit={false}
              onFocus={() => {
                setFocusedField("email");
                triggerKeyboardScrollIntoView();
              }}
              onBlur={() => setFocusedField((prev) => (prev === "email" ? null : prev))}
              onSubmitEditing={() => bioRef.current?.focus()}
              className="px-[14px] py-[13px] font-manrope text-[15px] text-ink"
            />
          </View>
        </View>

        <View>
          <Text className="mb-[6px] font-manrope-semibold text-[13px] text-ink-secondary">
            Bio
          </Text>
          <View style={getInputBoxStyle("bio")}>
            <TextInput
              ref={bioRef}
              value={bio}
              onChangeText={setBio}
              maxLength={200}
              returnKeyType="done"
              onFocus={() => {
                setFocusedField("bio");
                triggerKeyboardScrollIntoView();
              }}
              onBlur={() => setFocusedField((prev) => (prev === "bio" ? null : prev))}
              placeholder="e.g. Doubles player at WRFC, feather shuttles"
              placeholderTextColor="#8E8E93"
              className="px-[14px] py-[13px] font-manrope text-[15px] text-ink"
            />
          </View>
        </View>

        <View>
          <Text className="mb-[4px] font-manrope-semibold text-[13px] text-ink-secondary">
            Self-assessed badminton level (1–7)
          </Text>
          <Text className="mb-[10px] font-manrope text-[12px] leading-[17px] text-ink-muted">
            Subject to a 14-day cooldown between self-updates. Peer ratings activate your Community level at 3+ raters.
          </Text>
          <View className="flex-row flex-wrap gap-[8px]">
            {[1, 2, 3, 4, 5, 6, 7].map((lvl) => (
              <Chip key={lvl} selected={level === lvl} onPress={() => setLevel(lvl)}>
                Lvl {lvl} · {SKILL_NAMES[lvl]}
              </Chip>
            ))}
          </View>
        </View>

        <View>
          <Text className="mb-[8px] font-manrope-semibold text-[13px] text-ink-secondary">
            Preferred format
          </Text>
          <View className="flex-row flex-wrap gap-[8px]">
            {(["doubles", "singles", "both"] as const).map((fmt) => (
              <Chip
                key={fmt}
                selected={preferredFormat === fmt}
                onPress={() => setPreferredFormat(fmt)}
              >
                {fmt === "doubles" ? "Doubles" : fmt === "singles" ? "Singles" : "Both"}
              </Chip>
            ))}
          </View>
        </View>
      </View>

      <View className="mt-[28px]">
        <Button
          size="lg"
          variant="primary"
          fullWidth
          disabled={saving}
          onPress={() => void handleSave()}
        >
          {saving ? "Saving..." : "Save Changes"}
        </Button>
      </View>
    </KeyboardAwareScroll>
  );
}
