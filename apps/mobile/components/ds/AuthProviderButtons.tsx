import { useState } from "react";
import { ActivityIndicator, Modal, Pressable, Text, View } from "react-native";
import Svg, { Path } from "react-native-svg";

import { PressableScale } from "./PressableScale";
import { shadows } from "./shadows";
import type { OAuthProvider } from "../../lib/oauth";

export function AppleLogoIcon({
  size = 18,
  color = "#FFFFFF",
}: {
  size?: number;
  color?: string;
}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M16.365 1.43c0 1.14-.493 2.27-1.177 3.08-.744.9-1.99 1.57-2.987 1.57-.12 0-.23-.02-.3-.03-.01-.06-.04-.22-.04-.39 0-1.15.572-2.27 1.206-2.98.804-.94 2.142-1.64 3.248-1.68.03.13.05.28.05.43zm4.565 15.71c-.03.07-.463 1.58-1.518 3.12-.945 1.34-1.94 2.71-3.43 2.71-1.517 0-1.9-.88-3.63-.88-1.698 0-2.302.91-3.67.91-1.377 0-2.332-1.26-3.428-2.8-1.287-1.82-2.323-4.63-2.323-7.28 0-4.28 2.797-6.55 5.552-6.55 1.448 0 2.675.95 3.6.95.865 0 2.222-1.01 3.902-1.01.613 0 2.886.06 4.374 2.19-.13.09-2.383 1.37-2.383 4.19 0 3.26 2.854 4.42 2.955 4.45z"
        fill={color}
      />
    </Svg>
  );
}

export function GoogleLogoIcon({ size = 18 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
        fill="#4285F4"
      />
      <Path
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
        fill="#34A853"
      />
      <Path
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
        fill="#FBBC05"
      />
      <Path
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
        fill="#EA4335"
      />
    </Svg>
  );
}

