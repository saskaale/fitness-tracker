import { and, desc, eq, gte, isNull, lt, sql } from "drizzle-orm";
import type { MealAnalysis } from "@plate/contracts";
import { sumMacros, type MacroTotals } from "@plate/nutrition";
import { usesWebStore } from "../backend";
import { analysisRuns, corrections, jobs, mealItems, meals } from "../schema";
import { webStore } from "../webStore";
import { enqueueJob, requeueJobForMeal } from "./jobs";
import { newId, now } from "../../lib/id";

async function sqliteDb() {
  const { getDbSync } = await import("../client");
  return getDbSync();
}

export type MealItemInput = {
  name: string;
  quantity?: number | null;
  unit?: string | null;
  grams?: number | null;
  calories?: number | null;
  proteinG?: number | null;
  carbsG?: number | null;
  fatG?: number | null;
  fiberG?: number | null;
  confidence?: number | null;
  sourceDb?: string | null;
  sourceRef?: string | null;
};

export type MealWithItems = {
  id: string;
  loggedAt: number;
  name: string | null;
  mealType: string | null;
  source: string;
  imageUri: string | null;
  rawInput: string | null;
  notes: string | null;
  status: string;
  items: Array<{
    id: string;
    name: string;
    quantity: number | null;
    unit: string | null;
    grams: number | null;
    calories: number | null;
    proteinG: number | null;
    carbsG: number | null;
    fatG: number | null;
    confidence: number | null;
    sourceDb?: string | null;
    sourceRef?: string | null;
  }>;
  totals: MacroTotals;
};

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

export async function createManualMeal(input: {
  name: string;
  mealType?: string;
  notes?: string;
  source?: string;
  rawInput?: string | null;
  items: MealItemInput[];
}): Promise<string> {
  if (usesWebStore()) return webStore.createManualMeal(input);

  const db = await sqliteDb();
  const id = newId();
  const ts = now();

  await db.transaction(async (tx) => {
    await tx.insert(meals).values({
      id,
      loggedAt: ts,
      name: input.name,
      mealType: input.mealType ?? null,
      source: input.source ?? "manual",
      imageUri: null,
      rawInput: input.rawInput ?? null,
      notes: input.notes ?? null,
      status: "confirmed",
      createdAt: ts,
      updatedAt: ts,
      deletedAt: null,
    });

    for (const item of input.items) {
      await tx.insert(mealItems).values({
        id: newId(),
        mealId: id,
        name: item.name,
        quantity: item.quantity ?? null,
        unit: item.unit ?? null,
        grams: item.grams ?? null,
        calories: item.calories ?? null,
        proteinG: item.proteinG ?? null,
        carbsG: item.carbsG ?? null,
        fatG: item.fatG ?? null,
        fiberG: item.fiberG ?? null,
        sugarG: null,
        sodiumMg: null,
        confidence: item.confidence ?? 1,
        sourceDb: item.sourceDb ?? null,
        sourceRef: item.sourceRef ?? null,
        wasEdited: 0,
      });
    }
  });

  return id;
}

/** Create a pending photo meal and enqueue analysis. */
export async function logMealFromPhoto(input: {
  id?: string;
  imageUri: string;
  hints?: string;
}): Promise<string> {
  if (usesWebStore()) {
    return webStore.logMealFromPhoto(input);
  }

  const db = await sqliteDb();
  const id = input.id ?? newId();
  const jobId = newId();
  const ts = now();

  await db.transaction(async (tx) => {
    await tx.insert(meals).values({
      id,
      loggedAt: ts,
      name: null,
      mealType: null,
      source: "photo",
      imageUri: input.imageUri,
      rawInput: input.hints?.trim() || null,
      notes: null,
      status: "pending",
      createdAt: ts,
      updatedAt: ts,
      deletedAt: null,
    });

    await tx.insert(jobs).values({
      id: jobId,
      type: "analyze_photo",
      payload: JSON.stringify({
        imageUri: input.imageUri,
        hints: input.hints?.trim() || null,
      }),
      mealId: id,
      attempts: 0,
      nextAttemptAt: ts,
      status: "queued",
      lastError: null,
      createdAt: ts,
      updatedAt: ts,
    });
  });

  return id;
}

