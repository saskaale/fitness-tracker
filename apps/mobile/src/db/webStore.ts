/**
 * Phase 0/1 web fallback. expo-sqlite on web is alpha and often hits
 * "Sync operation timeout"; localStorage keeps the UI usable in the browser.
 * Native / Expo Go still uses SQLite.
 */
import type { MealAnalysis } from "@plate/contracts";
import type { MacroTotals } from "@plate/nutrition";
import { sumMacros } from "@plate/nutrition";
import { newId, now } from "../lib/id";
import type { MealItemInput, MealWithItems } from "./repositories/meals";
import type { Profile } from "./repositories/profile";

type JobType = "analyze_photo" | "analyze_text" | "ground_items";
type JobStatus = "queued" | "running" | "failed" | "done";

type Job = {
  id: string;
  type: JobType;
  payload: string;
  mealId: string | null;
  attempts: number;
  nextAttemptAt: number;
  status: JobStatus;
  lastError: string | null;
  createdAt: number;
  updatedAt: number;
};

const MAX_JOB_ATTEMPTS = 5;
const JOB_BACKOFF_MS = [2_000, 8_000, 30_000, 120_000, 600_000];

function nextBackoffMs(attempts: number): number {
  return JOB_BACKOFF_MS[Math.min(attempts, JOB_BACKOFF_MS.length - 1)] ?? 600_000;
}

const MEALS_KEY = "plate.web.meals";
const PROFILE_KEY = "plate.web.profile";
const JOBS_KEY = "plate.web.jobs";

type StoredMeal = Omit<MealWithItems, "totals"> & {
  assumptions?: string[];
};

function readMeals(): StoredMeal[] {
  if (typeof localStorage === "undefined") return [];
  try {
    return JSON.parse(localStorage.getItem(MEALS_KEY) ?? "[]") as StoredMeal[];
  } catch {
    return [];
  }
}

function writeMeals(meals: StoredMeal[]) {
  localStorage.setItem(MEALS_KEY, JSON.stringify(meals));
}

function readJobs(): Job[] {
  if (typeof localStorage === "undefined") return [];
  try {
    return JSON.parse(localStorage.getItem(JOBS_KEY) ?? "[]") as Job[];
  } catch {
    return [];
  }
}

function writeJobs(list: Job[]) {
  localStorage.setItem(JOBS_KEY, JSON.stringify(list));
}

function withTotals(meal: StoredMeal): MealWithItems {
  return { ...meal, totals: toTotals(meal.items) };
}

function toTotals(
  items: Array<{
    calories: number | null;
    proteinG: number | null;
    carbsG: number | null;
    fatG: number | null;
  }>,
): MacroTotals {
  return sumMacros(
    items.map((item) => ({
      calories: item.calories ?? 0,
      proteinG: item.proteinG ?? 0,
      carbsG: item.carbsG ?? 0,
      fatG: item.fatG ?? 0,
    })),
  );
}

const defaultProfile = (): Profile => ({
  id: "local",
  heightCm: 170,
  weightKg: 70,
  birthYear: 1995,
  sex: "other",
  activityLevel: "moderate",
  goal: "maintain",
  targetCalories: 2200,
  targetProteinG: 140,
  targetCarbsG: 220,
  targetFatG: 70,
  units: "metric",
  dietaryPrefs: null,
  onboardingComplete: 0,
});

