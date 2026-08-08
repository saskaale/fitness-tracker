# Product Spec — AI-First Meal Tracker (working name: *Plate*)

Status: Draft v1 · Owner: TBD · Last updated: 2026-08-06

---

## 1. Summary

A mobile app where logging a meal takes one photo or one sentence. An AI model turns that
input into a structured, editable list of foods with portions and macros, which is stored in
a local database on the device. A motivational coach then uses that history to keep the user
engaged.

The bet: **calorie tracking apps fail because logging is tedious, not because people don't
care.** MyFitnessPal makes you search a database, pick the right entry out of forty
near-identical results, and guess a serving size — roughly 60–90 seconds per meal. If we get
that to under 10 seconds with a photo, retention follows.

## 2. Goals and non-goals

**Goals**

- Log a meal in under 10 seconds from opening the app.
- Work fully offline for viewing and manual editing; AI features degrade gracefully.
- All user data lives on-device by default. Cloud sync is opt-in and comes later.
- Be accurate enough to be useful (±20% on calories for common meals), and honest about
  uncertainty when it isn't.

**Non-goals for v1**

- Workout / exercise tracking.
- Social features, feeds, friends.
- Recipe management and meal planning.
- Medical or clinical advice, or anything that positions the app as a treatment.
- Multi-platform web app.

## 3. Target user

Primary: someone who has tried MyFitnessPal or Lose It, logged for two weeks, and quit. They
know roughly what they want (lose fat, gain muscle, eat more protein) and don't want to
become a nutrition database expert to get there.

Secondary: someone tracking protein for strength training, who mostly eats the same 15 meals
and wants repeat-logging to be instant.

## 4. Core user flows

### 4.1 Log by photo (the primary flow)

1. User taps the camera button on the Today screen. Camera opens immediately — no menu.
2. User snaps a photo of the plate.
3. The meal is saved **immediately** in a `pending` state with the photo attached. The user
   is returned to Today and can close the app.
4. Analysis runs in the background. The multimodal model returns identified food items,
   estimated portions, and macros, each with a confidence score.
5. The meal card updates in place. Low-confidence items are visually flagged.
6. User taps the card to review: adjust portions with a slider, remove an item, add a
   forgotten one, or accept as-is.

The key principle: **the AI proposes, the user confirms, and nothing ever blocks on the
network.** A failed analysis leaves a photo-only meal the user can fill in manually.

### 4.2 Log by text

Free-text input: "two eggs, sourdough toast with butter, and a flat white". Same structured
output and same review step. This is the fallback when photographing is awkward (restaurant,
meeting) and is cheaper and faster than vision.

Voice is the same path with on-device speech-to-text feeding the text field. Ship it in v1 if
cheap, otherwise Phase 2.

### 4.3 Repeat a meal

Long-press any past meal → "Log again". No AI call, no cost, instant. For habitual eaters this
will likely become the most-used path, so it needs to be one gesture, not buried in a menu.

### 4.4 Review and correct

The review sheet is where trust is won or lost. Requirements:

- Every number is editable. Nothing is presented as authoritative when it's an estimate.
- Portion adjustment is a slider with visual reference ("1 cup ≈ a fist"), not a number pad.
- Confidence is shown as plain language ("I'm not sure about the sauce"), not a percentage.
- Every correction is recorded in a `corrections` table. This is our evaluation data set and
  the input to per-user personalization later.

### 4.5 Coach chat (Phase 2)

A chat thread with a coach persona that has read-only context: today's log, the last 7 days
summarized, and the user's goals. It can answer "did I hit my protein today?", suggest what
to eat for dinner to close a gap, and send a small number of proactive nudges.

See §8 for the persona and safety rules, which matter more than the feature itself.

## 5. Screens

