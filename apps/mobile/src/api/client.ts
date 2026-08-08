import type { MealAnalysis } from "@plate/contracts";
import { getApiUrl, getDevSecret } from "./config";
import { getDeviceId } from "../lib/deviceId";

export type AnalyzeResponse = {
  mealId: string;
  analysis: MealAnalysis;
  model: string;
  promptVersion: string;
  latencyMs: number;
  usage: {
    inputTokens: number | null;
    outputTokens: number | null;
  };
};

/** @deprecated use AnalyzeResponse */
export type AnalyzeTextResponse = AnalyzeResponse;

export type ApiConfig = {
  aiEnabled: boolean;
  promptVersion: string;
  model: string;
};

async function headers(): Promise<Record<string, string>> {
  const deviceId = await getDeviceId();
  return {
    "Content-Type": "application/json",
    "x-device-id": deviceId,
    "x-plate-dev-secret": getDevSecret(),
  };
}

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const url = `${getApiUrl().replace(/\/$/, "")}${path}`;
  const res = await fetch(url, {
    ...init,
    headers: {
      ...(await headers()),
      ...(init?.headers as Record<string, string> | undefined),
    },
  });

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const body = (await res.json()) as { error?: string };
      if (body.error) message = body.error;
    } catch {
      // ignore
    }
    throw new ApiError(message, res.status);
  }

  return (await res.json()) as T;
}

export async function fetchApiConfig(): Promise<ApiConfig> {
  return request<ApiConfig>("/v1/config");
}

export async function analyzeText(input: {
  mealId: string;
  text: string;
  profile?: {
    goal?: string | null;
    activityLevel?: string | null;
    dietaryPrefs?: string | null;
  };
}): Promise<AnalyzeResponse> {
  return request<AnalyzeResponse>("/v1/analyze/text", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function analyzePhoto(input: {
  mealId: string;
  imageBase64: string;
  hints?: string | null;
  profile?: {
    goal?: string | null;
    activityLevel?: string | null;
    dietaryPrefs?: string | null;
  };
}): Promise<AnalyzeResponse> {
  return request<AnalyzeResponse>("/v1/analyze/photo", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export type GroundedProduct = {
  barcode: string;
  name: string;
  brand: string | null;
  quantity: number;
  unit: "g" | "ml" | "serving";
  grams: number | null;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number | null;
  sourceDb: "open_food_facts";
  sourceRef: string;
};

export async function groundBarcode(barcode: string): Promise<GroundedProduct> {
  const res = await request<{ product: GroundedProduct }>("/v1/ground", {
    method: "POST",
    body: JSON.stringify({ barcode }),
  });
  return res.product;
}
