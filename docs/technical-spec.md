# Technical Spec — Plate

Status: Draft v2 · Companion to [product-spec.md](./product-spec.md) and [design-spec.md](./design-spec.md)
Last updated: 2026-08-06

Stack decisions: **Expo / React Native (TypeScript)** on the client, **AWS** for the backend,
**the OpenAI API directly** for inference.

> Changed in v2: the AI layer moved from Amazon Bedrock to direct OpenAI API calls. Everything
> else — API Gateway, Lambda, DynamoDB, CloudFront, CDK — is unchanged. See §7 for the new
> inference layer and §7.8 for the one privacy consequence that needs a decision.

---

## 1. Architecture principles

**1. The device is the source of truth.** SQLite on the phone holds all user data. The backend
is a stateless inference proxy in v1 — it stores no meal content. Sync (Phase 3) is additive,
not a rewrite, which is why every table already carries timestamps and tombstones.

**2. TypeScript end to end.** The client, the Lambda handlers, the infrastructure (CDK), and
the shared data contracts are one language and one monorepo. The `MealAnalysis` schema is
defined once and imported by both the app and the Lambda that produces it.

**3. Nothing blocks on the network.** All AI calls are queued client-side in a durable job
table and retried with backoff. The backend never needs to know a request is in flight.

**4. No AWS credentials, model keys, or model access in the app bundle.** See §8 for why the
tempting shortcut here is a serious mistake.

## 2. Why this stack

**Expo over bare React Native** — we need camera and SQLite native modules, which dev builds
handle fine, and EAS Build plus over-the-air updates via EAS Update are worth a lot for a
product that will iterate on prompts and copy weekly.

**React Native over Flutter** — not because it's a better framework, but because it makes the
client, the Lambdas, and the CDK stack the same language with shared types. For a small team
shipping an app whose core contract is a JSON schema crossing the client/server boundary, that
sharing is the deciding factor.

**AWS for the backend** — team familiarity, and a serverless request/response API with a
key-value store is squarely in the boring, well-trodden middle of what AWS does well.

**OpenAI directly rather than through Bedrock** — day-one access to new model versions with no
per-region availability matrix to navigate, first-class Structured Outputs (§7.2) which is a
better fit for our extraction contract than tool-call coercion, and a free moderation endpoint
that covers most of what we needed Bedrock Guardrails for. The costs of going direct are real
and named where they bite: an API key to manage (§7.7), a 30-day provider-side retention window
to disclose or exempt (§7.8), and a second vendor's rate limits and availability to plan around
(§7.6).

The `MealAnalyzer` interface still abstracts the provider, so a bake-off against Anthropic,
Gemini, or Bedrock-hosted models is a config change rather than a refactor. Given that vision
accuracy on portion estimation *is* the product, expect to run that bake-off (§14.1).

## 3. Repository structure

pnpm workspaces monorepo.

```
plate/
├── apps/
│   └── mobile/                 # Expo app
│       ├── app/                # expo-router routes
│       ├── src/
│       │   ├── db/             # Drizzle schema, migrations, repositories
│       │   ├── features/       # capture, today, history, coach
│       │   ├── jobs/           # analysis job queue + runner
│       │   ├── api/            # typed backend client
│       │   └── ui/             # design system components
│       └── app.config.ts
├── packages/
│   ├── contracts/              # zod schemas shared client <-> server
│   └── nutrition/              # macro math, TDEE, unit conversion (pure, tested)
├── services/
│   └── api/
│       ├── src/handlers/       # Lambda entry points
│       ├── src/providers/      # MealAnalyzer implementations (openai, ...)
│       ├── src/prompts/        # versioned prompt templates
│       └── infra/              # CDK app
├── tools/
│   └── evals/                  # accuracy harness (§14)
└── package.json
```

`packages/nutrition` being pure and dependency-free matters — TDEE formulas, unit conversion,
and macro-to-calorie arithmetic are exactly the code that should be unit-tested to death and
shared identically between the app's local recomputation and the server's grounding step.

## 4. Shared contracts

One zod schema, imported by both sides. The server validates its model output against it
before responding; the client validates the response before writing to SQLite.

There are two variants of the schema, and the split is forced by OpenAI's Structured Outputs
strict mode (see §7.2 — it rejects range constraints):