| Screen | Purpose |
| --- | --- |
| Onboarding | Goal, body stats, activity level → computed daily targets. 4 screens max. |
| Today | Progress rings, timeline of today's meals, prominent capture button. |
| Capture | Camera-first, with a text-input toggle. |
| Review sheet | Edit AI output before or after saving. |
| Meal detail | Photo, items, macros, notes, re-analyze, delete. |
| History | Calendar / list of past days with daily totals. |
| Trends | Weekly averages, macro split, streaks. |
| Coach | Chat thread (Phase 2). |
| Settings | Targets, units, AI provider, privacy. |

## 6. Technical architecture

### 6.1 Stack

- **Expo (React Native) + TypeScript.** Expo's managed workflow with dev builds — we need
  native camera and SQLite modules, but not a bare workflow.
- **expo-router** for file-based navigation.
- **expo-sqlite + Drizzle ORM** for the local database, with drizzle-kit migrations checked
  into the repo. Typed queries matter here because the schema has a lot of nullable numeric
  columns.
- **TanStack Query** for async state, including the background analysis jobs.
- **Zustand** for the small amount of global UI state.
- **NativeWind** for styling.
- **expo-camera**, **expo-image-manipulator** (downscale to ~1024px before upload — this is
  the single biggest lever on both cost and latency).
- **expo-notifications** for coach nudges and reminders.

### 6.2 The AI layer

**Model access never ships in the app.** All model calls go through a thin serverless backend
on AWS (API Gateway + Lambda) that holds the OpenAI API key, enforces per-device rate limits,
and logs cost per request. This is non-negotiable: a key in a React Native bundle is a key
that's public. Full design in [technical-spec.md](./technical-spec.md).

The proxy exposes two endpoints:

```
POST /analyze/photo   { imageBase64, hints?, userContext? } -> MealAnalysis
POST /analyze/text    { text, hints?, userContext? }        -> MealAnalysis
POST /coach/chat      { messages, contextSummary }          -> streamed text
```

Behind a `MealAnalyzer` interface so the provider is swappable — vision model pricing and
quality are moving fast enough that we should assume we'll switch at least once. The prompt
is versioned (`prompt_version` stored on every analysis) so we can compare accuracy across
versions against the corrections data set.

**Structured output.** The model is constrained to this schema:

```ts
type MealAnalysis = {
  mealName: string;              // "Grilled chicken salad"
  mealType: "breakfast" | "lunch" | "dinner" | "snack";
  items: Array<{
    name: string;
    quantity: number;
    unit: "g" | "ml" | "piece" | "cup" | "tbsp" | "serving";
    grams: number | null;        // normalized estimate
    calories: number;
    proteinG: number;
    carbsG: number;
    fatG: number;
    fiberG: number | null;
    confidence: number;          // 0-1, per item
  }>;
  overallConfidence: number;
  assumptions: string[];         // "Assumed olive oil dressing, ~1 tbsp"
  clarifyingQuestion: string | null;
};
```

`assumptions` and `clarifyingQuestion` are what make the estimate trustworthy rather than a
black box. Surfacing "I assumed the chicken was grilled, not fried" lets the user correct the
one thing that's wrong instead of distrusting the whole number.

**Grounding.** Pure LLM macro estimation drifts. For packaged foods, resolve against Open
Food Facts (free, barcode-indexed) and for whole foods against USDA FoodData Central. The
flow is: LLM identifies and portions the food, then we look up canonical macros per 100g and
recompute. The LLM is good at *what and how much*; a database is better at *macros per gram*.
This hybrid is a Phase 1.5 improvement — v1 can ship on LLM estimates alone.

### 6.3 Data model