/** Create a pending text meal and enqueue analysis. */
export async function logMealFromText(text: string): Promise<string> {
  const trimmed = text.trim();
  if (!trimmed) throw new Error("Empty meal description");

  if (usesWebStore()) {
    return webStore.logMealFromText(trimmed);
  }

  const db = await sqliteDb();
  const id = newId();
  const jobId = newId();
  const ts = now();

  await db.transaction(async (tx) => {
    await tx.insert(meals).values({
      id,
      loggedAt: ts,
      name: null,
      mealType: null,
      source: "text",
      imageUri: null,
      rawInput: trimmed,
      notes: null,
      status: "pending",
      createdAt: ts,
      updatedAt: ts,
      deletedAt: null,
    });

    await tx.insert(jobs).values({
      id: jobId,
      type: "analyze_text",
      payload: JSON.stringify({ text: trimmed }),
      mealId: id,
      attempts: 0,
      nextAttemptAt: ts,
      status: "queued",
      lastError: null,
      createdAt: ts,
      updatedAt: ts,
    });
  });

  return id;
}

export async function applyAnalysis(
  mealId: string,
  analysis: MealAnalysis,
  meta?: {
    provider?: string;
    model?: string;
    promptVersion?: string;
    latencyMs?: number;
    costUsd?: number | null;
    rawResponse?: string;
  },
): Promise<void> {
  if (usesWebStore()) {
    webStore.applyAnalysis(mealId, analysis, meta);
    return;
  }

  const db = await sqliteDb();
  const ts = now();

  await db.transaction(async (tx) => {
    await tx.delete(mealItems).where(eq(mealItems.mealId, mealId));

    for (const item of analysis.items) {
      await tx.insert(mealItems).values({
        id: newId(),
        mealId,
        name: item.name,
        quantity: item.quantity,
        unit: item.unit,
        grams: item.grams,
        calories: item.calories,
        proteinG: item.proteinG,
        carbsG: item.carbsG,
        fatG: item.fatG,
        fiberG: item.fiberG,
        sugarG: null,
        sodiumMg: null,
        confidence: item.confidence,
        sourceDb: null,
        sourceRef: null,
        wasEdited: 0,
      });
    }

    await tx
      .update(meals)
      .set({
        name: analysis.mealName,
        mealType: analysis.mealType,
        status: "analyzed",
        notes: analysis.assumptions.length
          ? analysis.assumptions.join("\n")
          : null,
        updatedAt: ts,
      })
      .where(eq(meals.id, mealId));

    await tx.insert(analysisRuns).values({
      id: newId(),
      mealId,
      provider: meta?.provider ?? "openai",
      model: meta?.model ?? null,
      promptVersion: meta?.promptVersion ?? null,
      latencyMs: meta?.latencyMs ?? null,
      costUsd: meta?.costUsd ?? null,
      rawResponse: meta?.rawResponse ?? JSON.stringify(analysis),
      error: null,
      createdAt: ts,
    });
  });
}

export async function markMealFailed(mealId: string, error: string): Promise<void> {
  if (usesWebStore()) {
    webStore.markMealFailed(mealId, error);
    return;
  }

  const db = await sqliteDb();
  const ts = now();
  await db
    .update(meals)
    .set({ status: "failed", updatedAt: ts })
    .where(eq(meals.id, mealId));

  await db.insert(analysisRuns).values({
    id: newId(),
    mealId,
    provider: "openai",
    model: null,
    promptVersion: null,
    latencyMs: null,
    costUsd: null,
    rawResponse: null,
    error,
    createdAt: ts,
  });
}

export async function replaceMealItems(
  mealId: string,
  items: MealItemInput[],
): Promise<void> {
  if (usesWebStore()) {
    webStore.replaceMealItems(mealId, items);
    return;
  }

  const db = await sqliteDb();
  const ts = now();
  await db.transaction(async (tx) => {
    await tx.delete(mealItems).where(eq(mealItems.mealId, mealId));
    for (const item of items) {
      await tx.insert(mealItems).values({
        id: newId(),
        mealId,
        name: item.name,
        quantity: item.quantity ?? null,
        unit: item.unit ?? null,
        grams: item.grams ?? null,
        calories: item.calories ?? null,
        proteinG: item.proteinG ?? null,
        carbsG: item.carbsG ?? null,
        fatG: item.fatG ?? null,
        fiberG: item.fiberG ?? null,
        sugarG: null,
        sodiumMg: null,
        confidence: item.confidence ?? 1,
        sourceDb: null,
        sourceRef: null,
        wasEdited: item.confidence === 1 ? 1 : 0,
      });
    }
    await tx.update(meals).set({ updatedAt: ts }).where(eq(meals.id, mealId));
  });
}