```ts
// packages/contracts/src/meal.ts
import { z } from "zod";

// WIRE schema — structure only. This is what becomes the JSON Schema sent to the model.
// Strict mode requires every property present and no min/max keywords, so there are none here.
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

// VALIDATION schema — the wire schema plus the constraints we actually require.
// Applied to the parsed model output, and again on the client before the SQLite write.
export const MealAnalysisSchema = MealAnalysisWireSchema.extend({
  items: z.array(MealItemWireSchema.extend({
    name: z.string().min(1),
    quantity: z.number().positive(),
    calories: z.number().nonnegative(),
    proteinG: z.number().nonnegative(),
    carbsG: z.number().nonnegative(),
    fatG: z.number().nonnegative(),
    confidence: z.number().min(0).max(1),
  })).max(20),
  overallConfidence: z.number().min(0).max(1),
  assumptions: z.array(z.string()).max(5),
});

export type MealAnalysis = z.infer<typeof MealAnalysisSchema>;
```

Deriving the validation schema *from* the wire schema rather than writing two independent
schemas is the point — add a field to the wire schema and it appears on both sides
automatically, so the model's contract and our validation cannot silently drift apart.

## 5. Mobile architecture

### 5.1 Layers

```
UI (expo-router screens, design system)
        ↓
Hooks / TanStack Query
        ↓
Repositories  ──────────┐
        ↓               ↓
Drizzle + SQLite    Job queue
                        ↓
                  API client (fetch)
```

Screens never touch Drizzle directly. Repositories expose intent-shaped methods
(`logMealFromPhoto`, `confirmMeal`, `getDayTotals`) so the Phase 3 sync layer can be inserted
underneath without changing a single screen.

### 5.2 Key libraries

| Concern | Choice |
| --- | --- |
| Navigation | expo-router |
| Database | expo-sqlite + Drizzle ORM + drizzle-kit migrations |
| Async state | TanStack Query (with a SQLite-backed persister) |
| UI state | Zustand |
| Styling | NativeWind |
| Camera | expo-camera, expo-image-manipulator |
| Secure storage | expo-secure-store (device token only) |
| Notifications | expo-notifications |
| Crash reporting | Sentry, with meal content and photos scrubbed |

### 5.3 The capture → analysis flow

```
shutter tap
   → expo-image-manipulator: resize longest edge to 1024px, JPEG q0.7
   → write file to app documents dir
   → INSERT meal (status='pending', image_uri=...)   [transaction]
   → INSERT job (type='analyze_photo', meal_id, attempts=0)
   → navigate back to Today          ← user is done here, ~400ms
   → JobRunner picks up the job
   → POST /analyze/photo
   → validate response against MealAnalysisSchema
   → INSERT meal_items, UPDATE meal SET status='analyzed'
   → INSERT analysis_run (latency, model, prompt_version, cost)
```

Downscaling before upload is the highest-leverage line of code in the app. A raw 12MP photo is
~4MB and hundreds of extra image tokens; 1024px at q0.7 is ~180KB and loses nothing a model
needs to identify food.

### 5.4 Job queue

A `jobs` table in the same SQLite database, so enqueueing a job and creating the meal happen in
one transaction — there is no window where a meal exists with no job or vice versa.

```ts
type Job = {
  id: string;
  type: "analyze_photo" | "analyze_text" | "ground_items";
  payload: string;              // JSON
  mealId: string;
  attempts: number;
  nextAttemptAt: number;
  status: "queued" | "running" | "failed";
  lastError: string | null;
};
```

The runner starts on app foreground and on connectivity regain (`expo-network`), processes one
job at a time, and backs off exponentially (2s, 8s, 30s, 2m, 10m) for up to 5 attempts before
marking the meal `failed`. The `mealId` doubles as the idempotency key sent to the backend, so
a retry after a response that never arrived can't produce a duplicate charge.

Deliberately **not** using background fetch for v1. iOS background execution is unreliable
enough that designing around it costs more than it returns; analysis resuming the instant the
app is foregrounded is good enough, and the pending card makes the state honest.

### 5.5 Database and migrations

Drizzle schema in `src/db/schema.ts`, migrations generated by drizzle-kit and **committed to
the repo**, applied on app start before the first render. Schema per §6.3 of the product spec.

Indexes that matter: `meals(logged_at)` for the Today and History queries,
`meal_items(meal_id)`, and `jobs(status, next_attempt_at)` for the runner poll.

Daily totals are computed with a SQL aggregate, not in JS. At a few thousand rows either works,
but the query is simpler to read and stays fast when a user has three years of history.

## 6. Backend on AWS

### 6.1 Topology

