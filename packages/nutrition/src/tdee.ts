export type Sex = "female" | "male" | "other";
export type ActivityLevel = "sedentary" | "light" | "moderate" | "active" | "very_active";
export type Goal = "lose_fat" | "maintain" | "build_muscle";

const ACTIVITY_MULTIPLIER: Record<ActivityLevel, number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
  very_active: 1.9,
};

/** Mifflin–St Jeor BMR. */
export function bmr(params: {
  weightKg: number;
  heightCm: number;
  age: number;
  sex: Sex;
}): number {
  const base = 10 * params.weightKg + 6.25 * params.heightCm - 5 * params.age;
  if (params.sex === "male") return base + 5;
  if (params.sex === "female") return base - 161;
  return base - 78;
}

export function tdee(params: {
  weightKg: number;
  heightCm: number;
  age: number;
  sex: Sex;
  activity: ActivityLevel;
}): number {
  return bmr(params) * ACTIVITY_MULTIPLIER[params.activity];
}

const MIN_CALORIES: Record<Sex, number> = {
  female: 1200,
  male: 1500,
  other: 1350,
};

export function dailyTargets(params: {
  weightKg: number;
  heightCm: number;
  age: number;
  sex: Sex;
  activity: ActivityLevel;
  goal: Goal;
}): {
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  clamped: boolean;
} {
  const maintenance = tdee(params);
  let calories = maintenance;
  if (params.goal === "lose_fat") calories = maintenance - 400;
  if (params.goal === "build_muscle") calories = maintenance + 250;

  const floor = MIN_CALORIES[params.sex];
  const clamped = calories < floor;
  calories = Math.max(floor, Math.round(calories));

  const proteinG = Math.round(params.weightKg * (params.goal === "build_muscle" ? 2.0 : 1.8));
  const fatG = Math.round((calories * 0.28) / 9);
  const carbsG = Math.max(0, Math.round((calories - proteinG * 4 - fatG * 9) / 4));

  return { calories, proteinG, carbsG, fatG, clamped };
}
