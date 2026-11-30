import { useSyncExternalStore } from "react";
import { getStorageItem, setStorageItem, deleteStorageItem } from "./tokenStorage";

export interface ClubMembershipState {
  clubId: string;
  clubName: string;
  membershipNumber?: string;
  status: "active" | "pending" | "rejected" | "expired";
}

export interface UserProfileState {
  userId: string;
  displayName: string;
  firstName: string;
  lastName: string;
  email?: string;
  dateOfBirth?: string;
  avatarUrl?: string;
  bio?: string;
  preferredFormat?: "singles" | "doubles" | "both";
  clubMembership?: ClubMembershipState | null;
  effectiveLevel: number;
  selfLevel: number;
  communityLevel: number | null;
  communityRaterCount: number;
  reliabilityPct: number;
  reliabilityStatus: "NEW" | "NORMAL" | "REQUEST_ONLY" | "SUSPENDED";
  gamesPlayed: number;
  driftPromptPending?: boolean;
  onboarded: boolean;
  authProvider?: "phone" | "google" | "apple";
}

const PROFILE_STORAGE_KEY = "rally_user_profile";

const DEFAULT_PROFILE_STATE: UserProfileState = {
  userId: "usr_me",
  displayName: "",
  firstName: "",
  lastName: "",
  email: "",
  dateOfBirth: "",
  avatarUrl: "",
  bio: "",
  preferredFormat: "both",
  clubMembership: null,
  effectiveLevel: 4.0,
  selfLevel: 4.0,
  communityLevel: null,
  communityRaterCount: 0,
  reliabilityPct: 100,
  reliabilityStatus: "NEW",
  gamesPlayed: 0,
  driftPromptPending: false,
  onboarded: false,
};

function readInitialProfileSync(): UserProfileState {
  try {
    if (
      typeof globalThis !== "undefined" &&
      "localStorage" in globalThis &&
      globalThis.localStorage &&
      typeof globalThis.localStorage.getItem === "function"
    ) {
      const raw = globalThis.localStorage.getItem(PROFILE_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<UserProfileState>;
        const merged = { ...DEFAULT_PROFILE_STATE, ...parsed };
        if (!merged.displayName && merged.firstName) {
          merged.displayName = computeDisplayName(merged.firstName, merged.lastName);
        }
        return merged;
      }
    }
  } catch {
    // Fall back to default
  }
  return { ...DEFAULT_PROFILE_STATE };
}

function computeDisplayName(firstName: string, lastName?: string): string {
  const f = firstName.trim();
  const l = lastName?.trim();
  if (!f) return l || "";
  if (!l) return f;
  return `${f} ${l[0]}.`;
}

let currentProfile: UserProfileState = readInitialProfileSync();
const listeners = new Set<() => void>();

function emitChange() {
  for (const listener of listeners) {
    listener();
  }
}

export const profileStore = {
  getProfile(): UserProfileState {
    return currentProfile;
  },

  updateProfile(partial: Partial<UserProfileState>): UserProfileState {
    const next: UserProfileState = {
      ...currentProfile,
      ...partial,
    };

    if (
      (partial.firstName !== undefined || partial.lastName !== undefined) &&
      !partial.displayName
    ) {
      next.displayName = computeDisplayName(next.firstName, next.lastName);
    }

    currentProfile = next;
    emitChange();
    void this.persistProfile();
    return currentProfile;
  },

  async persistProfile(): Promise<void> {
    try {
      await setStorageItem(PROFILE_STORAGE_KEY, JSON.stringify(currentProfile));
    } catch {
      // Storage failure fallback
    }
  },

  async hydrateProfile(): Promise<UserProfileState> {
    try {
      const raw = await getStorageItem(PROFILE_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<UserProfileState>;
        currentProfile = {
          ...DEFAULT_PROFILE_STATE,
          ...parsed,
        };
        if (!currentProfile.displayName && currentProfile.firstName) {
          currentProfile.displayName = computeDisplayName(
            currentProfile.firstName,
            currentProfile.lastName
          );
        }
        emitChange();
      }
    } catch {
      // Fallback to default
    }
    return currentProfile;
  },

  async clear(): Promise<void> {
    currentProfile = { ...DEFAULT_PROFILE_STATE };
    emitChange();
    try {
      await deleteStorageItem(PROFILE_STORAGE_KEY);
    } catch {}
  },

  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
};

// Initialize hydration on import
void profileStore.hydrateProfile();

export function useProfile(): UserProfileState {
  return useSyncExternalStore(
    profileStore.subscribe,
    profileStore.getProfile,
    profileStore.getProfile
  );
}