```
        ┌─────────────┐
        │  Mobile app │
        └──────┬──────┘
               │ HTTPS + device JWT
        ┌──────▼──────────────────────────┐
        │ CloudFront (+ AWS WAF)          │
        │  rate-based rules, geo, TLS     │
        └──────┬───────────────┬──────────┘
               │               │
   ┌───────────▼─────┐   ┌─────▼──────────────────┐
   │ API Gateway     │   │ Lambda Function URL    │
   │  (HTTP API)     │   │  RESPONSE_STREAM       │
   └───────────┬─────┘   └─────┬──────────────────┘
               │               │
      ┌────────▼───────┐  ┌────▼──────────┐
      │ Lambda         │  │ Lambda        │
      │  analyzePhoto  │  │  coachChat    │
      │  analyzeText   │  │  (streaming)  │
      │  groundItems   │  └────┬──────────┘
      └──┬────┬────────┘       │
         │    │                │
  ┌──────▼─┐ ┌▼────────────┐  │
  │DynamoDB│ │Secrets Mgr  │  │
  │ devices│ │ OpenAI key  │  │
  │ usage  │ └─────────────┘  │
  │ foods  │                  │
  └────────┘        ┌─────────▼──────────────┐
                    │  api.openai.com        │
                    │  (public internet)     │
                    └────────────────────────┘
```

**API Gateway HTTP API** (not REST API) for the request/response endpoints — cheaper, lower
latency, and we need none of the REST API features.

**Lambda Function URL with `RESPONSE_STREAM`** for coach chat, because API Gateway cannot
stream responses. It's fronted by CloudFront with Origin Access Control so the Function URL is
not publicly reachable and WAF applies uniformly. The handler is wrapped in
`awslambda.streamifyResponse` and pipes OpenAI's SSE stream events straight through.

**No VPC — and this is now load-bearing.** The Lambdas need outbound internet access to reach
`api.openai.com`. A Lambda outside a VPC has that by default. The moment you put one inside a
VPC, it loses internet egress and needs a NAT Gateway (a fixed ~$32/month plus per-GB data
processing) to get it back. With Bedrock this was a mild preference; with a third-party API it's
a constraint worth writing down, because "let's put the Lambdas in a VPC for security" is a
plausible-sounding future suggestion that would cost money and buy nothing here.

**Node.js 22 on ARM64** (Graviton) for all functions — cheaper per GB-second, and the workload
is I/O-bound on the OpenAI call so architecture is irrelevant to latency. Bundled with esbuild
via `NodejsFunction`, so cold starts stay in the low hundreds of milliseconds.

**Memory sizing:** 1024MB. These functions are almost entirely waiting on OpenAI, but Lambda
scales CPU with memory and the base64/JSON handling at the edges benefits. Tune against real
p99s after Phase 1.

**Lambda timeout: 30s**, with the OpenAI client timeout set to 20s (§7.6) so we return a clean
error rather than being killed mid-flight.

### 6.2 Endpoints

| Route | Function | Notes |
| --- | --- | --- |
| `POST /v1/analyze/photo` | analyzePhoto | Body: `{ mealId, imageBase64, hints?, profile? }` |
| `POST /v1/analyze/text` | analyzeText | Body: `{ mealId, text, hints?, profile? }` |
| `POST /v1/ground` | groundItems | Resolve items against food databases |
| `POST /v1/coach/chat` | coachChat | Function URL, streamed |
| `POST /v1/token` | token | Attestation → short-lived JWT (§8) |
| `GET  /v1/config` | config | Prompt version, feature flags, kill switch |

`profile` carries only what improves the estimate — goal, rough activity level, dietary
preferences — never identity. `mealId` is the client-generated UUID used for idempotency.

Request payloads are capped at 1MB at the WAF, well above a downscaled photo and well below
the Lambda limit.

`GET /v1/config` exists so we can disable AI features or roll back a prompt version without an
app release. Cheap to build now, invaluable the first time OpenAI has an outage.

### 6.3 DynamoDB tables

| Table | Key | Purpose |
| --- | --- | --- |
| `devices` | PK `deviceId` | Attestation state, tier, first seen |
| `usage` | PK `deviceId`, SK `yyyy-mm-dd` | Daily counters, TTL 35 days |
| `idempotency` | PK `mealId` | Recent responses, TTL 24h |
| `foods` | PK `sourceRef` | Cached nutrition lookups, TTL 90 days |

All on-demand billing. None of them hold meal content or anything identifying — `deviceId` is
a random UUID generated on first launch, not a hardware identifier.

## 7. AI layer

All inference goes through the official `openai` Node SDK, called from Lambda. Nothing about
the model provider is visible to the client beyond the model name echoed back for telemetry.

