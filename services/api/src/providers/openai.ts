import OpenAI from "openai";
import { zodTextFormat } from "openai/helpers/zod";
import {
  MealAnalysisSchema,
  MealAnalysisWireSchema,
  type MealAnalysis,
} from "@plate/contracts";
import { env } from "../env.js";
import { SYSTEM_PROMPT, buildUserPrompt, PROMPT_VERSION } from "../prompts/textAnalysis.js";
import {
  PHOTO_SYSTEM_PROMPT,
  PHOTO_PROMPT_VERSION,
  buildPhotoUserText,
} from "../prompts/photoAnalysis.js";

export type ProfileHints = {
  goal?: string | null;
  activityLevel?: string | null;
  dietaryPrefs?: string | null;
};

export type AnalyzeTextInput = {
  mealId: string;
  text: string;
  profile?: ProfileHints;
};

export type AnalyzePhotoInput = {
  mealId: string;
  imageBase64: string;
  hints?: string | null;
  profile?: ProfileHints;
};

export type AnalyzeResult = {
  analysis: MealAnalysis;
  model: string;
  promptVersion: string;
  latencyMs: number;
  usage: {
    inputTokens: number | null;
    outputTokens: number | null;
  };
};

/** @deprecated use AnalyzeResult */
export type AnalyzeTextResult = AnalyzeResult;

async function client() {
  return new OpenAI({
    apiKey: await env.openaiApiKey(),
    timeout: 20_000,
  });
}

export async function moderateText(text: string): Promise<{ flagged: boolean; categories: string[] }> {
  const openai = await client();
  const mod = await openai.moderations.create({
    model: "omni-moderation-latest",
    input: text,
  });
  const result = mod.results[0];
  if (!result) return { flagged: false, categories: [] };
  const categories = Object.entries(result.categories)
    .filter(([, v]) => v)
    .map(([k]) => k);
  return { flagged: result.flagged, categories };
}

export async function moderateImageBase64(
  imageBase64: string,
): Promise<{ flagged: boolean; categories: string[] }> {
  const openai = await client();
  const dataUrl = imageBase64.startsWith("data:")
    ? imageBase64
    : `data:image/jpeg;base64,${imageBase64}`;
  const mod = await openai.moderations.create({
    model: "omni-moderation-latest",
    input: [
      {
        type: "image_url",
        image_url: { url: dataUrl },
      },
    ],
  });
  const result = mod.results[0];
  if (!result) return { flagged: false, categories: [] };
  const categories = Object.entries(result.categories)
    .filter(([, v]) => v)
    .map(([k]) => k);
  return { flagged: result.flagged, categories };
}

export async function analyzeTextWithOpenAI(input: AnalyzeTextInput): Promise<AnalyzeResult> {
  const openai = await client();
  const model = env.openaiModel();
  const started = Date.now();

  const res = await openai.responses.parse({
    model,
    input: [
      { role: "system", content: SYSTEM_PROMPT },
      { role: "user", content: buildUserPrompt(input) },
    ],
    text: { format: zodTextFormat(MealAnalysisWireSchema, "meal_analysis") },
    temperature: 0.2,
    max_output_tokens: 1500,
  });

  if (res.output_parsed == null) {
    throw new Error("Model returned no structured output");
  }

  const analysis = MealAnalysisSchema.parse(res.output_parsed);
  const latencyMs = Date.now() - started;

  return {
    analysis,
    model,
    promptVersion: PROMPT_VERSION,
    latencyMs,
    usage: {
      inputTokens: res.usage?.input_tokens ?? null,
      outputTokens: res.usage?.output_tokens ?? null,
    },
  };
}

export async function analyzePhotoWithOpenAI(input: AnalyzePhotoInput): Promise<AnalyzeResult> {
  const openai = await client();
  const model = env.openaiModel();
  const started = Date.now();
  const imageUrl = input.imageBase64.startsWith("data:")
    ? input.imageBase64
    : `data:image/jpeg;base64,${input.imageBase64}`;

  const res = await openai.responses.parse({
    model,
    input: [
      { role: "system", content: PHOTO_SYSTEM_PROMPT },
      {
        role: "user",
        content: [
          { type: "input_text", text: buildPhotoUserText(input) },
          {
            type: "input_image",
            image_url: imageUrl,
            detail: "high",
          },
        ],
      },
    ],
    text: { format: zodTextFormat(MealAnalysisWireSchema, "meal_analysis") },
    temperature: 0.2,
    max_output_tokens: 1500,
  });

  if (res.output_parsed == null) {
    throw new Error("Model returned no structured output");
  }

  const analysis = MealAnalysisSchema.parse(res.output_parsed);
  const latencyMs = Date.now() - started;

  return {
    analysis,
    model,
    promptVersion: PHOTO_PROMPT_VERSION,
    latencyMs,
    usage: {
      inputTokens: res.usage?.input_tokens ?? null,
      outputTokens: res.usage?.output_tokens ?? null,
    },
  };
}
