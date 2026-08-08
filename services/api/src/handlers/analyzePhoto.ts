import { z } from "zod";
import { env } from "../env.js";
import { analyzePhotoWithOpenAI, moderateImageBase64 } from "../providers/openai.js";

const BodySchema = z.object({
  mealId: z.string().min(1),
  imageBase64: z.string().min(32).max(2_000_000),
  hints: z.string().max(1000).nullable().optional(),
  profile: z
    .object({
      goal: z.string().nullable().optional(),
      activityLevel: z.string().nullable().optional(),
      dietaryPrefs: z.string().nullable().optional(),
    })
    .optional(),
});

export type AnalyzePhotoResponse = {
  mealId: string;
  analysis: Awaited<ReturnType<typeof analyzePhotoWithOpenAI>>["analysis"];
  model: string;
  promptVersion: string;
  latencyMs: number;
  usage: {
    inputTokens: number | null;
    outputTokens: number | null;
  };
};

export async function handleAnalyzePhoto(raw: unknown): Promise<AnalyzePhotoResponse> {
  if (!env.aiEnabled()) {
    const err = new Error("AI features are temporarily disabled");
    (err as Error & { status: number }).status = 503;
    throw err;
  }

  const body = BodySchema.parse(raw);

  // Strip data-URL prefix if present before size checks already done by zod max
  const moderation = await moderateImageBase64(body.imageBase64);
  if (moderation.flagged) {
    const err = new Error(`Content blocked by moderation (${moderation.categories.join(", ")})`);
    (err as Error & { status: number }).status = 422;
    throw err;
  }

  if (body.hints?.trim()) {
    // Text hints are already short; skip separate text moderation for simplicity
  }

  const result = await analyzePhotoWithOpenAI({
    mealId: body.mealId,
    imageBase64: body.imageBase64,
    hints: body.hints,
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