```sql
meals (
  id TEXT PRIMARY KEY,
  logged_at INTEGER NOT NULL,
  name TEXT,
  meal_type TEXT,
  source TEXT NOT NULL,          -- photo | text | voice | barcode | repeat | manual
  image_uri TEXT,                -- local file path
  raw_input TEXT,                -- original text, if any
  notes TEXT,
  status TEXT NOT NULL,          -- pending | analyzed | failed | confirmed
  created_at INTEGER, updated_at INTEGER, deleted_at INTEGER
);

meal_items (
  id TEXT PRIMARY KEY,
  meal_id TEXT NOT NULL REFERENCES meals(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  quantity REAL, unit TEXT, grams REAL,
  calories REAL, protein_g REAL, carbs_g REAL, fat_g REAL,
  fiber_g REAL, sugar_g REAL, sodium_mg REAL,
  confidence REAL,
  source_db TEXT, source_ref TEXT,   -- e.g. 'usda', '171077'
  was_edited INTEGER DEFAULT 0
);

analysis_runs (                  -- observability + eval data
  id TEXT PRIMARY KEY,
  meal_id TEXT REFERENCES meals(id),
  provider TEXT, model TEXT, prompt_version TEXT,
  latency_ms INTEGER, cost_usd REAL,
  raw_response TEXT, error TEXT,
  created_at INTEGER
);

corrections (                    -- every user edit to AI output
  id TEXT PRIMARY KEY,
  meal_item_id TEXT, field TEXT,
  ai_value TEXT, user_value TEXT,
  created_at INTEGER
);

user_profile (id, height_cm, weight_kg, birth_year, sex, activity_level,
              goal, target_calories, target_protein_g, target_carbs_g,
              target_fat_g, units, dietary_prefs);

chat_threads (id, created_at);
chat_messages (id, thread_id, role, content, created_at);
```

Every table carries `created_at` / `updated_at` and rows are soft-deleted, so that adding
cloud sync in Phase 3 doesn't require a migration of user history.

### 6.4 Offline behavior

The local SQLite database is the source of truth. Analysis requests are queued in a durable
job table and retried with backoff when connectivity returns. A meal logged on a plane shows
its photo and a "will analyze when online" state, and resolves itself later without the user
doing anything.

## 7. Privacy

Food photos are personal. The rules:

- Photos are stored on-device only. They are transmitted to the model provider for analysis
  and are never persisted in our systems.
- **Provider-side retention is an open item.** The OpenAI API does not train on API data, but
  it retains inputs for up to 30 days for abuse monitoring unless the account is approved for
  Zero Data Retention. Either secure ZDR or state the 30-day window plainly in onboarding —
  see §7.8 of the technical spec. Do not claim zero retention without having obtained it.
- No account required for v1. No email, no signup wall.
- "Export all data" (JSON + photos) and "Delete everything" are one tap in Settings.
- No third-party analytics SDK that receives meal content. Aggregate, non-identifying metrics
  only.

## 8. The coach: persona and safety

This is the part most likely to cause real harm if we get it wrong, so it gets explicit rules
rather than a vibes-based prompt.

**Persona.** Warm, specific, and brief. Behaves like a good training partner: notices effort,
gives one concrete suggestion, doesn't lecture. Never more than three sentences unless asked.

**Hard rules, enforced in the system prompt and by an output filter:**

- Never shame, guilt, or moralize about food. No "good" and "bad" foods.
- Never recommend a daily intake below 1200 kcal (women) / 1500 kcal (men), and refuse to
  set goals implying more than ~1% body weight loss per week.
- Never give medical advice, diagnose, or comment on eating-disorder symptoms beyond
  surfacing a support resource and suggesting a professional.
- If the conversation suggests disordered eating (extreme restriction, purging, obsessive
  language), drop the coaching persona entirely and show a static, pre-written support
  message with helpline resources.
- Never comment on body appearance.

**Context given to the coach:** today's totals versus targets, a 7-day summary, the user's
stated goal, and the current thread. Not raw photos, not the full history.

**Proactive nudges:** capped at one per day, opt-in, and silenced after three consecutive
ignores. Nudges that annoy get the app deleted.

## 9. Phasing

**Phase 0 — Foundation (1 week).** Expo project, navigation, SQLite + Drizzle with
migrations, design system, manual meal entry end-to-end. No AI. This proves the data layer
before any model is involved.

**Phase 1 — MVP (3–4 weeks).** Photo capture and text logging through the AI proxy, review
and correction sheet, Today screen with progress rings, history, repeat-a-meal, onboarding
with target calculation. **This is the shippable product** — a tracker where
logging is effortless is already worth using without a coach.

