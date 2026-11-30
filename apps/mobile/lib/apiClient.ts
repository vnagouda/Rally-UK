import Constants from "expo-constants";
import { Platform } from "react-native";
import { getTokens, saveTokens, clearTokens } from "./tokenStorage";

export function getBaseUrl(): string {
  if (process.env.EXPO_PUBLIC_API_URL) {
    return process.env.EXPO_PUBLIC_API_URL;
  }

  if (Platform.OS === "web") {
    return "http://localhost:3000";
  }

  // On native device connected via Expo development server,
  // extract the development machine's local network IP from hostUri
  const hostUri = Constants.expoConfig?.hostUri || (Constants as any).manifest?.debuggerHost;
  if (hostUri) {
    const hostIp = hostUri.split(":")[0];
    if (hostIp) {
      return `http://${hostIp}:3000`;
    }
  }

  // Android emulator loopback alias
  if (Platform.OS === "android") {
    return "http://10.0.2.2:3000";
  }

  return "http://localhost:3000";
}

export interface ApiResponse<T = any> {
  data?: T;
  error?: {
    code: string;
    message: string;
    details?: any;
  };
  status: number;
}

export function generateIdempotencyKey(): string {
  return `idem_${Date.now()}_${Math.random().toString(36).substring(2, 10)}`;
}

export async function apiRequest<T = any>(
  endpoint: string,
  options: RequestInit & { idempotencyKey?: string } = {}
): Promise<ApiResponse<T>> {
  const baseUrl = getBaseUrl();
  const url = `${baseUrl}${endpoint.startsWith("/") ? endpoint : `/${endpoint}`}`;
  const tokens = await getTokens();

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Accept: "application/json",
    ...(options.headers as Record<string, string>),
  };

  if (tokens.accessToken) {
    headers["Authorization"] = `Bearer ${tokens.accessToken}`;
  }

  const method = (options.method || "GET").toUpperCase();
  if (["POST", "PUT", "PATCH", "DELETE"].includes(method)) {
    headers["Idempotency-Key"] = options.idempotencyKey || generateIdempotencyKey();
  }

  try {
    let response = await fetch(url, {
      ...options,
      headers,
    });

    // Handle 401 Unauthorized -> Attempt Silent Refresh
    if (response.status === 401 && tokens.refreshToken) {
      const refreshRes = await fetch(`${baseUrl}/v1/auth/refresh`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refreshToken: tokens.refreshToken }),
      });

      if (refreshRes.ok) {
        const refreshData = await refreshRes.json();
        await saveTokens({
          accessToken: refreshData.accessToken,
          refreshToken: refreshData.refreshToken,
        });

        // Retry original request with new token
        headers["Authorization"] = `Bearer ${refreshData.accessToken}`;
        response = await fetch(url, {
          ...options,
          headers,
        });
      } else {
        // Refresh token expired or revoked -> clear session
        await clearTokens();
      }
    }

    const contentType = response.headers.get("content-type");
    let responseBody: any = null;
    if (contentType && contentType.includes("application/json")) {
      responseBody = await response.json();
    }

    if (!response.ok) {
      return {
        status: response.status,
        error: responseBody?.error || {
          code: `HTTP_${response.status}`,
          message: responseBody?.message || "An unexpected error occurred",
        },
      };
    }

    return {
      status: response.status,
      data: responseBody,
    };
  } catch (err: any) {
    return {
      status: 0,
      error: {
        code: "NETWORK_ERROR",
        message: err.message || "Network request failed",
      },
    };
  }
}