### 7.1 Model selection

Current OpenAI lineup and list prices (verified 6 Aug 2026 — **re-check against the live
pricing page before relying on these**, the GPT-5.6 family had a price change three weeks after
GA and priority-tier rates differ from standard):

| Role | Model | Input $/1M | Cached input $/1M | Output $/1M |
| --- | --- | --- | --- | --- |
| Vision extraction | `gpt-5.6-luna` | $0.20 | $0.02 | $1.20 |
| Coach chat | `gpt-5.6-terra` | $2.00 | $0.20 | $12.00 |
| Eval ceiling | `gpt-5.6-sol` | $5.00 | $0.50 | $30.00 |

**Luna for extraction.** Photo analysis is a bounded, well-specified extraction task with a
rigid output schema, which is exactly where the cheap tier closes the gap with the flagship. At
$0.20/1M input it makes the unit economics in §16 almost free.

**Sol as the eval ceiling, not a production model.** Run the eval set against Sol to establish
the accuracy you *could* buy, then measure how much Luna gives up. If the gap on calorie MAPE
is small, Luna ships and you have evidence rather than a hunch. If it's large, that's a real
signal that portion estimation needs a better model and the pricing in the product spec needs
revisiting.

**Terra for coach chat.** Conversation quality is far more visible to the user here than in
extraction, and the volume is perhaps 1% of analysis volume, so the higher rate is irrelevant
to total spend.

Model IDs live in SSM Parameter Store, not in code, so switching is a parameter update and a
Lambda cold start rather than a deploy.

### 7.2 Structured outputs

Use the **Responses API with Structured Outputs** in strict mode. This is a genuine advantage
over tool-call coercion: the model is constrained by the decoder to emit schema-conformant
JSON, so malformed-JSON failure modes essentially disappear.

```ts
import OpenAI from "openai";
import { zodTextFormat } from "openai/helpers/zod";

const res = await openai.responses.parse({
  model: modelId,
  input: [
    { role: "system", content: systemPrompt },
    { role: "user", content: [
      { type: "input_text", text: userPrompt },
      { type: "input_image",
        image_url: `data:image/jpeg;base64,${imageBase64}`,
        detail: "high" },
    ]},
  ],
  text: { format: zodTextFormat(MealAnalysisWireSchema, "meal_analysis") },
  temperature: 0.2,
  max_output_tokens: 1500,
});

if (res.output_parsed == null) throw new AnalysisRefusedError(res);
const analysis = MealAnalysisSchema.parse(res.output_parsed);   // range constraints here
```

**The strict-mode gotcha that drives the §4 schema split.** Structured Outputs supports only a
subset of JSON Schema. Range and length keywords — `minimum`, `maximum`, `minLength`,
`minItems`, `maxItems`, `pattern`, `default` — are not supported, every property must appear in
`required`, and every object must set `additionalProperties: false`. A zod schema using
`.min()`, `.max()`, `.positive()`, or `.optional()` will be rejected outright when converted.
Hence the wire/validation split: the wire schema is structure-only and satisfies strict mode,
and the constraints are enforced by zod on the parsed result. Use `.nullable()`, never
`.optional()`.

Low temperature — this is extraction, not writing. Validate with the constrained schema anyway;
a decoder-constrained model still happily produces semantically absurd values, which is what
§7.3 is for.

**Handle refusals.** Structured Outputs can return a refusal instead of parsed content. Treat
it as a failed analysis and surface the design spec's "I couldn't read this one" state rather
than letting it throw as an unexpected error.

**`detail: "low"` vs `"high"` is a large cost and accuracy lever.** Low detail bills a small
fixed token count per image; high detail tiles the image and costs several times more. Food
identification may well survive low detail while portion estimation may not. Test both in the
eval harness before defaulting — this single parameter could move the per-analysis cost by 3–5x
in either direction.

### 7.3 Sanity checks

Before returning, the handler runs deterministic plausibility checks that catch the
trust-destroying failures described in §12 of the product spec:

- Calories must equal `4·protein + 4·carbs + 9·fat` within 15%; otherwise recompute from
  macros, which are more reliably estimated than a total.
- Calorie density per item must fall in 0–9 kcal/g. Anything outside is clamped and the item's
  confidence is dropped.
- Total meal calories over 2,500 or any single item over 1,500 gets flagged low-confidence
  rather than displayed as fact.

These run in `packages/nutrition` so the client applies identical rules after user edits.

### 7.4 Prompting

