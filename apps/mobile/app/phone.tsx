import { router } from "expo-router";
import { useState } from "react";
import { Image, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AuthProviderButtons } from "../components/ds/AuthProviderButtons";
import { Button } from "../components/ds/Button";
import { getHoveringTopBarScrollPadding, HoveringTopBar } from "../components/ds/HoveringTopBar";
import { IconButton } from "../components/ds/IconButton";
import { KeyboardAwareScroll } from "../components/ds/KeyboardAwareScroll";
import { ChevronLeftIcon } from "../components/ds/icons";
import { shadows } from "../components/ds/shadows";
import { apiRequest } from "../lib/apiClient";
import { type OAuthProvider, signInWithProvider } from "../lib/oauth";
import { onboardingStore } from "../lib/onboardingStore";
import { logos } from "../assets";

function formatUkPhone(input: string): { e164: string | null; valid: boolean } {
  const digits = input.replace(/\D/g, "");
  if (digits.startsWith("07") && digits.length === 11) {
    return { e164: `+44${digits.substring(1)}`, valid: true };
  }
  if (digits.startsWith("447") && digits.length === 12) {
    return { e164: `+${digits}`, valid: true };
  }
  return { e164: null, valid: false };
}

export default function PhoneScreen() {
  const insets = useSafeAreaInsets();
  const [phone, setPhone] = useState("");
  const [focused, setFocused] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [loadingProvider, setLoadingProvider] = useState<OAuthProvider | null>(null);
  const [errorMessage, setErrorMessage] = useState("");

  const { valid, e164 } = formatUkPhone(phone);

  const handleSubmit = async () => {
    if (!valid || !e164) {
      setErrorMessage("Please enter a valid UK mobile number starting with 07");
      return;
    }

    setSubmitting(true);
    setErrorMessage("");

    try {
      const res = await apiRequest("/v1/auth/otp/send", {
        method: "POST",
        body: JSON.stringify({ phone: e164 }),
      });

      if (res.status === 202) {
        onboardingStore.update({ phone: e164, authProvider: "phone" });
        router.push({
          pathname: "/otp",
          params: { phone: e164 },
        });
      } else {
        setErrorMessage(res.error?.message || "Failed to send verification code");
      }
    } catch {
      setErrorMessage("Unable to connect to service. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleOAuth = async (provider: OAuthProvider) => {
    setLoadingProvider(provider);
    setErrorMessage("");
    try {
      const result = await signInWithProvider(provider, { ageConfirmed18Plus: true });
      if (!result.ok && result.error) {
        setErrorMessage(result.error);
      }
    } finally {
      setLoadingProvider(null);
    }
  };

  return (
    <KeyboardAwareScroll
      header={
        <HoveringTopBar horizontalPadding={24}>
          <View className="flex-row items-center justify-between">
            <IconButton label="Back" variant="elevated" onPress={() => router.back()}>
              <ChevronLeftIcon color="#111113" />
            </IconButton>
            <Image
              source={logos["logo-primary-color-light"]}
              style={{ width: 108, height: 32 }}
              resizeMode="contain"
            />
          </View>
        </HoveringTopBar>
      }
      contentContainerStyle={{
        flexGrow: 1,
        paddingHorizontal: 24,
        paddingTop: getHoveringTopBarScrollPadding(insets.top, 14),
        paddingBottom: 32,
      }}
    >
      <View className="flex-1">
        <Text className="mb-[8px] font-manrope-extrabold text-[28px] leading-[36px] tracking-[-0.56px] text-ink">
          What's your number?
        </Text>
        <Text className="mb-[32px] font-manrope text-[15px] leading-[23px] text-ink-secondary">
          We'll text you a 6-digit code to confirm it's you.
        </Text>

        <View className="gap-[8px]">
          <Text className="font-manrope-semibold text-[13px] text-ink-secondary">
            UK mobile number
          </Text>
          <View
            className="h-[56px] flex-row items-center gap-[12px] rounded-[16px] bg-surface-raised px-[14px]"
            style={{
              borderCurve: "continuous",
              boxShadow: focused
                ? `${shadows.focusRing}, ${shadows.card}`
                : shadows.card,
            }}
          >
            <View className="rounded-pill bg-surface-sunken px-[12px] py-[6px]">
              <Text
                className="font-manrope-bold text-[13px] text-ink"
                style={{ fontVariant: ["tabular-nums"] }}
              >
                UK +44
              </Text>
            </View>
            <TextInput
              className="flex-1 font-manrope-semibold text-[16px] text-ink"
              placeholder="7123 456789"
              placeholderTextColor="#8E8E93"
              keyboardType="phone-pad"
              value={phone}
              onChangeText={(t) => {
                setPhone(t);
                setErrorMessage("");
              }}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              autoFocus
            />
          </View>
          {errorMessage ? (
            <Text selectable className="mt-[4px] font-manrope text-[13px] text-status-error">
              {errorMessage}
            </Text>
          ) : null}
        </View>

        <View className="mt-auto pt-[28px]">
          <Text className="mb-[16px] text-center font-manrope text-[12px] leading-[18px] text-ink-muted">
            By continuing, you confirm you are 18+ and agree to Rally's Terms of Service and Privacy Policy.
          </Text>
          <Button
            variant="primary"
            size="lg"
            fullWidth
            disabled={!valid || submitting || loadingProvider !== null}
            onPress={handleSubmit}
          >
            {submitting ? "Sending code..." : "Send Code"}
          </Button>

          {/* Divider + Social Sign-In Options (Apple Guideline 4.8) */}
          <View className="my-[20px] flex-row items-center gap-[12px]">
            <View className="h-[1px] flex-1 bg-surface-sunken" />
            <Text className="font-manrope-semibold text-[12px] text-ink-muted">
              or continue with
            </Text>
            <View className="h-[1px] flex-1 bg-surface-sunken" />
          </View>

          <AuthProviderButtons
            showPhoneButton={false}
            onApplePress={() => void handleOAuth("apple")}
            onGooglePress={() => void handleOAuth("google")}
            loadingProvider={loadingProvider}
            disabled={submitting}
          />
        </View>
      </View>
    </KeyboardAwareScroll>
  );
}
