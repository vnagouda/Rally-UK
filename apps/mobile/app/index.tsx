import { useEffect, useState } from "react";
import { router } from "expo-router";
import { Image, ScrollView, Text, View } from "react-native";

import { AuthProviderButtons } from "../components/ds/AuthProviderButtons";
import { SilkWaveHero } from "../components/ds/SilkWaveHero";
import { shadows } from "../components/ds/shadows";
import { apiRequest } from "../lib/apiClient";
import { type OAuthProvider, signInWithProvider } from "../lib/oauth";
import { onboardingStore } from "../lib/onboardingStore";
import { profileStore } from "../lib/profileStore";
import { getTokens } from "../lib/tokenStorage";
import { illustrations, illustrationCopy, logos } from "../assets";
import { LoadingAnimation } from "../src/animations";

const ONBOARDING_SLIDES = [
  "onboarding-find-a-court",
  "onboarding-join-a-game",
  "onboarding-play-and-rate",
] as const;

export default function WelcomeScreen() {
  const [loading, setLoading] = useState(true);
  const [loadingProvider, setLoadingProvider] = useState<OAuthProvider | null>(null);
  const [authError, setAuthError] = useState("");

  useEffect(() => {
    let mounted = true;
    async function checkSession() {
      try {
        await Promise.all([
          profileStore.hydrateProfile(),
          onboardingStore.hydrate(),
        ]);
        const tokens = await getTokens();
        if (tokens.accessToken) {
          const meRes = await apiRequest<{ user?: any }>("/v1/me");
          if (meRes.status === 200 && meRes.data?.user) {
            const u = meRes.data.user;
            profileStore.updateProfile({
              userId: u.id || profileStore.getProfile().userId,
              firstName: u.firstName || profileStore.getProfile().firstName,
              lastName: u.lastName || profileStore.getProfile().lastName,
              email: u.email ?? profileStore.getProfile().email,
              bio: u.bio ?? profileStore.getProfile().bio,
              selfLevel: u.selfLevel ?? profileStore.getProfile().selfLevel,
              effectiveLevel: u.effectiveLevel ?? profileStore.getProfile().effectiveLevel,
              preferredFormat: u.preferredFormat ?? profileStore.getProfile().preferredFormat,
              onboarded: Boolean(u.firstName),
            });
            try {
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
            if (!mounted) return;
            if (u.firstName) {
              router.replace("/(main)/games");
            } else {
              router.replace("/onboarding/profile" as any);
            }
            return;
          }
        }
      } catch {
        // Continue to welcome screen
      } finally {
        if (mounted) setLoading(false);
      }
    }

    void checkSession();
    return () => {
      mounted = false;
    };
  }, []);

  const handleOAuth = async (provider: OAuthProvider) => {
    setLoadingProvider(provider);
    setAuthError("");
    try {
      const result = await signInWithProvider(provider, { ageConfirmed18Plus: true });
      if (!result.ok && result.error) {
        setAuthError(result.error);
      }
    } finally {
      setLoadingProvider(null);
    }
  };

  if (loading) {
    return (
      <View className="flex-1 items-center justify-center bg-page">
        <LoadingAnimation size={140} />
      </View>
    );
  }

  return (
    <ScrollView
      className="flex-1 bg-page"
      contentContainerStyle={{ flexGrow: 1, paddingBottom: 36 }}
      showsVerticalScrollIndicator={false}
    >
      <SilkWaveHero
        variant="hero"
        borderBottomRadius={32}
        style={{ paddingTop: 64, paddingBottom: 32, paddingHorizontal: 24 }}
      >
        <View className="items-start">
          <Image
            source={logos["logo-primary-white"]}
            style={{ width: 124, height: 36 }}
            resizeMode="contain"
            accessibilityLabel="Rally Badminton"
          />
          <Text className="mt-[20px] font-manrope-extrabold text-[30px] leading-[36px] tracking-[-0.6px] text-white">
            Badminton, ready when you are.
          </Text>
          <Text className="mt-[10px] max-w-[310px] font-manrope-medium text-[15px] leading-[22px] text-white/90">
            Book courts, find players at your level, and join local badminton games across the UK.
          </Text>
        </View>
      </SilkWaveHero>

      <View className="flex-1 justify-between pt-[20px]">
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 14, paddingHorizontal: 24, paddingVertical: 8 }}
        >
          {ONBOARDING_SLIDES.map((key) => {
            const copy = illustrationCopy[key];
            return (
              <View
                key={key}
                className="w-[256px] items-center rounded-[24px] bg-surface-raised p-[18px]"
                style={{ borderCurve: "continuous", boxShadow: shadows.card }}
              >
                <Image
                  source={illustrations[key]}
                  style={{ width: 156, height: 124 }}
                  resizeMode="contain"
                />
                <Text className="mt-[12px] text-center font-manrope-bold text-[16px] leading-[21px] text-ink">
                  {copy?.headline || "Play Badminton"}
                </Text>
                <Text className="mt-[6px] text-center font-manrope text-[13px] leading-[18px] text-ink-secondary">
                  {copy?.body || "Find courts and verified players near you."}
                </Text>
              </View>
            );
          })}
        </ScrollView>

        <View className="px-[24px] pt-[20px]">
          <AuthProviderButtons
            onApplePress={() => void handleOAuth("apple")}
            onGooglePress={() => void handleOAuth("google")}
            onPhonePress={() => router.push("/phone")}
            loadingProvider={loadingProvider}
          />

          {authError ? (
            <Text
              selectable
              className="mt-[12px] text-center font-manrope-medium text-[13px] text-status-error"
            >
              {authError}
            </Text>
          ) : null}

          <Text className="mt-[14px] text-center font-manrope text-[12px] leading-[17px] text-ink-muted">
            18+ UK players only. By continuing, you agree to Rally's Terms of Service and Privacy Policy.
          </Text>
        </View>
      </View>
    </ScrollView>
  );
}
