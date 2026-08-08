export type MacroTotals = {
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
};

export function caloriesFromMacros(proteinG: number, carbsG: number, fatG: number): number {
  return 4 * proteinG + 4 * carbsG + 9 * fatG;
}

/** Recompute calories from macros when the total is inconsistent. */
export function reconcileCalories(item: MacroTotals, tolerance = 0.15): MacroTotals {
  const expected = caloriesFromMacros(item.proteinG, item.carbsG, item.fatG);
  if (expected <= 0) return item;
  const delta = Math.abs(item.calories - expected) / expected;
  if (delta <= tolerance) return item;
  return { ...item, calories: Math.round(expected) };
}

export function sumMacros(items: MacroTotals[]): MacroTotals {
  return items.reduce(
    (acc, item) => ({
      calories: acc.calories + item.calories,
      proteinG: acc.proteinG + item.proteinG,
      carbsG: acc.carbsG + item.carbsG,
      fatG: acc.fatG + item.fatG,
    }),
    { calories: 0, proteinG: 0, carbsG: 0, fatG: 0 },
  );
}

export function roundMacros(item: MacroTotals, digits = 0): MacroTotals {
  const f = 10 ** digits;
  return {
    calories: Math.round(item.calories * f) / f,
    proteinG: Math.round(item.proteinG * f) / f,
    carbsG: Math.round(item.carbsG * f) / f,
    fatG: Math.round(item.fatG * f) / f,
  };
}