export async function confirmMeal(
  mealId: string,
  input: {
    name: string;
    items: MealItemInput[];
    previousItems?: Array<{ id: string; name: string; calories: number | null }>;
  },
): Promise<void> {
  if (usesWebStore()) {
    webStore.confirmMeal(mealId, input);
    return;
  }

  const db = await sqliteDb();
  const ts = now();

  await db.transaction(async (tx) => {
    await tx.delete(mealItems).where(eq(mealItems.mealId, mealId));

    for (const item of input.items) {
      await tx.insert(mealItems).values({
        id: newId(),
        mealId,
        name: item.name,
        quantity: item.quantity ?? null,
        unit: item.unit ?? null,
        grams: item.grams ?? null,
        calories: item.calories ?? null,
        proteinG: item.proteinG ?? null,
        carbsG: item.carbsG ?? null,
        fatG: item.fatG ?? null,
        fiberG: item.fiberG ?? null,
        sugarG: null,
        sodiumMg: null,
        confidence: item.confidence ?? 1,
        sourceDb: null,
        sourceRef: null,
        wasEdited: 1,
      });
    }

    await tx
      .update(meals)
      .set({
        name: input.name,
        status: "confirmed",
        updatedAt: ts,
      })
      .where(eq(meals.id, mealId));

    // Lightweight correction trail: calorie changes vs previous AI values
    if (input.previousItems) {
      for (let i = 0; i < input.items.length; i++) {
        const prev = input.previousItems[i];
        const next = input.items[i];
        if (!prev || !next) continue;
        if ((prev.calories ?? null) !== (next.calories ?? null)) {
          await tx.insert(corrections).values({
            id: newId(),
            mealItemId: prev.id,
            field: "calories",
            aiValue: prev.calories != null ? String(prev.calories) : null,
            userValue: next.calories != null ? String(next.calories) : null,
            createdAt: ts,
          });
        }
      }
    }
  });
}

export async function retryFailedMeal(mealId: string): Promise<void> {
  if (usesWebStore()) {
    await webStore.retryFailedMeal(mealId);
    return;
  }

  const meal = await getMealById(mealId);
  if (!meal) throw new Error("Meal not found");
  if (meal.source === "photo" && !meal.imageUri) throw new Error("Nothing to retry");
  if (meal.source !== "photo" && !meal.rawInput) throw new Error("Nothing to retry");

  const db = await sqliteDb();
  await db
    .update(meals)
    .set({ status: "pending", updatedAt: now() })
    .where(eq(meals.id, mealId));

  const existing = await db
    .select()
    .from(jobs)
    .where(eq(jobs.mealId, mealId))
    .limit(1)
    .then((rows) => rows[0]);

  if (existing && existing.status === "failed") {
    await requeueJobForMeal(mealId);
  } else if (meal.source === "photo" && meal.imageUri) {
    await enqueueJob({
      type: "analyze_photo",
      mealId,
      payload: { imageUri: meal.imageUri, hints: meal.rawInput },
    });
  } else {
    await enqueueJob({
      type: "analyze_text",
      mealId,
      payload: { text: meal.rawInput },
    });
  }
}

export async function getMealsForDay(dayStartMs: number): Promise<MealWithItems[]> {
  if (usesWebStore()) return webStore.getMealsForDay(dayStartMs);

  const db = await sqliteDb();
  const dayEndMs = dayStartMs + 24 * 60 * 60 * 1000;
  const rows = await db
    .select()
    .from(meals)
    .where(
      and(
        isNull(meals.deletedAt),
        gte(meals.loggedAt, dayStartMs),
        lt(meals.loggedAt, dayEndMs),
      ),
    )
    .orderBy(desc(meals.loggedAt));

  const result: MealWithItems[] = [];
  for (const meal of rows) {
    const items = await db.select().from(mealItems).where(eq(mealItems.mealId, meal.id));
    result.push({ ...meal, items, totals: toTotals(items) });
  }
  return result;
}

