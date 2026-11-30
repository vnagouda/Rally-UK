import React, { type ComponentRef, useEffect, useRef, useState } from "react";
import { Text, TextInput, View } from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AppleLogoIcon, GoogleLogoIcon } from "../../components/ds/AuthProviderButtons";
import { Button } from "../../components/ds/Button";
import { DateOfBirthPicker } from "../../components/ds/DateOfBirthPicker";
import { getHoveringTopBarScrollPadding, HoveringTopBar } from "../../components/ds/HoveringTopBar";
import { IconButton } from "../../components/ds/IconButton";
import { Switch } from "../../components/ds/Switch";
import {
  KeyboardAwareScroll,
  triggerKeyboardScrollIntoView,
} from "../../components/ds/KeyboardAwareScroll";
import { ChevronLeftIcon } from "../../components/ds/icons";
import { shadows } from "../../components/ds/shadows";
import { apiRequest } from "../../lib/apiClient";
import { onboardingStore, useOnboardingState } from "../../lib/onboardingStore";
import { profileStore } from "../../lib/profileStore";

type ProfileField = "firstName" | "lastName" | "email" | "bio";

function checkIsAdult(dobIso: string): boolean {
  const dob = new Date(dobIso);
  if (isNaN(dob.getTime())) return false;
  const today = new Date();
  let age = today.getFullYear() - dob.getFullYear();
  const m = today.getMonth() - dob.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < dob.getDate())) {
    age--;
  }
  return age >= 18;
}

