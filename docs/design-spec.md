# Design Spec — Plate

Status: Draft v1 · Companion to [product-spec.md](./product-spec.md) · Last updated: 2026-08-06

Screen-by-screen UI/UX specification. Wireframes are structural, not visual comps — they
define hierarchy, placement, and state, not pixel values.

---

## 1. Design principles

**1. The shutter is the app.** Capture is reachable in one thumb tap from every primary
screen. Never put logging behind a menu, a tab, or a "+" that opens a chooser.

**2. Estimates should look like estimates.** A number the AI guessed must not be rendered
identically to a number the user confirmed. Uncertainty gets a visual treatment, and the
assumption behind it is always one tap away.

**3. Numbers you can touch.** Every value on screen is editable in place. If a user spots a
wrong number and can't fix it immediately, they stop trusting the app.

**4. Calm, not clinical.** No red warnings for exceeding a target. No progress bar turning
angry. Food tracking apps that use alarm colors teach guilt, and guilt makes people delete
the app. Over-target reads as neutral information.

**5. One-handed, bottom-weighted.** Every primary action sits in the bottom third of the
screen. People log meals while holding a fork.

## 2. Visual language

**Color.** A warm neutral base (off-white `#FAF9F7` light / near-black `#121110` dark) with a
single accent — a deep sage green `#4A7C59` — used for progress and primary actions. Macros
each get a muted hue: protein terracotta, carbs amber, fat slate. Crucially, **there is no
red/green success/failure pair.** Exceeding a target renders in the same neutral tone as
meeting it, with a subtle overflow arc on the ring rather than a color change.

**Typography.** System fonts (SF Pro on iOS, Roboto on Android). All numerals use tabular
figures so values don't jitter when they update. Scale: Display 44/48, Title 28/34,
Headline 20/26, Body 16/24, Caption 13/18.

**Spacing.** 4pt base grid. Screen gutters 20pt. Card padding 16pt. Card radius 16pt, sheet
radius 24pt, button radius 12pt.

**Elevation.** One level only — cards sit on the background with a soft, low-opacity shadow.
No stacked layers, no glassmorphism.

**Dark mode is first-class**, not an afterthought. People log dinner in dim restaurants, and
a full-brightness white screen at a table is genuinely antisocial.

**Photography.** User photos are shown at 4:3, rounded 12pt, never cropped to a circle — the
food needs to be recognizable at thumbnail size.

## 3. Navigation

Three tabs plus a floating capture button. The capture button is not a tab — it's a circular
FAB centered above the tab bar, 64pt, accent-filled.

```
┌────────────────────────────────────┐
│                                    │
│           (screen content)         │
│                                    │
│               ╭─────╮              │
│               │  ◉  │   ← capture  │
│               ╰─────╯              │
├────────────────────────────────────┤
│   Today      History      Coach    │
└────────────────────────────────────┘
```

Coach is hidden until Phase 2; until then the tab bar holds Today and History with the FAB
centered between them.

## 4. Onboarding

Four screens, skippable at any point with sensible defaults. No account, no email, no
paywall. The goal is to reach the Today screen in under 60 seconds.

**4.1 Welcome.** One sentence on what the app does — "Take a photo of your meal. That's the
whole thing." — and a single Get Started button. Below it, in caption text: "No account. Your
data stays on your phone."

**4.2 Goal.** Three large tap targets: Lose fat · Maintain · Build muscle. No body-shaming
imagery, no before/after framing.

**4.3 About you.** Height, weight, birth year, sex, activity level. Each field prefilled with
a population median so the user can tap through. Units toggle (metric/imperial) at the top.

**4.4 Your targets.** Show the computed daily calorie and macro targets with a one-line
explanation of the calculation, and an Adjust link. Targets are a suggestion the user owns,
not a verdict the app hands down.

If the computed target would fall below the safety floors in §8 of the product spec, clamp it
and show a plain note explaining why.

**Permissions are not requested here.** Camera permission is primed on first capture attempt,
notifications when the user first enables a reminder. Asking for permissions before the user
understands the value is how you get denied.

## 5. Today

The home screen. Answers one question at a glance: *how am I doing today?*

