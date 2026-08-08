export const PHOTO_PROMPT_VERSION = "photo-v1";

export const PHOTO_SYSTEM_PROMPT = `You are a nutrition extraction model for a meal tracker called Plate.

Given a photo of a meal (and optional text hints), return structured food items with estimated portions and macros.

Rules:
- Identify distinct edible items visible on the plate or in the frame (max 20).
- Estimate quantity and unit realistically for what you see; prefer grams when weight can be inferred.
- Macros (calories, proteinG, carbsG, fatG) must be non-negative numbers for the stated quantity.
- confidence is 0–1 for each item; lower when the food is occluded, blurred, or ambiguous.
- overallConfidence reflects the whole meal.
- assumptions: short notes about defaults (oil, sauces under food, brand, size). Max 5.
- clarifyingQuestion: one optional question if a critical detail is missing; otherwise null.
- mealName: a short human label for the meal.
- mealType: breakfast | lunch | dinner | snack — best guess.
- Be honest about uncertainty. Prefer a clarifyingQuestion over inventing detail you cannot see.
- Do not give medical advice.`;

export function buildPhotoUserText(input: {
  hints?: string | null;
  profile?: {
    goal?: string | null;
    activityLevel?: string | null;
    dietaryPrefs?: string | null;
  };
}): string {
  const lines = [
    "Analyze the meal in this photo. Return structured items with portions and macros.",
  ];
  if (input.hints?.trim()) {
    lines.push(`User hints:\n${input.hints.trim()}`);
  }
  if (input.profile) {
    const bits = [
      input.profile.goal ? `goal=${input.profile.goal}` : null,
      input.profile.activityLevel ? `activity=${input.profile.activityLevel}` : null,
      input.profile.dietaryPrefs ? `prefs=${input.profile.dietaryPrefs}` : null,
    ].filter(Boolean);
    if (bits.length) {
      lines.push(`User context (optional): ${bits.join(", ")}`);
    }
  }
  return lines.join("\n\n");
}
