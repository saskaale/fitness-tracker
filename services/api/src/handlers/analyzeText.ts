import { z } from "zod";
import { env } from "../env.js";
import { analyzeTextWithOpenAI, moderateText } from "../providers/openai.js";

const BodySchema = z.object({
  mealId: z.string().min(1),
  text: z.string().min(1).max(4000),
  profile: z
    .object({
      goal: z.string().nullable().optional(),
      activityLevel: z.string().nullable().optional(),
      dietaryPrefs: z.string().nullable().optional(),
    })
    .optional(),
});

export type AnalyzeTextResponse = {
  mealId: string;
  analysis: Awaited<ReturnType<typeof analyzeTextWithOpenAI>>["analysis"];
  model: string;
  promptVersion: string;
  latencyMs: number;
  usage: {
    inputTokens: number | null;
    outputTokens: number | null;
  };
};

export async function handleAnalyzeText(raw: unknown): Promise<AnalyzeTextResponse> {
  if (!env.aiEnabled()) {
    const err = new Error("AI features are temporarily disabled");
    (err as Error & { status: number }).status = 503;
    throw err;
  }

  const body = BodySchema.parse(raw);
  const moderation = await moderateText(body.text);
  if (moderation.flagged) {
    const err = new Error(`Content blocked by moderation (${moderation.categories.join(", ")})`);
    (err as Error & { status: number }).status = 422;
    throw err;
  }

  const result = await analyzeTextWithOpenAI({
    mealId: body.mealId,
    text: body.text,
    profile: body.profile,
  });

  return {
    mealId: body.mealId,
    analysis: result.analysis,
    model: result.model,
    promptVersion: result.promptVersion,
    latencyMs: result.latencyMs,
    usage: result.usage,
  };
}
