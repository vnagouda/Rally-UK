import { router, useLocalSearchParams } from "expo-router";
import { type ComponentRef, useEffect, useRef, useState } from "react";
import { Keyboard, Pressable, Text, TextInput, View, ActivityIndicator } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { getHoveringTopBarScrollPadding, HoveringTopBar } from "../components/ds/HoveringTopBar";
import { IconButton } from "../components/ds/IconButton";
import { KeyboardAwareScroll } from "../components/ds/KeyboardAwareScroll";
import { CheckIcon, ChevronLeftIcon } from "../components/ds/icons";
import { shadows } from "../components/ds/shadows";
import { apiRequest } from "../lib/apiClient";
import { saveTokens } from "../lib/tokenStorage";
import { onboardingStore } from "../lib/onboardingStore";
import { profileStore } from "../lib/profileStore";

const OTP_LENGTH = 6;

export default function OtpScreen() {
  const insets = useSafeAreaInsets();
  const { phone } = useLocalSearchParams<{ phone?: string }>();
  const [otp, setOtp] = useState<string[]>(Array(OTP_LENGTH).fill(""));
  const [focusedIndex, setFocusedIndex] = useState<number | null>(null);
  const [verified, setVerified] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [resendCooldown, setResendCooldown] = useState(30);
  const inputs = useRef<Array<ComponentRef<typeof TextInput> | null>>([]);

  const phoneDisplay = phone || onboardingStore.getState().phone || "…";

  // 30s resend countdown
  useEffect(() => {
    if (resendCooldown <= 0) return;
    const interval = setInterval(() => {
      setResendCooldown((prev) => prev - 1);
    }, 1000);
    return () => clearInterval(interval);
  }, [resendCooldown]);

  const verifyCode = async (codeString: string) => {
    setLoading(true);
    setErrorMessage("");

    try {
      const res = await apiRequest("/v1/auth/otp/verify", {
        method: "POST",
        body: JSON.stringify({
          phone: phoneDisplay,
          code: codeString,
        }),
      });

      if (res.status === 200 && res.data) {
        await saveTokens({
          accessToken: res.data.accessToken,
          refreshToken: res.data.refreshToken,
        });

        onboardingStore.update({
          isNewUser: res.data.isNewUser,
        });

        if (res.data.user?.id) {
          profileStore.updateProfile({
            userId: res.data.user.id,
            ...(res.data.user.firstName ? { firstName: res.data.user.firstName } : {}),
            ...(res.data.user.lastName ? { lastName: res.data.user.lastName } : {}),
          });
        }

        if (!res.data.isNewUser) {
          try {
            const meRes = await apiRequest<{ user?: any }>("/v1/me");
            if (meRes.data?.user) {
              const u = meRes.data.user;
              profileStore.updateProfile({
                userId: u.id || profileStore.getProfile().userId,
                firstName: u.firstName || "",
                lastName: u.lastName || "",
                email: u.email || "",
                bio: u.bio || "",
                selfLevel: u.selfLevel ?? 4,
                effectiveLevel: u.effectiveLevel ?? u.selfLevel ?? 4,
                preferredFormat: u.preferredFormat ?? "both",
                onboarded: Boolean(u.firstName),
              });
            }
            const memRes = await apiRequest<{ memberships?: any[] }>("/v1/me/memberships");
            const activeMem =
              memRes.data?.memberships?.find((m: any) => m.status === "active") ||
              memRes.data?.memberships?.[0];
            if (activeMem) {
              profileStore.updateProfile({
                clubMembership: {
                  clubId: activeMem.clubId || "club_wrfc",
                  clubName: activeMem.clubName || "WRFC",
                  membershipNumber: activeMem.membershipNumber,
                  status: activeMem.status || "active",
                },
              });
            }
          } catch {}
        }

        setVerified(true);

        setTimeout(() => {
          if (res.data.isNewUser) {
            router.replace("/onboarding/profile" as any);
          } else {
            router.replace("/(main)/games" as any);
          }
        }, 700);
      } else {
        setErrorMessage(res.error?.message || "Invalid verification code");
        setOtp(Array(OTP_LENGTH).fill(""));
        inputs.current[0]?.focus();
      }
    } catch {
      setErrorMessage("Network error verifying code. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleChange = (index: number, value: string) => {
    const digits = value.replace(/\D/g, "").slice(0, OTP_LENGTH - index);
    const next = [...otp];
    if (!digits) {
      next[index] = "";
      setOtp(next);
      return;
    }
    digits.split("").forEach((digit, offset) => {
      next[index + offset] = digit;
    });
    setOtp(next);
    inputs.current[Math.min(index + digits.length, OTP_LENGTH - 1)]?.focus();

    if (next.every((d) => d !== "")) {
      Keyboard.dismiss();
      void verifyCode(next.join(""));
    }
  };

  const handleKeyPress = (index: number, key: string) => {
    if (key === "Backspace" && !otp[index] && index > 0) {
      inputs.current[index - 1]?.focus();
    }
  };

  const handleResend = async () => {
    if (resendCooldown > 0) return;
    setOtp(Array(OTP_LENGTH).fill(""));
    setErrorMessage("");
    setResendCooldown(30);

    await apiRequest("/v1/auth/otp/send", {
      method: "POST",
      body: JSON.stringify({ phone: phoneDisplay }),
    });
  };

  return (
    <KeyboardAwareScroll
      header={
        <HoveringTopBar horizontalPadding={24}>
          <IconButton label="Back" variant="elevated" onPress={() => router.back()}>
            <ChevronLeftIcon color="#111113" />
          </IconButton>
        </HoveringTopBar>
      }
      contentContainerStyle={{
        flexGrow: 1,
        paddingHorizontal: 24,
        paddingTop: getHoveringTopBarScrollPadding(insets.top, 18),
        paddingBottom: 40,
      }}
    >
      <View className="items-center">
        <Text className="mb-[8px] text-center font-manrope-extrabold text-[28px] leading-[36px] tracking-[-0.56px] text-ink">
          Enter the code
        </Text>
        <Text
          className="mb-[32px] text-center font-manrope text-[15px] leading-[23px] text-ink-secondary"
          style={{ fontVariant: ["tabular-nums"] }}
        >
          We sent a code to {phoneDisplay}
        </Text>

        {!verified ? (
          <>
            <View className="mb-[24px] flex-row justify-center gap-[10px]">
              {otp.map((digit, index) => (
                <TextInput
                  key={index}
                  ref={(ref) => {
                    inputs.current[index] = ref;
                  }}
                  value={digit}
                  onChangeText={(value) => handleChange(index, value)}
                  onKeyPress={({ nativeEvent }) =>
                    handleKeyPress(index, nativeEvent.key)
                  }
                  onFocus={() => setFocusedIndex(index)}
                  onBlur={() =>
                    setFocusedIndex((current) =>
                      current === index ? null : current,
                    )
                  }
                  keyboardType="number-pad"
                  autoComplete="one-time-code"
                  textContentType="oneTimeCode"
                  textAlign="center"
                  className="h-[58px] w-[46px] rounded-[16px] bg-surface-raised text-center font-manrope-bold text-[24px] text-ink"
                  style={[
                    {
                      textAlignVertical: "center",
                      paddingVertical: 0,
                      borderCurve: "continuous",
                      fontVariant: ["tabular-nums"],
                    },
                    {
                      boxShadow:
                        focusedIndex === index
                          ? `${shadows.focusRing}, ${shadows.pill}`
                          : shadows.pill,
                    },
                  ]}
                />
              ))}
            </View>

            {loading ? (
              <ActivityIndicator className="mb-[16px]" color="#EA580C" />
            ) : null}

            {errorMessage ? (
              <Text selectable className="mb-[16px] text-center font-manrope text-[13px] text-status-error">
                {errorMessage}
              </Text>
            ) : null}

            <Pressable
              accessibilityRole="button"
              hitSlop={8}
              className="min-h-[44px] items-center justify-center px-[16px]"
              onPress={handleResend}
              disabled={resendCooldown > 0}
            >
              <Text
                className={`font-manrope-semibold text-[14px] ${
                  resendCooldown > 0 ? "text-ink-muted" : "text-apricot"
                }`}
                style={{ fontVariant: ["tabular-nums"] }}
              >
                {resendCooldown > 0
                  ? `Resend code in ${resendCooldown}s`
                  : "Resend code"}
              </Text>
            </Pressable>
          </>
        ) : (
          <View className="items-center gap-[12px] pt-[12px]">
            <View className="h-[56px] w-[56px] items-center justify-center rounded-pill bg-emerald-subtle">
              <CheckIcon color="#16A34A" size={28} />
            </View>
            <Text className="font-manrope-bold text-[17px] text-ink">
              You're in
            </Text>
          </View>
        )}
      </View>
    </KeyboardAwareScroll>
  );
}
