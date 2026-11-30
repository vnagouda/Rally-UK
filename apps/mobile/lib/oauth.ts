import { requireOptionalNativeModule } from "expo-modules-core";
import { router } from "expo-router";
import { Platform } from "react-native";

import { apiRequest } from "./apiClient";
import { onboardingStore } from "./onboardingStore";
import { type ClubMembershipState, profileStore } from "./profileStore";
import { saveTokens } from "./tokenStorage";

export type OAuthProvider = "google" | "apple";

export interface OAuthSignInResult {
  ok: boolean;
  provider: OAuthProvider;
  isNewUser?: boolean;
  onboardingRequired?: boolean;
  error?: string;
}

interface OAuthApiResponse {
  accessToken: string;
  refreshToken: string;
  isNewUser?: boolean;
  onboardingRequired?: boolean;
  profileComplete?: boolean;
  user?: {
    id?: string;
    firstName?: string | null;
    lastName?: string | null;
    email?: string | null;
    bio?: string | null;
    dateOfBirth?: string | null;
    ageConfirmed18Plus?: boolean;
    selfLevel?: number | null;
    effectiveLevel?: number | null;
    preferredFormat?: "singles" | "doubles" | "both" | null;
    authProvider?: "phone" | "google" | "apple" | null;
    clubMembership?: ClubMembershipState | null;
  };
}

interface OptionalAppleAuthModule {
  signInAsync?: (options: {
    requestedScopes?: number[];
  }) => Promise<{
    identityToken?: string | null;
    email?: string | null;
    fullName?: {
      givenName?: string | null;
      familyName?: string | null;
    } | null;
  }>;
}

function deriveNameFromEmail(email: string): { firstName: string; lastName: string } {
  const local = (email.split("@")[0] || "").replace(/[^a-zA-Z._-]/g, "");
  const parts = local.split(/[._-]+/).filter(Boolean);
  const cap = (s: string) => (s ? s[0]!.toUpperCase() + s.slice(1).toLowerCase() : "");
  return {
    firstName: cap(parts[0] || "Alex"),
    lastName: cap(parts[1] || "Chen"),
  };
}

async function acquireProviderCredential(
  provider: OAuthProvider,
  devEmail?: string
): Promise<{
  idToken: string;
  firstName?: string;
  lastName?: string;
  email?: string;
}> {
  const oauthMode = process.env.EXPO_PUBLIC_OAUTH_MODE;

  if (oauthMode === "live") {
    if (provider === "apple" && Platform.OS === "ios") {
      const appleAuth = requireOptionalNativeModule<OptionalAppleAuthModule>(
        "ExpoAppleAuthentication"
      );
      if (appleAuth?.signInAsync) {
        // Apple scopes: 0 = FULL_NAME, 1 = EMAIL
        const credential = await appleAuth.signInAsync({
          requestedScopes: [0, 1],
        });
        if (!credential?.identityToken) {
          throw new Error("Apple Sign In did not return an identity token.");
        }
        return {
          idToken: credential.identityToken,
          firstName: credential.fullName?.givenName ?? undefined,
          lastName: credential.fullName?.familyName ?? undefined,
          email: credential.email ?? undefined,
        };
      }
    }

    if (provider === "google" && process.env.EXPO_PUBLIC_GOOGLE_ID_TOKEN) {
      return {
        idToken: process.env.EXPO_PUBLIC_GOOGLE_ID_TOKEN,
      };
    }

    throw new Error(
      provider === "apple"
        ? "Sign in with Apple requires an iOS dev-client or production build."
        : "Google Sign-In requires native OAuth client credentials in this build."
    );
  }

  // Seamless 1-tap local dev / Expo Go / Web OAuth flow
  const resolvedEmail =
    devEmail?.trim().toLowerCase() ||
    (provider === "google"
      ? "alex.chen@gmail.com"
      : "alex.chen@privaterelay.appleid.com");
  const { firstName, lastName } = deriveNameFromEmail(resolvedEmail);

  return {
    idToken: `dev_${provider}_${resolvedEmail}`,
    firstName,
    lastName,
    email: resolvedEmail,
  };
}

export interface OAuthSignInOptions {
  devEmail?: string;
  dateOfBirth?: string;
  ageConfirmed18Plus?: boolean;
}