export default function ProfileScreen() {
  const insets = useSafeAreaInsets();
  const onboarding = useOnboardingState();
  const [firstName, setFirstName] = useState(onboarding.firstName || "");
  const [lastName, setLastName] = useState(onboarding.lastName || "");
  const [dob, setDob] = useState(onboarding.dateOfBirth || "");
  const [ageConfirmed18Plus, setAgeConfirmed18Plus] = useState(true);
  const [email, setEmail] = useState(onboarding.email || "");
  const [bio, setBio] = useState("");
  const [focusedField, setFocusedField] = useState<ProfileField | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const lastNameRef = useRef<ComponentRef<typeof TextInput> | null>(null);
  const emailRef = useRef<ComponentRef<typeof TextInput> | null>(null);
  const bioRef = useRef<ComponentRef<typeof TextInput> | null>(null);

  // Sync pre-filled OAuth / hydrated draft values if SecureStore hydration completes after mount
  useEffect(() => {
    if (!firstName && onboarding.firstName) {
      setFirstName(onboarding.firstName);
    }
    if (!lastName && onboarding.lastName) {
      setLastName(onboarding.lastName);
    }
    if (!email && onboarding.email) {
      setEmail(onboarding.email);
    }
    if (onboarding.dateOfBirth && dob === "1998-05-15") {
      setDob(onboarding.dateOfBirth);
    }
  }, [onboarding.firstName, onboarding.lastName, onboarding.email, onboarding.dateOfBirth]);

  // No arbitrary character-count constraint on first/last name — any name input allows continuing
  // DOB is optional as long as 18+ eligibility is confirmed (Option A, R-SAF-1)
  const hasAnyName = firstName.trim().length > 0 || lastName.trim().length > 0;
  const hasDob = dob.trim().length === 10;
  const isValid = hasAnyName && (hasDob || ageConfirmed18Plus);

  const authProvider = onboarding.authProvider || profileStore.getProfile().authProvider;
  const isOAuth = authProvider === "google" || authProvider === "apple";

  const handleContinue = async () => {
    const cleanFirst = firstName.trim() || lastName.trim() || "Player";
    const cleanLast = lastName.trim();

    if (hasDob && !checkIsAdult(dob)) {
      setErrorMessage("Not eligible — Rally is for players aged 18 and over.");
      // Trigger API check to record safeguarding lockout
      await apiRequest("/v1/me", {
        method: "PATCH",
        body: JSON.stringify({
          firstName: cleanFirst,
          lastName: cleanLast,
          dateOfBirth: dob,
          email: email || undefined,
          bio: bio || undefined,
        }),
      });
      return;
    }

    if (!hasDob && !ageConfirmed18Plus) {
      setErrorMessage("Not eligible — Rally is for players aged 18 and over.");
      return;
    }

    setSubmitting(true);
    setErrorMessage("");

    try {
      const res = await apiRequest<{
        user?: { id?: string; firstName?: string; lastName?: string };
      }>("/v1/me", {
        method: "PATCH",
        body: JSON.stringify({
          firstName: cleanFirst,
          lastName: cleanLast,
          ...(hasDob ? { dateOfBirth: dob } : {}),
          ageConfirmed18Plus: true,
          email: email.trim() || undefined,
          bio: bio.trim() || undefined,
        }),
      });

      if (res.status === 200) {
        onboardingStore.update({
          firstName: cleanFirst,
          lastName: cleanLast,
          ...(hasDob ? { dateOfBirth: dob } : {}),
          email: email.trim(),
        });
        profileStore.updateProfile({
          firstName: cleanFirst,
          lastName: cleanLast,
          ...(hasDob ? { dateOfBirth: dob } : {}),
          email: email.trim() || undefined,
          bio: bio.trim() || undefined,
          userId: res.data?.user?.id || profileStore.getProfile().userId,
        });
        router.push("/onboarding/level" as any);
      } else {
        setErrorMessage(res.error?.message || "Failed to update profile.");
      }
    } catch {
      setErrorMessage("Network error updating profile.");
    } finally {
      setSubmitting(false);
    }
  };

  const inputShadow = (field: ProfileField) =>
    focusedField === field ? `${shadows.focusRing}, ${shadows.pill}` : shadows.pill;

  return (
    <KeyboardAwareScroll
      header={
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
                1 of 3
              </Text>
            </View>
          </View>
        </HoveringTopBar>
      }
      contentContainerStyle={{
        paddingHorizontal: 24,
        paddingTop: getHoveringTopBarScrollPadding(insets.top, 14),
        paddingBottom: 40,
      }}
    >
      <Text className="mb-[8px] font-manrope-extrabold text-[28px] leading-[36px] tracking-[-0.56px] text-ink">
        Create your profile
      </Text>
      <Text className="mb-[14px] font-manrope text-[15px] leading-[23px] text-ink-secondary">
        Tell other players your name and verify you're 18+.
      </Text>

      {isOAuth ? (
        <View
          className="mb-[22px] flex-row items-center gap-[8px] self-start rounded-pill bg-surface-raised px-[14px] py-[7px]"
          style={{ boxShadow: shadows.pill }}
        >
          {authProvider === "apple" ? (
            <AppleLogoIcon size={14} color="#111113" />
          ) : (
            <GoogleLogoIcon size={14} />
          )}
          <Text className="font-manrope-semibold text-[12px] text-ink">
            {authProvider === "apple" ? "Signed in with Apple" : "Signed in with Google"}
          </Text>
        </View>
      ) : (
        <View className="mb-[14px]" />
      )}

      <View className="gap-[16px]">
        <View className="gap-[6px]">
          <Text className="font-manrope-semibold text-[13px] text-ink-secondary">
            First name
          </Text>
          <TextInput
            className="h-[52px] rounded-[16px] bg-surface-raised px-[16px] font-manrope-semibold text-[16px] text-ink"
            style={{ borderCurve: "continuous", boxShadow: inputShadow("firstName") }}
            placeholder="e.g. David"
            placeholderTextColor="#8E8E93"
            returnKeyType="next"
            blurOnSubmit={false}
            onFocus={() => setFocusedField("firstName")}
            onBlur={() => setFocusedField((curr) => (curr === "firstName" ? null : curr))}
            onSubmitEditing={() => lastNameRef.current?.focus()}
            value={firstName}
            onChangeText={setFirstName}
          />
        </View>

        <View className="gap-[6px]">
          <Text className="font-manrope-semibold text-[13px] text-ink-secondary">
            Last name
          </Text>
          <TextInput
            ref={lastNameRef}
            className="h-[52px] rounded-[16px] bg-surface-raised px-[16px] font-manrope-semibold text-[16px] text-ink"
            style={{ borderCurve: "continuous", boxShadow: inputShadow("lastName") }}
            placeholder="e.g. Smith"
            placeholderTextColor="#8E8E93"
            returnKeyType="next"
            blurOnSubmit={false}
            onFocus={() => setFocusedField("lastName")}
            onBlur={() => setFocusedField((curr) => (curr === "lastName" ? null : curr))}
            onSubmitEditing={() => emailRef.current?.focus()}
            value={lastName}
            onChangeText={setLastName}
          />
        </View>

        <View className="gap-[8px]">
          <Text className="font-manrope-semibold text-[13px] text-ink-secondary">
            Date of birth (optional)
          </Text>
          <DateOfBirthPicker value={dob} onChange={setDob} />
          <View
            className="mt-[4px] flex-row items-center justify-between gap-[12px] rounded-[16px] bg-surface-raised px-[16px] py-[12px]"
            style={{ borderCurve: "continuous", boxShadow: shadows.pill }}
          >
            <View className="flex-1">
              <Text className="font-manrope-semibold text-[14px] text-ink">
                I confirm I am 18 or older
              </Text>
              <Text className="mt-[2px] font-manrope text-[12px] text-ink-muted">
                Required to play on Rally (Option A safeguarding policy).
              </Text>
            </View>
            <Switch
              checked={ageConfirmed18Plus}
              onChange={(val) => {
                setAgeConfirmed18Plus(val);
                if (!val && !hasDob) {
                  setErrorMessage("Not eligible — Rally is for players aged 18 and over.");
                } else {
                  setErrorMessage("");
                }
              }}
            />
          </View>
        </View>

        <View className="gap-[6px]">
          <Text className="font-manrope-semibold text-[13px] text-ink-secondary">
            Email (optional)
          </Text>
          <TextInput
            ref={emailRef}
            className="h-[52px] rounded-[16px] bg-surface-raised px-[16px] font-manrope-semibold text-[16px] text-ink"
            style={{ borderCurve: "continuous", boxShadow: inputShadow("email") }}
            placeholder="david@example.co.uk"
            placeholderTextColor="#8E8E93"
            keyboardType="email-address"
            autoCapitalize="none"
            returnKeyType="next"
            blurOnSubmit={false}
            onFocus={() => {
              setFocusedField("email");
              triggerKeyboardScrollIntoView();
            }}
            onBlur={() => setFocusedField((curr) => (curr === "email" ? null : curr))}
            onSubmitEditing={() => bioRef.current?.focus()}
            value={email}
            onChangeText={setEmail}
          />
        </View>

        <View className="gap-[6px]">
          <Text className="font-manrope-semibold text-[13px] text-ink-secondary">
            Bio (optional)
          </Text>
          <TextInput
            ref={bioRef}
            className="h-[52px] rounded-[16px] bg-surface-raised px-[16px] font-manrope-semibold text-[16px] text-ink"
            style={{ borderCurve: "continuous", boxShadow: inputShadow("bio") }}
            placeholder="e.g. Regular badminton player at WRFC"
            placeholderTextColor="#8E8E93"
            returnKeyType="done"
            onFocus={() => {
              setFocusedField("bio");
              triggerKeyboardScrollIntoView();
            }}
            onBlur={() => setFocusedField((curr) => (curr === "bio" ? null : curr))}
            maxLength={200}
            value={bio}
            onChangeText={setBio}
          />
        </View>

        {errorMessage ? (
          <Text selectable className="font-manrope text-[13px] text-status-error">
            {errorMessage}
          </Text>
        ) : null}
      </View>

      <View className="mt-[36px]">
        <Button
          variant="primary"
          size="lg"
          fullWidth
          disabled={!isValid || submitting}
          onPress={handleContinue}
        >
          {submitting ? "Saving..." : "Continue"}
        </Button>
      </View>
    </KeyboardAwareScroll>
  );
}
