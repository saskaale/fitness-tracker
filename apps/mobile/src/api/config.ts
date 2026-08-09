import Constants from "expo-constants";

const DEV_API_URL =
  "https://7rkvhi7yo6r3s443sr4idyclmu0dbryp.lambda-url.eu-north-1.on.aws/";

const extra = Constants.expoConfig?.extra as
  | { apiUrl?: string; plateDevSecret?: string }
  | undefined;

function env(name: string): string | undefined {
  const value = process.env[name]?.trim();
  return value ? value : undefined;
}

/** Deployed dev API by default; override with EXPO_PUBLIC_API_URL. */
export function getApiUrl(): string {
  return (
    env("EXPO_PUBLIC_API_URL") ??
    (extra?.apiUrl?.trim() || DEV_API_URL)
  );
}

export function getDevSecret(): string {
  return (
    env("EXPO_PUBLIC_PLATE_DEV_SECRET") ??
    extra?.plateDevSecret?.trim() ??
    "dev-secret-change-me"
  );
}