Prompts are versioned files in `services/api/src/prompts/` (`photo.v3.ts`), and the version
string is returned in every response and stored client-side in `analysis_runs`. That's what
makes "did v4 actually improve accuracy?" an answerable question against the corrections data.

The system prompt encodes the domain knowledge that most improves portion estimation: use
visible reference objects (cutlery, plate diameter, hands) for scale, state assumptions
explicitly, prefer a clarifying question over a confident guess when a cooking method
materially changes calories (fried vs grilled), and never invent items that aren't visible.

**Structure prompts for cache hits.** OpenAI's automatic input caching bills the cached prefix
at 10% of the standard rate, and our system prompt is byte-identical on every call. Caching
only kicks in above a minimum prefix length, so keep all static content — system prompt, schema
description, few-shot examples — at the very front of the input, and put the per-request image
and user text strictly after it. If the static prefix sits just under the caching threshold,
lengthening it with useful few-shot examples is close to free and may pay for itself.

### 7.5 Coach safety

Bedrock Guardrails is gone, so the managed layer is replaced by OpenAI's **moderation
endpoint**, which is free and covers the self-harm categories that matter most here.

Three layers, because a system prompt alone is not a control:

1. **Input moderation.** Every user message is sent to the moderation endpoint before the chat
   call. A `self-harm` category hit skips the model entirely and returns the static support
   response. This costs ~100–200ms on every coach turn, which is acceptable for a chat feature
   and is not on the meal-logging path.
2. **A hardened system prompt** carrying the §8 product-spec rules verbatim.
3. **A deterministic post-filter** in the Lambda for the numeric rules no classifier can
   reason about: any recommended intake below the product spec's floors, or any rate-of-loss
   suggestion above ~1% body weight per week, replaces the response with the static support
   message.

Layer 3 matters more with streaming, since tokens reach the client before the full response
exists. Either buffer the stream until a numeric claim can be checked, or stream optimistically
and send a replace-message event if the post-filter trips. Buffering is simpler and the coach's
responses are short by design (§8 of the product spec caps them at three sentences), so **buffer
for v1.**

When any layer trips, the response carries `safetyIntervention: true`, which the client renders
as the distinct static card specified in §11 of the design spec — never as a chat bubble.

### 7.6 Reliability and rate limits

Going direct means OpenAI's availability and quotas are now ours to plan around.

- **Timeouts.** SDK configured with `timeout: 20_000` and `maxRetries: 1`, inside a 30s Lambda
  timeout. The client-side job queue owns the real retry policy (§5.4); the server retries once
  only to absorb a transient 429 or 5xx without burning a client backoff cycle.
- **429 handling.** Respect `retry-after`. Distinguish rate-limit 429s from quota-exhausted
  ones in metrics — they need completely different responses from us.
- **Rate limit tier.** OpenAI's RPM and TPM limits scale with account spend history, and new
  accounts start low enough to be a genuine launch risk. Check the project's current tier
  against projected peak load and request an increase **before** launch, not during it.
- **Circuit breaker.** Consecutive failures above a threshold flip the kill switch in
  `/v1/config`, so clients stop queueing analyses that can't succeed and the app shows the
  manual-entry path instead of a growing pile of pending meals.
- **Fallback provider.** The `MealAnalyzer` interface means a second implementation (Bedrock,
  Anthropic, or Gemini) can be dropped behind a config flag. Not needed for v1, but the reason
  the interface exists is precisely this — and the day OpenAI has a multi-hour outage, a config
  flip beats an emergency deploy.

### 7.7 Credential management

- A **project-scoped** OpenAI API key, stored in **Secrets Manager**, with separate projects and
  keys for dev and prod so usage dashboards and blast radius are separated.
- **Set a monthly budget limit on the OpenAI project.** This is the direct replacement for the
  IAM-scoped Bedrock model ARN, and it's arguably better: a hard provider-side spend ceiling
  that no bug of ours can exceed.
- Fetch the secret **once per cold start** and cache it in module scope, refetching only on a
  401. Fetching per invocation adds a round trip and real Secrets Manager cost at volume.
- Rotate on a schedule, and on any suspected exposure. Rotation is a Secrets Manager update
  plus a Lambda cold start, since nothing pins the key at deploy time.

### 7.8 Data handling — needs a decision

**This is the one place where the switch away from Bedrock changes a user-facing promise.**

Bedrock processes requests inside our AWS account boundary with no provider-side retention. The
OpenAI API does not train on API data by default, but it **retains API inputs and outputs for up
to 30 days for abuse monitoring** unless the account is approved for Zero Data Retention. In
practical terms, food photos would sit with a third party for up to 30 days.