export function PhoneVectorIcon({
  size = 18,
  color = "#FFFFFF",
}: {
  size?: number;
  color?: string;
}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

interface AuthProviderButtonsProps {
  onApplePress: () => void;
  onGooglePress: () => void;
  onPhonePress?: () => void;
  loadingProvider?: OAuthProvider | null;
  disabled?: boolean;
  showPhoneButton?: boolean;
}

export function AuthProviderButtons({
  onApplePress,
  onGooglePress,
  onPhonePress,
  loadingProvider = null,
  disabled = false,
  showPhoneButton = true,
}: AuthProviderButtonsProps) {
  const isBusy = disabled || loadingProvider !== null;
  const [pendingProvider, setPendingProvider] = useState<OAuthProvider | null>(null);
  const [ineligibleError, setIneligibleError] = useState("");

  const requestOAuth = (provider: OAuthProvider) => {
    setIneligibleError("");
    setPendingProvider(provider);
  };

  const confirm18PlusAndContinue = () => {
    const provider = pendingProvider;
    setPendingProvider(null);
    setIneligibleError("");
    if (provider === "apple") {
      onApplePress();
    } else if (provider === "google") {
      onGooglePress();
    }
  };

  return (
    <View className="gap-[12px]">
      {/* 1. Continue with Apple — Glossy Obsidian (#18181B), 54px capsule (Apple Guideline 4.8) */}
      <PressableScale
        accessibilityLabel="Continue with Apple"
        disabled={isBusy}
        haptic
        onPress={() => requestOAuth("apple")}
      >
        <View
          className="h-[54px] flex-row items-center justify-center gap-[10px] rounded-pill px-[20px]"
          style={{
            backgroundColor: "#18181B",
            boxShadow: shadows.obsidian,
            opacity: isBusy && loadingProvider !== "apple" ? 0.65 : 1,
          }}
        >
          {loadingProvider === "apple" ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <AppleLogoIcon size={19} color="#FFFFFF" />
          )}
          <Text className="font-manrope-bold text-[15px] text-white">
            {loadingProvider === "apple" ? "Signing in with Apple..." : "Continue with Apple"}
          </Text>
        </View>
      </PressableScale>

      {/* 2. Continue with Google — Pure Alabaster (#FFFFFF), 54px elevated capsule */}
      <PressableScale
        accessibilityLabel="Continue with Google"
        disabled={isBusy}
        haptic
        onPress={() => requestOAuth("google")}
      >
        <View
          className="h-[54px] flex-row items-center justify-center gap-[10px] rounded-pill px-[20px]"
          style={{
            backgroundColor: "#FFFFFF",
            boxShadow: shadows.pill,
            opacity: isBusy && loadingProvider !== "google" ? 0.65 : 1,
          }}
        >
          {loadingProvider === "google" ? (
            <ActivityIndicator size="small" color="#111113" />
          ) : (
            <GoogleLogoIcon size={18} />
          )}
          <Text className="font-manrope-bold text-[15px] text-ink">
            {loadingProvider === "google" ? "Signing in with Google..." : "Continue with Google"}
          </Text>
        </View>
      </PressableScale>

      {/* 3. Continue with Phone Number — Warm Apricot (#EA580C), 54px capsule */}
      {showPhoneButton && onPhonePress ? (
        <PressableScale
          accessibilityLabel="Continue with Phone Number"
          disabled={isBusy}
          haptic
          onPress={onPhonePress}
        >
          <View
            className="h-[54px] flex-row items-center justify-center gap-[10px] rounded-pill px-[20px]"
            style={{
              backgroundColor: "#EA580C",
              boxShadow: shadows.apricot,
              opacity: isBusy ? 0.65 : 1,
            }}
          >
            <PhoneVectorIcon size={18} color="#FFFFFF" />
            <Text className="font-manrope-bold text-[15px] text-white">
              Continue with Phone Number
            </Text>
          </View>
        </PressableScale>
      ) : null}

      {/* 18+ Eligibility Gate Modal for Google / Apple Sign-In (Option A, R-SAF-1) */}
      <Modal
        visible={pendingProvider !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setPendingProvider(null)}
      >
        <View
          className="flex-1 items-center justify-center px-[24px]"
          style={{ backgroundColor: "rgba(17, 17, 19, 0.52)" }}
        >
          <View
            className="w-full max-w-[356px] rounded-[28px] bg-surface-raised p-[24px]"
            style={{ borderCurve: "continuous", boxShadow: shadows.raised }}
          >
            <Text className="font-manrope-extrabold text-[20px] tracking-[-0.3px] text-ink">
              Confirm you&apos;re 18+
            </Text>
            <Text className="mt-[8px] font-manrope text-[14px] leading-[20px] text-ink-secondary">
              Rally will read your name and email automatically from{" "}
              {pendingProvider === "apple" ? "Apple" : "Google"} so you can skip manual profile entry. Date of birth is optional as long as you confirm you are aged 18 or over.
            </Text>

            {ineligibleError ? (
              <View
                className="mt-[14px] rounded-[14px] px-[14px] py-[11px]"
                style={{ backgroundColor: "#FEE2E2" }}
              >
                <Text className="font-manrope-semibold text-[13px] leading-[18px] text-[#991B1B]">
                  {ineligibleError}
                </Text>
              </View>
            ) : null}

            <View className="mt-[20px] gap-[10px]">
              <PressableScale
                accessibilityLabel="I confirm I am 18 or older"
                haptic
                onPress={confirm18PlusAndContinue}
              >
                <View
                  className="h-[50px] items-center justify-center rounded-pill px-[20px]"
                  style={{
                    backgroundColor: "#18181B",
                    boxShadow: shadows.obsidian,
                  }}
                >
                  <Text className="font-manrope-bold text-[14px] text-white">
                    I confirm I am 18 or older
                  </Text>
                </View>
              </PressableScale>

              <PressableScale
                accessibilityLabel="I am under 18"
                onPress={() =>
                  setIneligibleError(
                    "Not eligible — Rally is currently for players aged 18 and over."
                  )
                }
              >
                <View
                  className="h-[46px] items-center justify-center rounded-pill bg-surface-sunken px-[16px]"
                >
                  <Text className="font-manrope-semibold text-[13px] text-ink-secondary">
                    I am under 18
                  </Text>
                </View>
              </PressableScale>

              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setPendingProvider(null);
                  setIneligibleError("");
                }}
                className="items-center py-[6px]"
              >
                <Text className="font-manrope-semibold text-[13px] text-ink-muted">
                  Cancel
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}
