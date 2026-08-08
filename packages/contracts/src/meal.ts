import { z } from "zod";

/** Structure-only schema for OpenAI Structured Outputs strict mode. */
export const MealItemWireSchema = z.object({
  name: z.string(),
  quantity: z.number(),
  unit: z.enum(["g", "ml", "piece", "cup", "tbsp", "serving"]),
  grams: z.number().nullable(),
  calories: z.number(),
  proteinG: z.number(),
  carbsG: z.number(),
  fatG: z.number(),
  fiberG: z.number().nullable(),
  confidence: z.number(),
});

export const MealAnalysisWireSchema = z.object({
  mealName: z.string(),
  mealType: z.enum(["breakfast", "lunch", "dinner", "snack"]),
  items: z.array(MealItemWireSchema),
  overallConfidence: z.number(),
  assumptions: z.array(z.string()),
  clarifyingQuestion: z.string().nullable(),
});

/** Runtime validation with numeric constraints. */
export const MealAnalysisSchema = MealAnalysisWireSchema.extend({
  items: z
    .array(
      MealItemWireSchema.extend({
        name: z.string().min(1),
        quantity: z.number().positive(),
        calories: z.number().nonnegative(),
        proteinG: z.number().nonnegative(),
        carbsG: z.number().nonnegative(),
        fatG: z.number().nonnegative(),
        confidence: z.number().min(0).max(1),
      }),
    )
    .max(20),
  overallConfidence: z.number().min(0).max(1),
  assumptions: z.array(z.string()).max(5),
});

export type MealItem = z.infer<typeof MealItemWireSchema>;
export type MealAnalysis = z.infer<typeof MealAnalysisSchema>;
export type MealType = MealAnalysis["mealType"];
export type MealUnit = MealItem["unit"];
