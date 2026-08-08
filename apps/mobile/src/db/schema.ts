import { integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const meals = sqliteTable("meals", {
  id: text("id").primaryKey(),
  loggedAt: integer("logged_at").notNull(),
  name: text("name"),
  mealType: text("meal_type"),
  source: text("source").notNull(),
  imageUri: text("image_uri"),
  rawInput: text("raw_input"),
  notes: text("notes"),
  status: text("status").notNull(),
  createdAt: integer("created_at").notNull(),
  updatedAt: integer("updated_at").notNull(),
  deletedAt: integer("deleted_at"),
});

export const mealItems = sqliteTable("meal_items", {
  id: text("id").primaryKey(),
  mealId: text("meal_id")
    .notNull()
    .references(() => meals.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  quantity: real("quantity"),
  unit: text("unit"),
  grams: real("grams"),
  calories: real("calories"),
  proteinG: real("protein_g"),
  carbsG: real("carbs_g"),
  fatG: real("fat_g"),
  fiberG: real("fiber_g"),
  sugarG: real("sugar_g"),
  sodiumMg: real("sodium_mg"),
  confidence: real("confidence"),
  sourceDb: text("source_db"),
  sourceRef: text("source_ref"),
  wasEdited: integer("was_edited").notNull().default(0),
});

export const analysisRuns = sqliteTable("analysis_runs", {
  id: text("id").primaryKey(),
  mealId: text("meal_id").references(() => meals.id),
  provider: text("provider"),
  model: text("model"),
  promptVersion: text("prompt_version"),
  latencyMs: integer("latency_ms"),
  costUsd: real("cost_usd"),
  rawResponse: text("raw_response"),
  error: text("error"),
  createdAt: integer("created_at").notNull(),
});

export const corrections = sqliteTable("corrections", {
  id: text("id").primaryKey(),
  mealItemId: text("meal_item_id"),
  field: text("field"),
  aiValue: text("ai_value"),
  userValue: text("user_value"),
  createdAt: integer("created_at").notNull(),
});

export const userProfile = sqliteTable("user_profile", {
  id: text("id").primaryKey(),
  heightCm: real("height_cm"),
  weightKg: real("weight_kg"),
  birthYear: integer("birth_year"),
  sex: text("sex"),
  activityLevel: text("activity_level"),
  goal: text("goal"),
  targetCalories: integer("target_calories"),
  targetProteinG: integer("target_protein_g"),
  targetCarbsG: integer("target_carbs_g"),
  targetFatG: integer("target_fat_g"),
  units: text("units").notNull().default("metric"),
  dietaryPrefs: text("dietary_prefs"),
  onboardingComplete: integer("onboarding_complete").notNull().default(0),
  createdAt: integer("created_at").notNull(),
  updatedAt: integer("updated_at").notNull(),
});

export const jobs = sqliteTable("jobs", {
  id: text("id").primaryKey(),
  type: text("type").notNull(),
  payload: text("payload").notNull(),
  mealId: text("meal_id"),
  attempts: integer("attempts").notNull().default(0),
  nextAttemptAt: integer("next_attempt_at").notNull(),
  status: text("status").notNull(),
  lastError: text("last_error"),
  createdAt: integer("created_at").notNull(),
  updatedAt: integer("updated_at").notNull(),
});
