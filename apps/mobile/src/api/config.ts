import Constants from "expo-constants";

const extra = Constants.expoConfig?.extra as
  | { apiUrl?: string; plateDevSecret?: string }
  | undefined;

/** Local API default; on a physical device set EXPO_PUBLIC_API_URL to your LAN IP. */
export function getApiUrl(): string {
  return (
    process.env.EXPO_PUBLIC_API_URL ??
    extra?.apiUrl ??
    "http://localhost:8787"
  );
}

export function getDevSecret(): string {
  return (
    process.env.EXPO_PUBLIC_PLATE_DEV_SECRET ??
    extra?.plateDevSecret ??
    "dev-secret-change-me"
  );
}