The privacy section of the product spec currently promises photos are "not retained". That is
still true of *our* systems and false of the end-to-end path. Three options:

1. **Apply for Zero Data Retention** with OpenAI. Eligibility depends on the use case and it
   takes time, so start early if this matters. Restores the original promise exactly.
2. **Disclose it honestly** — "photos are sent to our AI provider and deleted within 30 days" —
   and keep the rest of the promise intact. Defensible, and most users won't blink.
3. **Reconsider the provider** for the vision path specifically if a stronger retention posture
   turns out to be a real differentiator in this category.

Do not ship option 2's behaviour with option 1's copy. Pick one and make the onboarding text
match, because getting caught overstating a privacy claim in a health app is the kind of
mistake that doesn't wash out.

Separately: photos are never written to S3, CloudWatch, or any database in our account. They
exist in Lambda memory for the duration of one request and nowhere else on our side.

## 8. Device identity and abuse prevention

The app has no accounts, and it exposes an endpoint that costs us real money per call. That
combination needs deliberate defense.

**Rejected: putting the OpenAI key in the app** and calling the API directly from the client.
It is the single most common way small AI apps get a surprise bill — a key in a React Native
bundle can be extracted from the IPA or APK in minutes, and it grants unlimited spend against
our project until we notice. Every strings-scraping bot on GitHub looks for exactly this. All
model access stays server-side. (The Bedrock-flavoured version of this mistake — Cognito
unauthenticated identities holding `bedrock:InvokeModel` credentials — is rejected for the same
reason and no longer applicable.)

**The scheme:**

1. On first launch the app generates a random `deviceId` (UUID v4) and stores it in
   expo-secure-store.
2. It obtains a platform attestation — **App Attest** on iOS, **Play Integrity** on Android —
   proving the request comes from a genuine, unmodified build of our app on a real device.
3. `POST /v1/token` verifies the attestation server-side and returns a short-lived JWT
   (24h) bound to the `deviceId`.
4. A Lambda authorizer (with result caching) validates the JWT on every request.

This raises the cost of farming free inference from "run a script" to "maintain a fleet of real
devices", which is the right bar for a consumer app.

**Layered on top:**

- Per-device daily quota in the `usage` table, checked and incremented atomically **before** the
  OpenAI call, enforcing the free-tier limit from §11 of the product spec.
- WAF rate-based rules per IP at CloudFront.
- A CloudWatch alarm on computed inference spend that can flip the kill switch in `/v1/config`.
- A global daily spend ceiling checked in the authorizer, plus the OpenAI project budget limit
  from §7.7 as the hard backstop underneath it.

Attestation is genuinely fiddly to implement and needs a bypass path for the iOS simulator and
Android emulator in dev builds. Budget real time for it; skipping it and shipping is how
account-free AI apps get expensive.

## 9. Nutrition grounding (Phase 1.5)

`POST /v1/ground` takes identified items and returns canonical macros:

1. Barcode present → Open Food Facts by GTIN.
2. Otherwise → USDA FoodData Central search, taking the best match above a similarity
   threshold, preferring `foundation` and `sr_legacy` data types over `branded`.
3. No confident match → keep the model's estimate and mark the item ungrounded.

Results cache in the `foods` DynamoDB table keyed by a normalized query hash. Hit rates should
be high — people eat the same few hundred foods — which keeps this nearly free after warm-up.

The division of labor is the point: the model is good at *what is on the plate and roughly how
much*; a database is authoritative on *macros per 100g*. Grounding only recomputes the second
part.

Note the Open Food Facts ODbL share-alike obligation flagged in the product spec's open
decisions — worth resolving before this ships commercially.

## 10. Sync (Phase 3)

Not built in v1, but the design constrains v1 choices, so it's specified now.

**Accounts** via Cognito User Pools, offered as an optional upgrade from anonymous. The
existing `deviceId` data is claimed by the new account on first sign-in; nothing is lost.

**Transport:** a delta-sync endpoint pair rather than AppSync. `GET /v1/sync?since=<cursor>`
returns changed rows; `POST /v1/sync` accepts a batch of local changes. Simpler to reason about
than GraphQL subscriptions for a single-user, few-hundred-rows-per-month data set.

**Conflict resolution:** last-write-wins on `updated_at` per row, with tombstones via
`deleted_at`. Genuine concurrent edits are vanishingly rare for single-user data, and LWW's
failure mode (losing one edit made on two devices simultaneously) is acceptable where a CRDT's
complexity is not.

**Storage:** DynamoDB single-table, PK `userId`, SK `entityType#entityId`.

