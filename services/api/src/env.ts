function required(name: string, fallback?: string): string {
  const value = process.env[name] ?? fallback;
  if (!value) {
    throw new Error(`Missing required env var: ${name}`);
  }
  return value;
}

export const env = {
  port: Number(process.env.PORT ?? 8787),
  openaiApiKey: () => required("OPENAI_API_KEY"),
  plateDevSecret: () => required("PLATE_DEV_SECRET", "dev-secret-change-me"),
  openaiModel: () => process.env.OPENAI_MODEL ?? "gpt-4o-mini",
  aiEnabled: () => (process.env.AI_ENABLED ?? "true").toLowerCase() !== "false",
  promptVersion: "text-v1",
};
