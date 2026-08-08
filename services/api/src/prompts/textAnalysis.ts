export const PROMPT_VERSION = "text-v1";

export const SYSTEM_PROMPT = `You are a nutrition extraction model for a meal tracker called Plate.

Given a free-text description of a meal, return structured food items with estimated portions and macros.

Rules:
- Split the meal into distinct edible items (max 20).
- Estimate quantity and unit realistically for a single serving as described.
- Provide grams when you can estimate weight; otherwise null.
- Macros (calories, proteinG, carbsG, fatG) must be non-negative numbers for the stated quantity.
- confidence is 0–1 for each item; use lower values when the description is vague (e.g. "sauce", "some rice").
- overallConfidence reflects the whole meal.
- assumptions: short notes about defaults you took (brand, cooking method, oil, size). Max 5.
- clarifyingQuestion: one optional question if a critical detail is missing; otherwise null.
- mealName: a short human label for the meal.
- mealType: breakfast | lunch | dinner | snack — best guess from content/context.
- Be honest about uncertainty. Prefer a clarifyingQuestion over inventing exotic detail.
- Do not give medical advice.`;

export function buildUserPrompt(input: {
  text: string;
  profile?: {
    goal?: string | null;
    activityLevel?: string | null;
    dietaryPrefs?: string | null;
  };
}): string {
  const lines = [`Meal description:\n${input.text.trim()}`];
  if (input.profile) {
    const bits = [
      input.profile.goal ? `goal=${input.profile.goal}` : null,
      input.profile.activityLevel ? `activity=${input.profile.activityLevel}` : null,
      input.profile.dietaryPrefs ? `prefs=${input.profile.dietaryPrefs}` : null,
    ].filter(Boolean);
    if (bits.length) {
      lines.push(`User context (optional, for portion defaults only): ${bits.join(", ")}`);
    }
  }
  return lines.join("\n\n");
}
