export type MacroTargets = {
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
};

export function caloriesFromMacros(proteinG: number, carbsG: number, fatG: number): number {
  return Math.round(4 * proteinG + 4 * carbsG + 9 * fatG);
}

/** Scale macros so calorie total changes while P/C/F calorie shares stay the same. */
export function scaleMacrosToCalories(current: MacroTargets, nextCalories: number): MacroTargets {
  const calories = Math.max(0, Math.round(nextCalories));
  const fromMacros = caloriesFromMacros(current.proteinG, current.carbsG, current.fatG);
  const basis = fromMacros > 0 ? fromMacros : current.calories;

  if (basis <= 0 || calories <= 0) {
    return { calories, proteinG: 0, carbsG: 0, fatG: 0 };
  }

  const factor = calories / basis;
  return {
    calories,
    proteinG: Math.round(current.proteinG * factor),
    carbsG: Math.round(current.carbsG * factor),
    fatG: Math.round(current.fatG * factor),
  };
}

export function withMacroChange(
  current: MacroTargets,
  field: "proteinG" | "carbsG" | "fatG",
  value: number,
): MacroTargets {
  const next = {
    ...current,
    [field]: Math.max(0, Math.round(value)),
  };
  return {
    ...next,
    calories: caloriesFromMacros(next.proteinG, next.carbsG, next.fatG),
  };
}