**Photos** sync only on explicit opt-in, to a per-user S3 prefix with SSE-KMS, uploaded via
presigned URLs and served through CloudFront with signed URLs. The default remains
device-only, per the privacy commitment.

## 11. Observability and cost control

Every analysis emits a **CloudWatch EMF** metric record with dimensions for model, prompt
version, image detail level, and outcome, and values for latency, input tokens, cached input
tokens, output tokens, and computed cost in USD. Cost per request is a first-class metric, not
something reconstructed from a vendor dashboard a month later.

Token counts come from the `usage` object on every OpenAI response, so cost is computed exactly
rather than estimated — multiply by the rate table in SSM. Keeping the rates in SSM alongside
the model IDs means a provider price change is a parameter update, not a code change producing
silently wrong cost metrics.

**Reconcile against OpenAI's own usage dashboard weekly.** Our computed figure and their billed
figure should agree; if they diverge, something is being called that we aren't measuring, and
finding that out from the invoice is the expensive way.

Dashboards: p50/p95/p99 analysis latency, error rate by type (timeout, 429, refusal, validation
failure), cache hit rate, cost per analysis, daily spend vs. budget, quota-rejection rate.

Alarms: p95 latency over 8s, error rate over 5%, daily spend over budget, any sustained 429
rate, and any spike in authorizer rejections (which usually means either an attestation
regression or an attack).

Structured JSON logging with Powertools for AWS Lambda. **Prompts and model outputs are logged;
user photos are never logged.** Log retention 30 days.

X-Ray tracing on, with the OpenAI call as an explicit subsegment — it will be >90% of every
trace, and confirming that is how you avoid optimizing the wrong thing.

## 12. Infrastructure as code and environments

**AWS CDK in TypeScript**, in `services/api/infra`. Same language as everything else, and it
lets the WAF rules and alarm thresholds live in reviewable code.

Two environments, separate AWS accounts: `dev` and `prod`, each paired with its own OpenAI
project and key. Separate accounts rather than separate stacks in one account — it makes the
blast radius of a mistake and the cost attribution unambiguous, and AWS Organizations makes it
cheap to set up.

Stacks split by lifecycle: `CoreStack` (DynamoDB, SSM, Secrets, KMS), `ApiStack` (Lambda, API
Gateway, CloudFront, WAF), `ObservabilityStack` (dashboards, alarms). The data stack has
`RemovalPolicy.RETAIN` and deploys rarely; the API stack deploys many times a day.

## 13. CI/CD

GitHub Actions, authenticating to AWS via **OIDC role assumption** — no long-lived access keys
in repository secrets.

- **On PR:** typecheck, lint, unit tests, `cdk diff` posted as a comment.
- **On merge to main:** deploy to dev, run smoke tests against dev, then deploy to prod behind a
  manual approval gate.
- **Mobile:** EAS Build on tagged releases; EAS Update for JS-only changes, which covers most
  copy, prompt-adjacent, and UI iteration without an app store round trip.
- **On any change under `src/prompts/`:** the eval harness runs and blocks the merge if
  accuracy regresses beyond a threshold. This is the guardrail that makes prompt iteration
  safe rather than superstitious.

## 14. Testing

| Layer | Approach |
| --- | --- |
| `packages/nutrition` | Vitest, exhaustive — pure functions, high value, trivial to test |
| Repositories | Vitest against an in-memory SQLite instance, migrations applied |
| Job queue | Simulated failures, offline transitions, retry exhaustion |
| Lambda handlers | Vitest with a mocked OpenAI client; sanity-check rules tested directly |
| Contracts | Wire schema converts to valid strict-mode JSON Schema; round-trip parse tests |
| E2E | Maestro flows on a real device: capture → pending → analyzed → correct |
| Accuracy | The eval harness below |

Worth calling out the contracts test specifically: a CI assertion that
`zodTextFormat(MealAnalysisWireSchema, ...)` produces a schema OpenAI's strict mode accepts.
Without it, someone adds a `.min(1)` in a hurry and every analysis starts failing in prod with
an error message that doesn't obviously point at the cause.

### 14.1 Eval harness

`tools/evals` holds a set of ~100 photographed meals with known ground-truth macros (weighed
on a kitchen scale — there is no shortcut here, and building this set is a real week of work
that pays for itself immediately). Photos live in a private S3 bucket, not the repo.

The harness runs a prompt version across the whole set and reports mean absolute percentage
error on calories and on each macro, the share of meals within ±20%, per-item identification
recall, p95 latency, and mean cost. Results are committed as JSON so version-over-version
comparison is a diff.