export async function signInWithProvider(
  provider: OAuthProvider,
  options?: string | OAuthSignInOptions
): Promise<OAuthSignInResult> {
  const opts: OAuthSignInOptions =
    typeof options === "string" ? { devEmail: options } : options || {};
  try {
    const credential = await acquireProviderCredential(provider, opts.devEmail);

    const res = await apiRequest<OAuthApiResponse>(`/v1/auth/oauth/${provider}`, {
      method: "POST",
      body: JSON.stringify({
        idToken: credential.idToken,
        ...(credential.firstName ? { firstName: credential.firstName } : {}),
        ...(credential.lastName ? { lastName: credential.lastName } : {}),
        ...(credential.email ? { email: credential.email } : {}),
        ...(opts.dateOfBirth ? { dateOfBirth: opts.dateOfBirth } : {}),
        ...(opts.ageConfirmed18Plus !== undefined
          ? { ageConfirmed18Plus: opts.ageConfirmed18Plus }
          : {}),
      }),
    });

    if ((res.status !== 200 && res.status !== 201) || !res.data?.accessToken) {
      return {
        ok: false,
        provider,
        error:
          res.error?.message ||
          `Unable to sign in with ${provider === "apple" ? "Apple" : "Google"}. Please try again.`,
      };
    }

    await saveTokens({
      accessToken: res.data.accessToken,
      refreshToken: res.data.refreshToken,
    });

    const authUser = res.data.user;
    let firstName = authUser?.firstName || credential.firstName || "";
    let lastName = authUser?.lastName || credential.lastName || "";
    let email = authUser?.email || credential.email || "";
    let userId = authUser?.id || profileStore.getProfile().userId;
    let selfLevel = authUser?.selfLevel ?? profileStore.getProfile().selfLevel;
    let effectiveLevel =
      authUser?.effectiveLevel ?? authUser?.selfLevel ?? profileStore.getProfile().effectiveLevel;
    let preferredFormat =
      authUser?.preferredFormat ?? profileStore.getProfile().preferredFormat ?? "both";
    let bio = authUser?.bio ?? profileStore.getProfile().bio ?? "";
    let dateOfBirth = authUser?.dateOfBirth ?? "";
    let clubMembership: ClubMembershipState | null | undefined = authUser?.clubMembership;

    // Fetch /v1/me and /v1/me/memberships to hydrate full returning-user profile & WRFC rate
    try {
      const [meRes, memRes] = await Promise.all([
        apiRequest<{ user?: any }>("/v1/me"),
        apiRequest<{ memberships?: any[] }>("/v1/me/memberships"),
      ]);

      if (meRes.status === 200 && meRes.data?.user) {
        const u = meRes.data.user;
        userId = u.id || userId;
        firstName = u.firstName || firstName;
        lastName = u.lastName || lastName;
        email = u.email ?? email;
        bio = u.bio ?? bio;
        dateOfBirth = u.dateOfBirth ?? dateOfBirth;
        selfLevel = u.selfLevel ?? selfLevel;
        effectiveLevel = u.effectiveLevel ?? u.selfLevel ?? effectiveLevel;
        preferredFormat = u.preferredFormat ?? preferredFormat;
      }

      if (memRes.status === 200 && Array.isArray(memRes.data?.memberships)) {
        const activeMem =
          memRes.data.memberships.find((m: any) => m.status === "active") ||
          memRes.data.memberships[0];
        if (activeMem) {
          clubMembership = {
            clubId: activeMem.clubId || "club_wrfc",
            clubName: activeMem.clubName || "WRFC",
            membershipNumber: activeMem.membershipNumber,
            status: activeMem.status || "active",
          };
        }
      }
    } catch {
      // Non-fatal: proceed with data returned by OAuth endpoint
    }

    const isNewUser = Boolean(res.data.isNewUser);
    const ageVerified = Boolean(
      dateOfBirth || authUser?.ageConfirmed18Plus || opts.ageConfirmed18Plus
    );
    const profileComplete =
      res.data.profileComplete !== undefined
        ? Boolean(res.data.profileComplete)
        : Boolean(firstName && ageVerified);
    const onboardingRequired =
      res.data.onboardingRequired !== undefined
        ? Boolean(res.data.onboardingRequired)
        : !profileComplete;

    onboardingStore.update({
      firstName,
      lastName,
      email,
      ...(dateOfBirth ? { dateOfBirth } : {}),
      isNewUser,
      authProvider: provider,
    });

    profileStore.updateProfile({
      userId,
      firstName,
      lastName,
      email,
      bio,
      ...(dateOfBirth ? { dateOfBirth } : {}),
      selfLevel,
      effectiveLevel,
      preferredFormat,
      authProvider: provider,
      onboarded: !isNewUser && profileComplete,
      ...(clubMembership !== undefined ? { clubMembership } : {}),
    });

    if (!profileComplete) {
      router.replace("/onboarding/profile" as any);
    } else if (isNewUser) {
      // Name + 18+ verified from Google/Apple — skip OTP and Personal Info straight to Skill Level
      router.replace("/onboarding/level" as any);
    } else {
      router.replace("/(main)/games" as any);
    }

    return {
      ok: true,
      provider,
      isNewUser,
      onboardingRequired,
    };
  } catch (err: any) {
    return {
      ok: false,
      provider,
      error:
        err?.message ||
        `Unable to sign in with ${provider === "apple" ? "Apple" : "Google"}.`,
    };
  }
}
