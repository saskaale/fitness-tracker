import { and, asc, eq, lte } from "drizzle-orm";
import { usesWebStore } from "../backend";
import { jobs } from "../schema";
import { webStore } from "../webStore";
import { newId, now } from "../../lib/id";

export type JobType = "analyze_photo" | "analyze_text" | "ground_items";
export type JobStatus = "queued" | "running" | "failed" | "done";

export type Job = {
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

export const JOB_BACKOFF_MS = [2_000, 8_000, 30_000, 120_000, 600_000] as const;
export const MAX_JOB_ATTEMPTS = 5;

async function sqliteDb() {
  const { getDbSync } = await import("../client");
  return getDbSync();
}

export function nextBackoffMs(attempts: number): number {
  return JOB_BACKOFF_MS[Math.min(attempts, JOB_BACKOFF_MS.length - 1)] ?? 600_000;
}

export async function enqueueJob(input: {
  type: JobType;
  mealId: string;
  payload: Record<string, unknown>;
}): Promise<Job> {
  if (usesWebStore()) {
    return webStore.enqueueJob(input);
  }

  const db = await sqliteDb();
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

  await db.insert(jobs).values(job);
  return job;
}

export async function claimNextJob(): Promise<Job | null> {
  if (usesWebStore()) {
    return webStore.claimNextJob();
  }

  const db = await sqliteDb();
  const ts = now();
  const row = await db
    .select()
    .from(jobs)
    .where(and(eq(jobs.status, "queued"), lte(jobs.nextAttemptAt, ts)))
    .orderBy(asc(jobs.nextAttemptAt))
    .limit(1)
    .then((rows) => rows[0]);

  if (!row) return null;

  await db
    .update(jobs)
    .set({ status: "running", updatedAt: ts })
    .where(and(eq(jobs.id, row.id), eq(jobs.status, "queued")));

  return {
    id: row.id,
    type: row.type as JobType,
    payload: row.payload,
    mealId: row.mealId,
    attempts: row.attempts,
    nextAttemptAt: row.nextAttemptAt,
    status: "running",
    lastError: row.lastError,
    createdAt: row.createdAt,
    updatedAt: ts,
  };
}

export async function completeJob(id: string): Promise<void> {
  if (usesWebStore()) {
    webStore.completeJob(id);
    return;
  }

  const db = await sqliteDb();
  await db
    .update(jobs)
    .set({ status: "done", updatedAt: now(), lastError: null })
    .where(eq(jobs.id, id));
}

export async function failJob(id: string, error: string): Promise<"retry" | "exhausted"> {
  if (usesWebStore()) {
    return webStore.failJob(id, error);
  }

  const db = await sqliteDb();
  const row = await db
    .select()
    .from(jobs)
    .where(eq(jobs.id, id))
    .limit(1)
    .then((rows) => rows[0]);

  if (!row) return "exhausted";

  const attempts = row.attempts + 1;
  const ts = now();

  if (attempts >= MAX_JOB_ATTEMPTS) {
    await db
      .update(jobs)
      .set({
        attempts,
        status: "failed",
        lastError: error,
        updatedAt: ts,
      })
      .where(eq(jobs.id, id));
    return "exhausted";
  }

  await db
    .update(jobs)
    .set({
      attempts,
      status: "queued",
      nextAttemptAt: ts + nextBackoffMs(attempts - 1),
      lastError: error,
      updatedAt: ts,
    })
    .where(eq(jobs.id, id));
  return "retry";
}

export async function requeueJobForMeal(mealId: string): Promise<void> {
  if (usesWebStore()) {
    webStore.requeueJobForMeal(mealId);
    return;
  }

  const db = await sqliteDb();
  const ts = now();
  await db
    .update(jobs)
    .set({
      status: "queued",
      attempts: 0,
      nextAttemptAt: ts,
      lastError: null,
      updatedAt: ts,
    })
    .where(and(eq(jobs.mealId, mealId), eq(jobs.status, "failed")));
}