export async function getMealById(id: string): Promise<MealWithItems | null> {
  if (usesWebStore()) return webStore.getMealById(id);

  const db = await sqliteDb();
  const meal = await db
    .select()
    .from(meals)
    .where(and(eq(meals.id, id), isNull(meals.deletedAt)))
    .limit(1)
    .then((rows) => rows[0]);
  if (!meal) return null;
  const items = await db.select().from(mealItems).where(eq(mealItems.mealId, id));
  return { ...meal, items, totals: toTotals(items) };
}

export async function softDeleteMeal(id: string): Promise<void> {
  if (usesWebStore()) {
    webStore.softDeleteMeal(id);
    return;
  }

  const db = await sqliteDb();
  await db
    .update(meals)
    .set({ deletedAt: now(), updatedAt: now() })
    .where(eq(meals.id, id));
}

export async function repeatMeal(id: string): Promise<string | null> {
  if (usesWebStore()) return webStore.repeatMeal(id);

  const original = await getMealById(id);
  if (!original) return null;

  const db = await sqliteDb();
  const newMealId = newId();
  const ts = now();

  await db.transaction(async (tx) => {
    await tx.insert(meals).values({
      id: newMealId,
      loggedAt: ts,
      name: original.name,
      mealType: original.mealType,
      source: "repeat",
      imageUri: null,
      rawInput: original.rawInput,
      notes: original.notes,
      status: "confirmed",
      createdAt: ts,
      updatedAt: ts,
      deletedAt: null,
    });

    for (const item of original.items) {
      await tx.insert(mealItems).values({
        id: newId(),
        mealId: newMealId,
        name: item.name,
        quantity: item.quantity,
        unit: item.unit,
        grams: item.grams,
        calories: item.calories,
        proteinG: item.proteinG,
        carbsG: item.carbsG,
        fatG: item.fatG,
        fiberG: null,
        sugarG: null,
        sodiumMg: null,
        confidence: item.confidence,
        sourceDb: null,
        sourceRef: null,
        wasEdited: 0,
      });
    }
  });

  return newMealId;
}

export async function getRecentMeals(limit = 50): Promise<MealWithItems[]> {
  if (usesWebStore()) return webStore.getRecentMeals(limit);

  const db = await sqliteDb();
  const rows = await db
    .select()
    .from(meals)
    .where(isNull(meals.deletedAt))
    .orderBy(desc(meals.loggedAt))
    .limit(limit);

  const result: MealWithItems[] = [];
  for (const meal of rows) {
    const items = await db.select().from(mealItems).where(eq(mealItems.mealId, meal.id));
    result.push({ ...meal, items, totals: toTotals(items) });
  }
  return result;
}

export async function getDayTotals(dayStartMs: number): Promise<MacroTotals> {
  if (usesWebStore()) return webStore.getDayTotals(dayStartMs);

  const db = await sqliteDb();
  const dayEndMs = dayStartMs + 24 * 60 * 60 * 1000;
  const row = await db
    .select({
      calories: sql<number>`coalesce(sum(${mealItems.calories}), 0)`,
      proteinG: sql<number>`coalesce(sum(${mealItems.proteinG}), 0)`,
      carbsG: sql<number>`coalesce(sum(${mealItems.carbsG}), 0)`,
      fatG: sql<number>`coalesce(sum(${mealItems.fatG}), 0)`,
    })
    .from(mealItems)
    .innerJoin(meals, eq(mealItems.mealId, meals.id))
    .where(
      and(
        isNull(meals.deletedAt),
        gte(meals.loggedAt, dayStartMs),
        lt(meals.loggedAt, dayEndMs),
      ),
    )
    .limit(1)
    .then((rows) => rows[0]);

  return {
    calories: Number(row?.calories ?? 0),
    proteinG: Number(row?.proteinG ?? 0),
    carbsG: Number(row?.carbsG ?? 0),
    fatG: Number(row?.fatG ?? 0),
  };
}

export function startOfLocalDay(date = new Date()): number {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}