It runs across a **matrix**, not a single configuration: model (Luna / Terra / Sol) × image
detail (low / high) × prompt version. That grid is what turns the §7.1 and §7.2 hand-waving
into decisions backed by numbers.

**Use the Batch API for eval runs.** It's 50% cheaper and latency is irrelevant offline, which
makes running the full matrix on every prompt change affordable rather than something you
avoid doing.

Without this, every prompt change is a vibe, and §10 of the product spec's accuracy target is
unmeasurable.

## 15. Security checklist

- No secrets, API keys, or AWS credentials in the app bundle. Specifically: the OpenAI key
  never leaves the backend.
- All model access server-side behind attestation-backed tokens.
- OpenAI key is project-scoped, stored in Secrets Manager, rotated on a schedule, and capped by
  a provider-side monthly budget limit.
- Lambda execution roles scoped to specific DynamoDB tables and specific secret ARNs — no
  wildcards.
- DynamoDB encrypted with a customer-managed KMS key.
- TLS 1.2+ enforced at CloudFront; certificate pinning is deliberately skipped — it breaks more
  legitimate users than attackers.
- WAF: rate-based rules, request size cap, common rule set.
- Photos transit to OpenAI and are never persisted in our account. Provider-side retention is
  covered in §7.8 and needs a decision.
- Prompt-injection surface is small but non-zero — a user's free-text meal description reaches
  the model. Because output is schema-constrained and the model has no tools and no data
  access, the worst case is a garbage meal entry rather than anything dangerous. Worth
  re-examining if the coach ever gains tool access.
- Dependency scanning via Dependabot; `pnpm audit` in CI.

## 16. Cost model

Fixed AWS costs at v1 scale round to nothing: Lambda, API Gateway, DynamoDB on-demand,
CloudFront, and Secrets Manager together stay in the low tens of dollars per month for
thousands of users. **OpenAI inference is essentially the entire variable cost.**

Per photo analysis on `gpt-5.6-luna`, with a 1024px image at high detail:

```
image                ~1,300 tokens
system + user prompt   ~800 tokens
─────────────────────────────────
input                ~2,100 tokens × $0.20/1M  = $0.00042
output                 ~400 tokens × $1.20/1M  = $0.00048
                                        total ≈ $0.0009
```

**Roughly a tenth of a cent per meal.** A user logging three meals a day costs about **$0.08 per
month** in inference — and less once prompt caching lands the static prefix at $0.02/1M. Text
analysis is ~5x cheaper again, since the image tokens dominate.

This is around an order of magnitude cheaper than the estimate in §11 of the product spec, and
it changes the strategy rather than just the spreadsheet: **the free tier can be far more
generous than originally planned.** Unlimited AI logging on the free tier costs under a dollar
per user per year, so the paywall should move to the coach, insights, and sync rather than
gating the core logging loop. Gating the thing that makes the product good, to save eight
cents, would be a bad trade. The product spec's pricing section should be revisited on this
basis.

Two caveats. First, `detail: "high"` is assumed above; if evals show low detail is sufficient,
this drops several-fold again. Second, these are standard-tier list prices on a lineup that
changed price within a month of GA — track cost per analysis as a live metric (§11) rather than
trusting this table.

## 17. Open technical decisions

1. **Zero Data Retention (§7.8).** The highest-priority item here, because it determines what
   the onboarding privacy copy can honestly say. Apply early if the answer is "we want it".
2. **Image detail level.** `low` vs `high` is potentially a 3–5x cost swing and an unknown
   accuracy swing. Answerable by the eval matrix in Phase 1.
3. **AWS region.** No longer constrained by model availability, so choose purely on user
   proximity; every request adds a fixed internet hop to OpenAI regardless.
4. **OpenAI rate-limit tier** versus projected launch load. Check and request an increase
   before launch.
5. **Attestation in the free tier.** App Attest and Play Integrity both have quota and rollout
   considerations, and Play Integrity's standard tier has request limits worth checking
   against projected volume.
6. **On-device speech-to-text** (`expo-speech-recognition`) versus a hosted transcription API
   for voice input. On-device is free, private, and offline; accuracy on food nouns is the open
   question.
7. **Whether `/v1/ground` should be a separate round trip** or folded into the analysis
   response. Separate keeps the first response fast and lets grounding fail independently;
   folded halves the request count. Leaning separate.
8. **TanStack Query's role** given SQLite is already the cache. It may be redundant for local
   reads and only worth keeping for the network layer.
