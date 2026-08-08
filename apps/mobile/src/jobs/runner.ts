import { AppState, type AppStateStatus } from "react-native";
import { analyzePhoto, analyzeText } from "../api/client";
import {
  claimNextJob,
  completeJob,
  failJob,
  type Job,
} from "../db/repositories/jobs";
import { applyAnalysis, getMealById, markMealFailed } from "../db/repositories/meals";
import { getProfile } from "../db/repositories/profile";
import { readImageBase64 } from "../lib/mealPhoto";

let running = false;
let started = false;
let timer: ReturnType<typeof setTimeout> | null = null;
const listeners = new Set<() => void>();
const analysisListeners = new Set<(mealId: string) => void>();

export function subscribeJobRunner(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Fired after a meal successfully reaches `analyzed` status. */
export function subscribeAnalysisComplete(
  listener: (mealId: string) => void,
): () => void {
  analysisListeners.add(listener);
  return () => analysisListeners.delete(listener);
}

function notify() {
  for (const listener of listeners) listener();
}

function notifyAnalysisComplete(mealId: string) {
  for (const listener of analysisListeners) listener(mealId);
}

async function processTextJob(job: Job): Promise<void> {
  if (!job.mealId) {
    await completeJob(job.id);
    return;
  }

  let payload: { text?: string };
  try {
    payload = JSON.parse(job.payload) as { text?: string };
  } catch {
    await failJob(job.id, "Invalid job payload");
    await markMealFailed(job.mealId, "Invalid job payload");
    return;
  }

  if (!payload.text?.trim()) {
    await failJob(job.id, "Empty text");
    await markMealFailed(job.mealId, "Empty text");
    return;
  }

  try {
    const profile = await getProfile();
    const result = await analyzeText({
      mealId: job.mealId,
      text: payload.text,
      profile: {
        goal: profile.goal,
        activityLevel: profile.activityLevel,
        dietaryPrefs: profile.dietaryPrefs,
      },
    });

    await applyAnalysis(job.mealId, result.analysis, {
      provider: "openai",
      model: result.model,
      promptVersion: result.promptVersion,
      latencyMs: result.latencyMs,
      rawResponse: JSON.stringify(result.analysis),
    });
    await completeJob(job.id);
    notifyAnalysisComplete(job.mealId);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Analysis failed";
    const outcome = await failJob(job.id, message);
    if (outcome === "exhausted") {
      await markMealFailed(job.mealId, message);
    }
  }
}

async function processPhotoJob(job: Job): Promise<void> {
  if (!job.mealId) {
    await completeJob(job.id);
    return;
  }

  let payload: { imageUri?: string; hints?: string | null };
  try {
    payload = JSON.parse(job.payload) as { imageUri?: string; hints?: string | null };
  } catch {
    await failJob(job.id, "Invalid job payload");
    await markMealFailed(job.mealId, "Invalid job payload");
    return;
  }

  const meal = await getMealById(job.mealId);
  const imageUri = payload.imageUri ?? meal?.imageUri;
  if (!imageUri) {
    await failJob(job.id, "Missing photo");
    await markMealFailed(job.mealId, "Missing photo");
    return;
  }

  try {
    const imageBase64 = await readImageBase64(imageUri);
    const profile = await getProfile();
    const result = await analyzePhoto({
      mealId: job.mealId,
      imageBase64,
      hints: payload.hints ?? meal?.rawInput,
      profile: {
        goal: profile.goal,
        activityLevel: profile.activityLevel,
        dietaryPrefs: profile.dietaryPrefs,
      },
    });

    await applyAnalysis(job.mealId, result.analysis, {
      provider: "openai",
      model: result.model,
      promptVersion: result.promptVersion,
      latencyMs: result.latencyMs,
      rawResponse: JSON.stringify(result.analysis),
    });
    await completeJob(job.id);
    notifyAnalysisComplete(job.mealId);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Analysis failed";
    const outcome = await failJob(job.id, message);
    if (outcome === "exhausted") {
      await markMealFailed(job.mealId, message);
    }
  }
}

async function processJob(job: Job): Promise<void> {
  if (job.type === "analyze_text") {
    await processTextJob(job);
    return;
  }
  if (job.type === "analyze_photo") {
    await processPhotoJob(job);
    return;
  }
  await completeJob(job.id);
}

async function tick(): Promise<void> {
  if (running) return;
  running = true;
  try {
    for (let i = 0; i < 5; i++) {
      const job = await claimNextJob();
      if (!job) break;
      await processJob(job);
      notify();
    }
  } finally {
    running = false;
  }
}

function schedule(delayMs = 1500) {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    void tick().finally(() => schedule(2500));
  }, delayMs);
}

function onAppState(next: AppStateStatus) {
  if (next === "active") {
    void tick();
  }
}

/** Start the foreground job runner (idempotent). */
export function startJobRunner(): () => void {
  if (started) {
    void tick();
    return () => undefined;
  }
  started = true;
  const sub = AppState.addEventListener("change", onAppState);
  void tick();
  schedule(2000);
  return () => {
    sub.remove();
    if (timer) clearTimeout(timer);
    timer = null;
    started = false;
  };
}

/** Kick the runner immediately (e.g. after enqueue). */
export function kickJobRunner(): void {
  void tick();
}