```
┌────────────────────────────────────┐
│  Thursday, 6 August            ⚙︎  │
│                                    │
│           ╭─────────────╮          │
│          ╱     1,240     ╲         │
│         │    of 2,100     │        │
│          ╲     kcal      ╱         │
│           ╰─────────────╯          │
│                                    │
│    Protein    Carbs      Fat       │
│    82/150 g   110/210 g  45/70 g   │
│    ▓▓▓▓▓░░░   ▓▓▓▓▓▓░░   ▓▓▓▓▓▓░   │
│                                    │
│  ── Today ──────────────────────   │
│                                    │
│  ┌──────────────────────────────┐  │
│  │ ▢  Greek yogurt & berries    │  │
│  │    08:12 · 320 kcal · 24g P  │  │
│  └──────────────────────────────┘  │
│  ┌──────────────────────────────┐  │
│  │ ▢  Chicken salad             │  │
│  │    13:40 · 520 kcal · 41g P  │  │
│  └──────────────────────────────┘  │
│  ┌──────────────────────────────┐  │
│  │ ░░  Analyzing…               │  │
│  │ ░░  just now                 │  │
│  └──────────────────────────────┘  │
│                                    │
│               ╭─────╮              │
│               │  ◉  │              │
│               ╰─────╯              │
├────────────────────────────────────┤
│   Today      History      Coach    │
└────────────────────────────────────┘
```

**The ring.** A single calorie ring, 180pt. Filling animates from the previous value when a
meal lands. Past 100%, a second thinner arc overlays the first in a muted tone — informative,
not alarming. Center shows consumed / target.

**Macro bars** sit below as three compact horizontal bars rather than competing rings. Three
rings is a smartwatch pattern and it's illegible at phone scale with labels.

**Meal cards** are 72pt tall: photo thumbnail (or a generated food glyph for text logs), name,
then time · calories · protein. Protein earns its place in the summary line because it's the
number most users are actively chasing.

**Swipe actions** on each card: swipe left to delete (with undo toast), swipe right to
duplicate into now. Long-press opens a context menu with Log again, Edit, Share, Delete.

**Pending state.** A card in analysis shows the photo thumbnail at 40% opacity with a shimmer
over the text lines. It must never be a full-card spinner — the photo is the user's proof the
log was captured.

**Empty state.** Ring at zero, and beneath it: "Nothing logged yet. Tap the camera to start."
No illustration, no mascot. A gentle arrow pointing at the FAB.

**Pull to refresh** retries any failed analyses.

## 6. Capture

Camera opens directly. No intermediate chooser.

```
┌────────────────────────────────────┐
│  ✕                            ⚡︎   │
│                                    │
│                                    │
│         (live camera feed)         │
│                                    │
│                                    │
│                                    │
│                                    │
│   ┌────────────────────────────┐   │
│   │  Aa  Describe instead…     │   │
│   └────────────────────────────┘   │
│                                    │
│    ▢          ╭─────╮         ⌗    │
│  library      │  ◉  │      barcode │
│               ╰─────╯              │
└────────────────────────────────────┘
```

**Shutter behavior.** Tap → haptic → the frame freezes for ~150ms with a subtle scale-down,
then the sheet dismisses back to Today where the pending card is already present. The user is
out of this screen in under half a second. No confirmation step, no "use this photo?" — a bad
photo is fixable from the meal card, and a confirmation step doubles the perceived cost of
logging.

**Describe instead** expands the text field over the camera with the keyboard, keeping the
blurred feed behind it. Placeholder rotates through real examples: "two eggs and sourdough
toast", "large flat white", "chicken burrito bowl". Submit on keyboard return.

**Multi-shot.** Holding the shutter captures up to three angles for one meal, which measurably
helps portion estimation. Captured frames stack as small thumbnails above the shutter.

**Permission priming.** If camera access hasn't been granted, this screen shows a
non-modal explanation with a single Enable Camera button, and the Describe instead field
remains fully usable. A denied camera permission must never be a dead end.

## 7. Review sheet

The trust-building screen. Opens automatically when analysis completes *if the app is
foregrounded on Today*; otherwise it's reachable by tapping the card.

```
┌────────────────────────────────────┐
│              ═════                 │
│  ▢▢▢   Chicken salad          ✎    │
│  ▢▢▢   Lunch · 13:40               │
│                                    │
│  520 kcal · 41g P · 18g C · 29g F  │
│                                    │
│  ── Items ───────────────────────  │
│                                    │
│  Grilled chicken breast            │
│  150 g            ·  248 kcal   ›  │
│                                    │
│  Mixed greens                      │
│  80 g             ·   18 kcal   ›  │
│                                    │
│  Olive oil dressing                │
│  1 tbsp ⌄         ·  119 kcal   ›  │
│  ╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌ │
│                                    │
│  + Add an item                     │
│                                    │
│  ℹ︎ I assumed the dressing was     │
│    olive-oil based, about a        │
│    tablespoon. Tap to change.      │
│                                    │
│  ┌──────────────────────────────┐  │
│  │        Looks right           │  │
│  └──────────────────────────────┘  │
└────────────────────────────────────┘
```

