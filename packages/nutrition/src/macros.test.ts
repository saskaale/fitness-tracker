import { describe, expect, it } from "vitest";
import { caloriesFromMacros, reconcileCalories, sumMacros } from "./macros";

describe("macros", () => {
  it("computes calories from macros", () => {
    expect(caloriesFromMacros(25, 30, 10)).toBe(310);
  });

  it("reconciles inconsistent calorie totals", () => {
    const result = reconcileCalories({
      calories: 900,
      proteinG: 25,
      carbsG: 30,
      fatG: 10,
    });
    expect(result.calories).toBe(310);
  });

  it("sums items", () => {
    expect(
      sumMacros([
        { calories: 100, proteinG: 10, carbsG: 5, fatG: 2 },
        { calories: 200, proteinG: 20, carbsG: 10, fatG: 4 },
      ]),
    ).toEqual({ calories: 300, proteinG: 30, carbsG: 15, fatG: 6 });
  });
});
