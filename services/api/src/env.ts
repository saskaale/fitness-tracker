import { getSecretString } from "./secrets.js";

/**
 * Prefer direct env (local `.env` / legacy deploy), else load from Secrets Manager
 * using `*_SECRET_NAME` (Lambda). SM values update on next cold start without redeploy.
 */
async function secretValue(
  envKey: string,
  secretNameEnv: string,
  fallback?: string,
): Promise<string> {
  const direct = process.env[envKey]?.trim();
  if (direct) return direct;

  const secretName = process.env[secretNameEnv]?.trim();
  if (secretName) return getSecretString(secretName);

  if (fallback !== undefined) return fallback;
  throw new Error(`Missing ${envKey} or ${secretNameEnv}`);
}

export const env = {
  port: Number(process.env.PORT ?? 8787),
  openaiApiKey: () => secretValue("OPENAI_API_KEY", "OPENAI_API_KEY_SECRET_NAME"),
  plateDevSecret: () =>
    secretValue(
      "PLATE_DEV_SECRET",
      "PLATE_DEV_SECRET_NAME",
      "dev-secret-change-me",
    ),
  openaiModel: () => process.env.OPENAI_MODEL ?? "gpt-4o-mini",
  aiEnabled: () => (process.env.AI_ENABLED ?? "true").toLowerCase() !== "false",
  promptVersion: "text-v1",
};
