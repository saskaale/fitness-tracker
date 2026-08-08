import { eq } from "drizzle-orm";
import { dailyTargets, type ActivityLevel, type Goal, type Sex } from "@plate/nutrition";
import { usesWebStore } from "../backend";
import { userProfile } from "../schema";
import { webStore } from "../webStore";
import { now } from "../../lib/id";

async function sqliteDb() {
  const { getDbSync } = await import("../client");
  return getDbSync();
}

const PROFILE_ID = "local";

export type Profile = {
  id: string;
  heightCm: number | null;
  weightKg: number | null;
  birthYear: number | null;
  sex: string | null;
  activityLevel: string | null;
  goal: string | null;
  targetCalories: number | null;
  targetProteinG: number | null;
  targetCarbsG: number | null;
  targetFatG: number | null;
  units: string;
  dietaryPrefs: string | null;
  onboardingComplete: number;
};

export async function ensureDefaultProfile(): Promise<Profile> {
  if (usesWebStore()) return webStore.ensureDefaultProfile();

  const db = await sqliteDb();
  const existing = await db
    .select()
    .from(userProfile)
    .where(eq(userProfile.id, PROFILE_ID))
    .limit(1)
    .then((rows) => rows[0]);
  if (existing) return existing;

  const ts = now();
  const defaults = {
    id: PROFILE_ID,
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
    createdAt: ts,
    updatedAt: ts,
  };

  await db.insert(userProfile).values(defaults);
  return defaults;
}

export async function getProfile(): Promise<Profile> {
  return ensureDefaultProfile();
}

export async function saveOnboarding(input: {
  heightCm: number;
  weightKg: number;
  birthYear: number;
  sex: Sex;
  activityLevel: ActivityLevel;
  goal: Goal;
}): Promise<Profile> {
  const age = new Date().getFullYear() - input.birthYear;
  const targets = dailyTargets({
    weightKg: input.weightKg,
    heightCm: input.heightCm,
    age,
    sex: input.sex,
    activity: input.activityLevel,
    goal: input.goal,
  });

  if (usesWebStore()) {
    const current = webStore.ensureDefaultProfile();
    return webStore.saveProfile({
      ...current,
      heightCm: input.heightCm,
      weightKg: input.weightKg,
      birthYear: input.birthYear,
      sex: input.sex,
      activityLevel: input.activityLevel,
      goal: input.goal,
      targetCalories: targets.calories,
      targetProteinG: targets.proteinG,
      targetCarbsG: targets.carbsG,
      targetFatG: targets.fatG,
      onboardingComplete: 1,
    });
  }

  await ensureDefaultProfile();
  const db = await sqliteDb();
  await db
    .update(userProfile)
    .set({
      heightCm: input.heightCm,
      weightKg: input.weightKg,
      birthYear: input.birthYear,
      sex: input.sex,
      activityLevel: input.activityLevel,
      goal: input.goal,
      targetCalories: targets.calories,
      targetProteinG: targets.proteinG,
      targetCarbsG: targets.carbsG,
      targetFatG: targets.fatG,
      onboardingComplete: 1,
      updatedAt: now(),
    })
    .where(eq(userProfile.id, PROFILE_ID));

  return getProfile();
}

export async function updateTargets(input: {
  targetCalories: number;
  targetProteinG: number;
  targetCarbsG: number;
  targetFatG: number;
}): Promise<Profile> {
  if (usesWebStore()) {
    const current = webStore.ensureDefaultProfile();
    return webStore.saveProfile({ ...current, ...input });
  }

  await ensureDefaultProfile();
  const db = await sqliteDb();
  await db
    .update(userProfile)
    .set({
      ...input,
      updatedAt: now(),
    })
    .where(eq(userProfile.id, PROFILE_ID));
  return getProfile();
}