**Uncertainty treatment.** Items with confidence below ~0.6 get a dashed underline beneath the
row and appear in the `assumptions` note at the bottom. No percentages, no warning icons — a
percentage invites the user to reason about a number they can't calibrate, whereas "I assumed
olive oil dressing" tells them exactly what to check.

**Editing a portion.** Tapping a row expands it inline into a portion editor:

```
│  Grilled chicken breast            │
│                                    │
│      ◀      150 g      ▶           │
│   ├────────●─────────────────┤     │
│   50g                      400g    │
│                                    │
│   ≈ a deck of cards                │
│                                    │
│   [ 100g ] [ 150g ] [ 200g ]       │
│                                    │
│   248 kcal · 46g P · 0g C · 5g F   │
└────────────────────────────────────┘
```

The slider is primary; a physical-object comparison updates live beneath it ("a deck of
cards", "a fist", "a golf ball"). Quick-tap chips cover common portions. Macros recompute in
real time as the slider moves, which teaches portion intuition as a side effect. A number pad
is available by tapping the value itself, but it is never the default input.

**Unit switching** is a small chevron next to the unit (g ⌄ → oz, cup, piece, serving).

**Every edit writes a `corrections` row.** Silent to the user, essential to us.

**Primary action** is "Looks right", not "Save". The meal is already saved; this button
confirms the AI's estimate and dismisses. Wording matters — "Save" implies the log is at risk
if you swipe away, which reintroduces the anxiety we removed.

**Failed analysis state.** Replaces the item list with: "I couldn't read this one." plus two
buttons — Try again and Describe it instead — and the photo stays attached to the meal.

## 8. Meal detail

Reached from History or by tapping a confirmed meal. Same layout as the review sheet as a full
screen, plus:

- Full-width photo at the top, tappable to view fullscreen and pinch-zoom.
- Notes field.
- Re-analyze action (for when the user has corrected the description).
- Log again — writes a copy at the current time.
- Delete, with undo.

## 9. History

```
┌────────────────────────────────────┐
│  History                           │
│                                    │
│  ‹  August 2026  ›                 │
│  M  T  W  T  F  S  S               │
│           ·  ·  ○  ●               │
│  ●  ●  ●  ◐  ●  ●  ●               │
│  ●  ◐  ●                           │
│                                    │
│  ── Wednesday 5 Aug ─────────────  │
│  1,980 kcal · 142g P      ○ 94%    │
│  ┌──────────────────────────────┐  │
│  │ ▢ Oats & banana   ·  410 kcal│  │
│  │ ▢ Turkey wrap     ·  620 kcal│  │
│  │ ▢ Salmon & rice   ·  950 kcal│  │
│  └──────────────────────────────┘  │
│                                    │
│  ── Tuesday 4 Aug ───────────────  │
│  2,240 kcal · 118g P      ○ 107%   │
│  ...                               │
└────────────────────────────────────┘
```

A month strip of filled/partial/empty dots for at-a-glance consistency, above an infinite
scrolling list grouped by day. Tapping a dot scrolls to that day. Each day header carries
totals and a small completion ring.

Deliberately **not** a heatmap grid — the streak-pressure aesthetic drives the guilt cycle
we're trying to avoid. Dots convey the same information more softly, and a missed day looks
like a missed day rather than a hole in a wall.

## 10. Trends

Weekly and monthly view with:

- **Calories bar chart**, 7 or 30 bars with a dashed target line across. Bars over target are
  drawn in a lighter fill of the same hue, not a different color.
- **Macro split** as a stacked horizontal bar showing average distribution vs. target.
- **Protein consistency** — the single most actionable metric for the secondary persona, as a
  hit-rate ("You hit your protein target 5 of 7 days").
- **One plain-language insight** generated locally, no model call: "Your protein is highest on
  days you log breakfast."

No weight chart in v1. Adding weigh-ins pulls the app toward the scale-obsession loop, and it
deserves its own design pass rather than being bolted on.

## 11. Coach (Phase 2)

Standard chat thread, with three affordances that matter:

**Suggested prompts** as chips above the input on an empty thread: "What should I eat for
dinner?", "How was this week?", "I'm short on protein". Blank-page chat gets abandoned.

**Inline data cards.** When the coach references today's totals, it renders a compact ring or
macro row inline rather than reciting numbers in prose.

**Streaming responses** with a typing indicator, cancellable mid-stream.

The safety behaviors in §8 of the product spec are UI requirements too: when the support-
resource path triggers, the message renders as a distinct static card — different background,
no coach avatar, not styled as a chat bubble — so it's unmistakably not generated advice.

## 12. Settings

Grouped list: **Targets** (calories, macros, recalculate) · **Preferences** (units, meal
reminder times, appearance) · **AI** (analysis quality/cost toggle, re-analyze all) ·
**Privacy & data** (what we send to the model) ·
**About**.

"Delete everything" requires a typed confirmation and is styled as a destructive action —
the one place a warning color is appropriate.

## 13. Component inventory

| Component | Notes |
| --- | --- |
| `CalorieRing` | Animated arc, overflow sub-arc, tabular center label |
| `MacroBar` | Label, value/target, thin progress track |
| `MealCard` | Thumbnail, title, meta line; pending/failed/confirmed variants |
| `PortionSlider` | Slider, unit chevron, quick chips, live physical comparison |
| `ItemRow` | Editable name/quantity/calories; expands to portion editor |
| `AssumptionNote` | Info-styled block, tappable to the relevant item |
| `CaptureButton` | 64pt FAB, haptic on press |
| `DayHeader` | Date, totals, completion ring |
| `EmptyState` | Title, one line of copy, optional pointer |
| `UndoToast` | 5s auto-dismiss, single Undo action |

## 14. Motion

Fast and physical. Nothing over 300ms.

| Interaction | Spec |
| --- | --- |
| Ring fill on new meal | 600ms spring, damping 18 — the one deliberately slow moment |
| Sheet present/dismiss | 280ms spring from bottom |
| Card insert | 200ms fade + 8pt slide up |
| Shutter | 150ms freeze-frame scale to 0.96, haptic `impactMedium` |
| Pending → analyzed | 180ms crossfade, no layout jump |
| Tab change | Instant, no transition |

Every one of these respects `prefers-reduced-motion` by falling back to a crossfade.

## 15. Accessibility

- **Dynamic Type** supported to XXL. Meal cards reflow to two lines; the ring's center label
  shrinks before it truncates. This must be tested at maximum size before ship, not after.
- **VoiceOver.** The ring is one element reading "1,240 of 2,100 calories, 59 percent". Meal
  cards read "Chicken salad, 13:40, 520 calories, tap to review". Swipe actions are exposed as
  custom accessibility actions.
- **Contrast** meets WCAG AA (4.5:1) in both themes. Since we don't encode meaning in
  red/green, the color scheme is already colorblind-safe — verify no chart relies on hue alone.
- **Hit targets** minimum 44×44pt, including slider thumbs and the unit chevron.
- The portion slider has an accessible increment/decrement adjustable trait.

## 16. Voice and copy

Plain, short, second person. The coach is warm; the interface is quiet.

| Don't | Do |
| --- | --- |
| "You've exceeded your daily limit!" | "2,340 of 2,100 kcal" |
| "Cheat meal logged" | "Logged" |
| "Analyzing your food with AI…" | "Analyzing…" |
| "Are you sure you want to discard?" | "Delete this meal?" · Delete / Cancel |
| "Great job staying under budget!" | "You hit your protein target 5 of 7 days" |

Never use "cheat", "guilty", "bad", "clean", "earned", or "burn off" anywhere in the product.
Never editorialize on what was eaten. State what happened and let the user draw conclusions.

## 17. Open design questions

1. **Does the review sheet auto-open on analysis completion?** It maximizes correction quality
   and therefore our eval data, but it interrupts. Worth an A/B test in Phase 1.
2. **Meal type inference.** The model guesses breakfast/lunch/dinner from time and content.
   Show it as an editable chip, or hide it entirely and group purely by clock time?
3. **Is the calorie ring the right hero?** For the protein-focused persona it's the wrong
   number. Consider letting the user choose which metric the ring tracks.
4. **Multi-shot discoverability.** Press-and-hold is invisible. Needs either a first-run coach
   mark or a visible mode toggle.
