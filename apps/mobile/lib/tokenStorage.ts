import { requireOptionalNativeModule } from "expo-modules-core";
import { Platform } from "react-native";

export const ACCESS_TOKEN_KEY = "rally_access_token";
export const REFRESH_TOKEN_KEY = "rally_refresh_token";
export const USER_PROFILE_KEY = "rally_user_profile";
export const ONBOARDING_DRAFT_KEY = "rally_onboarding_draft";

interface OptionalExpoSecureStore {
  getValueWithKeyAsync?: (
    key: string,
    options?: Record<string, unknown>
  ) => Promise<string | null>;
  setValueWithKeyAsync?: (
    value: string,
    key: string,
    options?: Record<string, unknown>
  ) => Promise<void>;
  deleteValueWithKeyAsync?: (
    key: string,
    options?: Record<string, unknown>
  ) => Promise<void>;
}

const memoryStore = new Map<string, string>();
let cachedNativeStore: OptionalExpoSecureStore | null | undefined;

function getNativeSecureStore(): OptionalExpoSecureStore | null {
  if (Platform.OS === "web") return null;
  if (cachedNativeStore !== undefined) return cachedNativeStore;
  try {
    cachedNativeStore =
      requireOptionalNativeModule<OptionalExpoSecureStore>("ExpoSecureStore");
  } catch {
    cachedNativeStore = null;
  }
  return cachedNativeStore;
}

function getWebStorage(): Storage | null {
  try {
    if (
      typeof globalThis !== "undefined" &&
      "localStorage" in globalThis &&
      globalThis.localStorage &&
      typeof globalThis.localStorage.getItem === "function"
    ) {
      return globalThis.localStorage;
    }
  } catch {
    // Unavailable in restricted contexts
  }
  return null;
}

async function getItem(key: string): Promise<string | null> {
  if (Platform.OS === "web") {
    const storage = getWebStorage();
    if (storage) {
      try {
        const val = storage.getItem(key);
        if (val !== null) {
          memoryStore.set(key, val);
          return val;
        }
      } catch {
        // Fall through to memory
      }
    }
    return memoryStore.get(key) ?? null;
  }

  const nativeStore = getNativeSecureStore();
  if (nativeStore?.getValueWithKeyAsync) {
    try {
      const val = await nativeStore.getValueWithKeyAsync(key, {});
      if (val !== null) {
        memoryStore.set(key, val);
        return val;
      }
    } catch {
      // Graceful fallback to memoryStore if SecureStore is unavailable
    }
  }

  return memoryStore.get(key) ?? null;
}

async function setItem(key: string, value: string): Promise<void> {
  memoryStore.set(key, value);

  if (Platform.OS === "web") {
    const storage = getWebStorage();
    if (storage) {
      try {
        storage.setItem(key, value);
      } catch {
        // Quota or privacy mode
      }
    }
    return;
  }

  const nativeStore = getNativeSecureStore();
  if (nativeStore?.setValueWithKeyAsync) {
    try {
      await nativeStore.setValueWithKeyAsync(value, key, {});
    } catch {
      // Graceful fallback: value remains in memoryStore
    }
  }
}

async function deleteItem(key: string): Promise<void> {
  memoryStore.delete(key);

  if (Platform.OS === "web") {
    const storage = getWebStorage();
    if (storage) {
      try {
        storage.removeItem(key);
      } catch {
        // Ignore
      }
    }
    return;
  }

  const nativeStore = getNativeSecureStore();
  if (nativeStore?.deleteValueWithKeyAsync) {
    try {
      await nativeStore.deleteValueWithKeyAsync(key, {});
    } catch {
      // Ignore
    }
  }
}

export async function saveTokens(tokens: {
  accessToken: string;
  refreshToken: string;
}): Promise<void> {
  await Promise.all([
    setItem(ACCESS_TOKEN_KEY, tokens.accessToken),
    setItem(REFRESH_TOKEN_KEY, tokens.refreshToken),
  ]);
}

export async function getTokens(): Promise<{
  accessToken: string | null;
  refreshToken: string | null;
}> {
  const [accessToken, refreshToken] = await Promise.all([
    getItem(ACCESS_TOKEN_KEY),
    getItem(REFRESH_TOKEN_KEY),
  ]);
  return { accessToken, refreshToken };
}

export async function clearTokens(): Promise<void> {
  await Promise.all([
    deleteItem(ACCESS_TOKEN_KEY),
    deleteItem(REFRESH_TOKEN_KEY),
  ]);
}

export async function getStorageItem(key: string): Promise<string | null> {
  return getItem(key);
}

export async function setStorageItem(key: string, value: string): Promise<void> {
  return setItem(key, value);
}

export async function deleteStorageItem(key: string): Promise<void> {
  return deleteItem(key);
}