**Phase 1.5 — Accuracy (1–2 weeks).** Open Food Facts / USDA grounding, barcode scanning,
build an eval set of ~100 photographed meals with known ground truth and measure error.

**Phase 2 — Coach (2–3 weeks).** Chat, safety filter, streaks, weekly insight summary,
proactive nudges.

**Phase 3 — Beyond.** Optional accounts and sync, Apple Health / Health Connect integration,
home screen widget, Apple Watch quick-log.

## 10. Success metrics

| Metric | Target |
| --- | --- |
| p50 time from app open to meal saved | < 10s |
| p90 photo analysis latency | < 6s |
| Meals logged per active user per day | > 2.5 |
| Share of meals logged via photo or text (vs manual) | > 70% |
| Correction rate (items edited / items proposed) | < 25% |
| Calorie error vs. eval set ground truth | within ±20% for 80% of meals |
| D7 retention | > 40% |
| D30 retention | > 20% |

The correction rate is the one to watch closely. If users edit most items, the AI is theater
and we're slower than a search box.

## 11. Cost model

Cheap enough to change the strategy. On the current small multimodal tier a photo analysis
costs roughly **$0.001** — about a tenth of a cent — so a user logging three meals a day costs
around **$0.08 per month** in inference. Full working in §16 of the technical spec.

That means **the free tier should not gate logging.** Unlimited AI meal logging costs under a
dollar per user per year, and rationing the one thing that makes the product better than
MyFitnessPal in order to save eight cents would be a bad trade. Keep a generous daily cap purely
as an abuse control, not as a business lever, and put the paywall on the coach, insights, trends
history, and eventually sync — around $5–8 per month.

Text-only analysis is several times cheaper again, since image tokens dominate. That's another
reason to make the text path fast and pleasant rather than treating it as a fallback.

Two caveats: this rests on list prices for a model lineup that changed price within a month of
launch, and on sending images at high detail — if evaluation shows low detail is sufficient, it
drops further. Track cost per analysis as a live metric rather than trusting the estimate.

## 12. Key risks

**Portion estimation is the hard part.** Identifying "rice" from a photo is nearly solved;
knowing whether it's 150g or 300g is not, and it's the difference between a 200 and 400 kcal
entry. Mitigations: ask for a reference object or a second angle when confidence is low, learn
per-user portion priors from corrections, and always show the assumption so the user can fix
it in one tap.

**Trust collapse.** One obviously wrong number (a salad at 1,400 kcal) makes a user distrust
every number afterwards. Sanity-check outputs against plausible ranges per food category
before displaying them, and prefer showing a range or a question over a confidently wrong
figure.

**App Store review.** Health and fitness apps get extra scrutiny, and AI-generated nutrition
advice more so. Keep disclaimers visible, avoid any medical framing, and make the coach's
limits explicit in-app.

**Novelty churn.** Photo logging is a great demo and might not be a great habit. Phase 1
should instrument how the photo path holds up against repeat-logging after week two, and we
should be willing to reorient the product around whichever one wins.

## 13. Open decisions

1. **Model choice.** Resolved to the OpenAI API called directly from our backend, defaulting to
   the cheap multimodal tier. The specific model and image detail level still need a bake-off
   on a real eval set, scored on portion accuracy, latency, and cost — decided with data during
   Phase 1. See §7.1 and §14.1 of the technical spec.
2. ~~**Backend host.**~~ Resolved: AWS. Serverless — API Gateway, Lambda, DynamoDB, deployed
   with CDK, with inference calls out to OpenAI. See [technical-spec.md](./technical-spec.md).
3. **Voice input in v1** or defer to Phase 2.
4. **Accounts.** Staying account-free for v1 is a real differentiator, but it means a lost
   phone is lost data. Consider an encrypted iCloud/Drive backup as a middle ground.
5. **Nutrition database licensing.** Open Food Facts is ODbL, which has share-alike
   implications worth a legal read before shipping commercially.