export const webStore = {
  ensureDefaultProfile(): Profile {
    if (typeof localStorage === "undefined") return defaultProfile();
    const raw = localStorage.getItem(PROFILE_KEY);
    if (raw) return JSON.parse(raw) as Profile;
    const profile = defaultProfile();
    localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
    return profile;
  },

  getProfile(): Profile {
    return this.ensureDefaultProfile();
  },

  saveProfile(profile: Profile): Profile {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
    return profile;
  },

  createManualMeal(input: {
    name: string;
    mealType?: string;
    notes?: string;
    source?: string;
    rawInput?: string | null;
    items: MealItemInput[];
  }): string {
    const id = newId();
    const ts = now();
    const meals = readMeals();
    meals.unshift({
      id,
      loggedAt: ts,
      name: input.name,
      mealType: input.mealType ?? null,
      source: input.source ?? "manual",
      imageUri: null,
      rawInput: input.rawInput ?? null,
      notes: input.notes ?? null,
      status: "confirmed",
      items: input.items.map((item) => ({
        id: newId(),
        name: item.name,
        quantity: item.quantity ?? null,
        unit: item.unit ?? null,
        grams: item.grams ?? null,
        calories: item.calories ?? null,
        proteinG: item.proteinG ?? null,
        carbsG: item.carbsG ?? null,
        fatG: item.fatG ?? null,
        confidence: item.confidence ?? 1,
        sourceDb: item.sourceDb ?? null,
        sourceRef: item.sourceRef ?? null,
      })),
    });
    writeMeals(meals);
    return id;
  },

  logMealFromPhoto(input: {
    id?: string;
    imageUri: string;
    hints?: string;
  }): string {
    const id = input.id ?? newId();
    const ts = now();
    const meals = readMeals();
    meals.unshift({
      id,
      loggedAt: ts,
      name: null,
      mealType: null,
      source: "photo",
      imageUri: input.imageUri,
      rawInput: input.hints?.trim() || null,
      notes: null,
      status: "pending",
      items: [],
    });
    writeMeals(meals);
    this.enqueueJob({
      type: "analyze_photo",
      mealId: id,
      payload: {
        imageUri: input.imageUri,
        hints: input.hints?.trim() || null,
      },
    });
    return id;
  },

  logMealFromText(text: string): string {
    const id = newId();
    const ts = now();
    const meals = readMeals();
    meals.unshift({
      id,
      loggedAt: ts,
      name: null,
      mealType: null,
      source: "text",
      imageUri: null,
      rawInput: text,
      notes: null,
      status: "pending",
      items: [],
    });
    writeMeals(meals);
    this.enqueueJob({
      type: "analyze_text",
      mealId: id,
      payload: { text },
    });
    return id;
  },

  applyAnalysis(
    mealId: string,
    analysis: MealAnalysis,
    _meta?: {
      provider?: string;
      model?: string;
      promptVersion?: string;
      latencyMs?: number;
      costUsd?: number | null;
      rawResponse?: string;
    },
  ): void {
    const meals = readMeals();
    const idx = meals.findIndex((m) => m.id === mealId);
    if (idx < 0) return;
    meals[idx] = {
      ...meals[idx]!,
      name: analysis.mealName,
      mealType: analysis.mealType,
      status: "analyzed",
      notes: analysis.assumptions.length ? analysis.assumptions.join("\n") : null,
      assumptions: analysis.assumptions,
      items: analysis.items.map((item) => ({
        id: newId(),
        name: item.name,
        quantity: item.quantity,
        unit: item.unit,
        grams: item.grams,
        calories: item.calories,
        proteinG: item.proteinG,
        carbsG: item.carbsG,
        fatG: item.fatG,
        confidence: item.confidence,
      })),
    };
    writeMeals(meals);
  },

  markMealFailed(mealId: string, _error: string): void {
    const meals = readMeals();
    const idx = meals.findIndex((m) => m.id === mealId);
    if (idx < 0) return;
    meals[idx] = { ...meals[idx]!, status: "failed" };
    writeMeals(meals);
  },

  replaceMealItems(mealId: string, items: MealItemInput[]): void {
    const meals = readMeals();
    const idx = meals.findIndex((m) => m.id === mealId);
    if (idx < 0) return;
    meals[idx] = {
      ...meals[idx]!,
      items: items.map((item) => ({
        id: newId(),
        name: item.name,
        quantity: item.quantity ?? null,
        unit: item.unit ?? null,
        grams: item.grams ?? null,
        calories: item.calories ?? null,
        proteinG: item.proteinG ?? null,
        carbsG: item.carbsG ?? null,
        fatG: item.fatG ?? null,
        confidence: item.confidence ?? 1,
      })),
    };
    writeMeals(meals);
  },

  confirmMeal(
    mealId: string,
    input: { name: string; items: MealItemInput[] },
  ): void {
    const meals = readMeals();
    const idx = meals.findIndex((m) => m.id === mealId);
    if (idx < 0) return;
    meals[idx] = {
      ...meals[idx]!,
      name: input.name,
      status: "confirmed",
      items: input.items.map((item) => ({
        id: newId(),
        name: item.name,
        quantity: item.quantity ?? null,
        unit: item.unit ?? null,
        grams: item.grams ?? null,
        calories: item.calories ?? null,
        proteinG: item.proteinG ?? null,
        carbsG: item.carbsG ?? null,
        fatG: item.fatG ?? null,
        confidence: item.confidence ?? 1,
      })),
    };
    writeMeals(meals);
  },

  async retryFailedMeal(mealId: string): Promise<void> {
    const meals = readMeals();
    const idx = meals.findIndex((m) => m.id === mealId);
    if (idx < 0) return;
    const meal = meals[idx]!;
    if (meal.source === "photo" && !meal.imageUri) throw new Error("Nothing to retry");
    if (meal.source !== "photo" && !meal.rawInput) throw new Error("Nothing to retry");
    meals[idx] = { ...meal, status: "pending" };
    writeMeals(meals);

    const jobList = readJobs();
    const failed = jobList.find((j) => j.mealId === mealId && j.status === "failed");
    if (failed) {
      this.requeueJobForMeal(mealId);
    } else if (meal.source === "photo" && meal.imageUri) {
      this.enqueueJob({
        type: "analyze_photo",
        mealId,
        payload: { imageUri: meal.imageUri, hints: meal.rawInput },
      });
    } else {
      this.enqueueJob({
        type: "analyze_text",
        mealId,
        payload: { text: meal.rawInput },
      });
    }
  },

  enqueueJob(input: {
    type: JobType;
    mealId: string;
    payload: Record<string, unknown>;
  }): Job {
    const ts = now();
    const job: Job = {
      id: newId(),
      type: input.type,
      payload: JSON.stringify(input.payload),
      mealId: input.mealId,
      attempts: 0,
      nextAttemptAt: ts,
      status: "queued",
      lastError: null,
      createdAt: ts,
      updatedAt: ts,
    };
    const list = readJobs();
    list.push(job);
    writeJobs(list);
    return job;
  },

  claimNextJob(): Job | null {
    const ts = now();
    const list = readJobs();
    const idx = list.findIndex(
      (j) => j.status === "queued" && j.nextAttemptAt <= ts,
    );
    if (idx < 0) return null;
    const job = { ...list[idx]!, status: "running" as const, updatedAt: ts };
    list[idx] = job;
    writeJobs(list);
    return job;
  },

  completeJob(id: string): void {
    const list = readJobs();
    const idx = list.findIndex((j) => j.id === id);
    if (idx < 0) return;
    list[idx] = { ...list[idx]!, status: "done", updatedAt: now(), lastError: null };
    writeJobs(list);
  },

  failJob(id: string, error: string): "retry" | "exhausted" {
    const list = readJobs();
    const idx = list.findIndex((j) => j.id === id);
    if (idx < 0) return "exhausted";
    const row = list[idx]!;
    const attempts = row.attempts + 1;
    const ts = now();
    if (attempts >= MAX_JOB_ATTEMPTS) {
      list[idx] = {
        ...row,
        attempts,
        status: "failed",
        lastError: error,
        updatedAt: ts,
      };
      writeJobs(list);
      return "exhausted";
    }
    list[idx] = {
      ...row,
      attempts,
      status: "queued",
      nextAttemptAt: ts + nextBackoffMs(attempts - 1),
      lastError: error,
      updatedAt: ts,
    };
    writeJobs(list);
    return "retry";
  },

  requeueJobForMeal(mealId: string): void {
    const list = readJobs();
    const ts = now();
    writeJobs(
      list.map((j) =>
        j.mealId === mealId && j.status === "failed"
          ? {
              ...j,
              status: "queued" as const,
              attempts: 0,
              nextAttemptAt: ts,
              lastError: null,
              updatedAt: ts,
            }
          : j,
      ),
    );
  },

  getMealsForDay(dayStartMs: number): MealWithItems[] {
    const dayEndMs = dayStartMs + 24 * 60 * 60 * 1000;
    return readMeals()
      .filter((m) => m.loggedAt >= dayStartMs && m.loggedAt < dayEndMs)
      .map(withTotals);
  },

  getMealById(id: string): MealWithItems | null {
    const meal = readMeals().find((m) => m.id === id);
    return meal ? withTotals(meal) : null;
  },

  softDeleteMeal(id: string): void {
    writeMeals(readMeals().filter((m) => m.id !== id));
  },

  repeatMeal(id: string): string | null {
    const original = this.getMealById(id);
    if (!original) return null;
    return this.createManualMeal({
      name: original.name ?? "Meal",
      mealType: original.mealType ?? undefined,
      notes: original.notes ?? undefined,
      source: "repeat",
      items: original.items.map((item) => ({
        name: item.name,
        quantity: item.quantity,
        unit: item.unit,
        grams: item.grams,
        calories: item.calories,
        proteinG: item.proteinG,
        carbsG: item.carbsG,
        fatG: item.fatG,
        confidence: item.confidence,
      })),
    });
  },

  getRecentMeals(limit = 50): MealWithItems[] {
    return readMeals()
      .sort((a, b) => b.loggedAt - a.loggedAt)
      .slice(0, limit)
      .map(withTotals);
  },

  getDayTotals(dayStartMs: number): MacroTotals {
    return sumMacros(
      this.getMealsForDay(dayStartMs)
        .filter((m) => m.status === "confirmed" || m.status === "analyzed")
        .map((m) => m.totals),
    );
  },
};
