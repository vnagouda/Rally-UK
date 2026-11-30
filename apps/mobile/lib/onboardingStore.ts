import { useSyncExternalStore } from "react";
import {
  deleteStorageItem,
  getStorageItem,
  ONBOARDING_DRAFT_KEY,
  setStorageItem,
} from "./tokenStorage";

export type AuthProviderKind = "phone" | "google" | "apple";

export interface OnboardingState {
  phone: string;
  firstName: string;
  lastName: string;
  dateOfBirth: string;
  email?: string;
  sportLevel: number;
  preferredFormat: "singles" | "doubles" | "both";
  termsAccepted: boolean;
  isNewUser: boolean;
  authProvider?: AuthProviderKind;
}

const DEFAULT_ONBOARDING_STATE: OnboardingState = {
  phone: "",
  firstName: "",
  lastName: "",
  dateOfBirth: "",
  email: "",
  sportLevel: 4,
  preferredFormat: "both",
  termsAccepted: false,
  isNewUser: true,
  authProvider: undefined,
};

function readInitialOnboardingSync(): OnboardingState {
  try {
    if (
      typeof globalThis !== "undefined" &&
      "localStorage" in globalThis &&
      globalThis.localStorage &&
      typeof globalThis.localStorage.getItem === "function"
    ) {
      const raw = globalThis.localStorage.getItem(ONBOARDING_DRAFT_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<OnboardingState>;
        return { ...DEFAULT_ONBOARDING_STATE, ...parsed };
      }
    }
  } catch {
    // Fall back to default
  }
  return { ...DEFAULT_ONBOARDING_STATE };
}

let currentState: OnboardingState = readInitialOnboardingSync();
const listeners = new Set<() => void>();

function emitChange() {
  for (const listener of listeners) {
    listener();
  }
}

export const onboardingStore = {
  getState(): OnboardingState {
    return currentState;
  },

  update(partial: Partial<OnboardingState>): OnboardingState {
    currentState = { ...currentState, ...partial };
    emitChange();
    void this.persist();
    return currentState;
  },

  async persist(): Promise<void> {
    try {
      await setStorageItem(ONBOARDING_DRAFT_KEY, JSON.stringify(currentState));
    } catch {
      // Storage failure fallback
    }
  },

  async hydrate(): Promise<OnboardingState> {
    try {
      const raw = await getStorageItem(ONBOARDING_DRAFT_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<OnboardingState>;
        currentState = { ...DEFAULT_ONBOARDING_STATE, ...parsed };
        emitChange();
      }
    } catch {
      // Fall back to current state
    }
    return currentState;
  },

  reset(): void {
    currentState = { ...DEFAULT_ONBOARDING_STATE };
    emitChange();
    void deleteStorageItem(ONBOARDING_DRAFT_KEY).catch(() => {});
  },

  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
};

// Hydrate from SecureStore / localStorage on module load
void onboardingStore.hydrate();

export function useOnboardingState(): OnboardingState {
  return useSyncExternalStore(
    onboardingStore.subscribe,
    onboardingStore.getState,
    onboardingStore.getState
  );
}
