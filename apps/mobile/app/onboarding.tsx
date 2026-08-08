import { useMemo, useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { SafeAreaView } from "react-native-safe-area-context";
import { dailyTargets, type ActivityLevel, type Goal, type Sex } from "@plate/nutrition";
import { saveOnboarding } from "../src/db/repositories/profile";
import { Button } from "../src/ui/Button";
import { colors, radius, spacing, typography } from "../src/theme/tokens";

const TOTAL_STEPS = 4;
const GOAL_IDS: Goal[] = ["lose_fat", "maintain", "build_muscle"];
const SEX_IDS: Sex[] = ["female", "male", "other"];
const ACTIVITY_IDS: ActivityLevel[] = ["sedentary", "light", "moderate", "active"];

type Units = "metric" | "imperial";

function cmToDisplay(cm: number, units: Units): string {
  if (units === "metric") return String(Math.round(cm));
  return String(Math.round(cm / 2.54));
}

function displayToCm(value: string, units: Units): number {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return 170;
  return units === "metric" ? n : n * 2.54;
}

function kgToDisplay(kg: number, units: Units): string {
  if (units === "metric") return String(Math.round(kg * 10) / 10);
  return String(Math.round(kg * 2.20462 * 10) / 10);
}

function displayToKg(value: string, units: Units): number {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return 70;
  return units === "metric" ? n : n / 2.20462;
}

export default function OnboardingScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const [step, setStep] = useState(0);
  const [saving, setSaving] = useState(false);
  const [units, setUnits] = useState<Units>("metric");
  const [goal, setGoal] = useState<Goal>("maintain");
  const [heightCm, setHeightCm] = useState(170);
  const [weightKg, setWeightKg] = useState(70);
  const [birthYear, setBirthYear] = useState("1995");
  const [sex, setSex] = useState<Sex>("other");
  const [activity, setActivity] = useState<ActivityLevel>("moderate");
  const [heightText, setHeightText] = useState(cmToDisplay(170, "metric"));
  const [weightText, setWeightText] = useState(kgToDisplay(70, "metric"));

  const targets = useMemo(
    () =>
      dailyTargets({
        heightCm,
        weightKg,
        age: new Date().getFullYear() - (Number(birthYear) || 1995),
        sex,
        activity,
        goal,
      }),
    [heightCm, weightKg, birthYear, sex, activity, goal],
  );

  function switchUnits(next: Units) {
    if (next === units) return;
    setUnits(next);
    setHeightText(cmToDisplay(heightCm, next));
    setWeightText(kgToDisplay(weightKg, next));
  }

  function commitBodyFields() {
    setHeightCm(displayToCm(heightText, units));
    setWeightKg(displayToKg(weightText, units));
  }

  async function finish() {
    setSaving(true);
    try {
      commitBodyFields();
      const h = displayToCm(heightText, units);
      const w = displayToKg(weightText, units);
      await saveOnboarding({
        heightCm: h,
        weightKg: w,
        birthYear: Number(birthYear) || 1995,
        sex,
        activityLevel: activity,
        goal,
      });
      router.replace("/");
    } finally {
      setSaving(false);
    }
  }

  function goNext() {
    if (step === 2) commitBodyFields();
    setStep((s) => Math.min(s + 1, TOTAL_STEPS - 1));
  }

  function goBack() {
    setStep((s) => Math.max(s - 1, 0));
  }

  return (
    <View style={styles.root}>
      <View style={styles.atmosphere} />
      <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <View style={styles.topBar}>
            {step > 0 ? (
              <Pressable onPress={goBack} hitSlop={12} accessibilityRole="button">
                <Text style={styles.topAction}>{t("common.back")}</Text>
              </Pressable>
            ) : (
              <View style={styles.topSpacer} />
            )}
            <StepDots current={step} total={TOTAL_STEPS} />
            <Pressable
              onPress={() => void finish()}
              hitSlop={12}
              accessibilityRole="button"
              disabled={saving}
            >
              <Text style={styles.topAction}>{t("common.skip")}</Text>
            </Pressable>
          </View>

          <ScrollView
            style={styles.flex}
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {step === 0 && <WelcomeStep />}
            {step === 1 && <GoalStep goal={goal} onSelect={setGoal} />}
            {step === 2 && (
              <AboutStep
                units={units}
                onUnitsChange={switchUnits}
                heightText={heightText}
                weightText={weightText}
                birthYear={birthYear}
                sex={sex}
                activity={activity}
                onHeightChange={setHeightText}
                onWeightChange={setWeightText}
                onBirthYearChange={setBirthYear}
                onSexChange={setSex}
                onActivityChange={setActivity}
              />
            )}
            {step === 3 && (
              <TargetsStep
                targets={targets}
                goal={goal}
                onAdjust={() => setStep(2)}
              />
            )}
          </ScrollView>

          <View style={styles.footer}>
            {step === 0 && (
              <Button label={t("onboarding.getStarted")} onPress={goNext} />
            )}
            {step === 1 && (
              <Button label={t("common.continue")} onPress={goNext} />
            )}
            {step === 2 && (
              <Button label={t("onboarding.seeTargets")} onPress={goNext} />
            )}
            {step === 3 && (
              <Button
                label={saving ? t("common.saving") : t("onboarding.startLogging")}
                onPress={() => void finish()}
                disabled={saving}
              />
            )}
            {step === 0 ? (
              <Text style={styles.footerNote}>{t("onboarding.footerPrivacy")}</Text>
            ) : (
              <Text style={styles.footerNote}>
                {t("onboarding.stepOf", { current: step + 1, total: TOTAL_STEPS })}
              </Text>
            )}
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}

function StepDots({ current, total }: { current: number; total: number }) {
  const { t } = useTranslation();
  return (
    <View
      style={styles.dots}
      accessibilityLabel={t("onboarding.stepA11y", { current: current + 1, total })}
    >
      {Array.from({ length: total }).map((_, i) => (
        <View key={i} style={[styles.dot, i === current && styles.dotActive, i < current && styles.dotDone]} />
      ))}
    </View>
  );
}

function WelcomeStep() {
  const { t } = useTranslation();
  return (
    <View style={styles.welcome}>
      <View style={styles.brandBlock}>
        <View style={styles.brandMark} accessibilityElementsHidden>
          <View style={styles.brandMarkRing} />
          <View style={styles.brandMarkCore} />
        </View>
        <Text style={styles.brand}>{t("onboarding.brand")}</Text>
      </View>

      <View style={styles.welcomeCopy}>
        <Text style={styles.heroTitle}>{t("onboarding.welcomeTitle")}</Text>
        <Text style={styles.heroSubtitle}>{t("onboarding.welcomeSubtitle")}</Text>
      </View>

      <Text style={styles.welcomeMeta}>{t("onboarding.welcomeMeta")}</Text>
    </View>
  );
}

function StepHeader({ kicker, title, body }: { kicker: string; title: string; body: string }) {
  return (
    <View style={styles.stepHeader}>
      <Text style={styles.kicker}>{kicker}</Text>
      <Text style={styles.stepTitle}>{title}</Text>
      <Text style={styles.stepBody}>{body}</Text>
    </View>
  );
}

function GoalStep({ goal, onSelect }: { goal: Goal; onSelect: (g: Goal) => void }) {
  const { t } = useTranslation();
  return (
    <View style={styles.stepBlock}>
      <StepHeader
        kicker={t("onboarding.goalKicker")}
        title={t("onboarding.goalTitle")}
        body={t("onboarding.goalBody")}
      />
      <View style={styles.goalList}>
        {GOAL_IDS.map((id) => {
          const active = goal === id;
          return (
            <Pressable
              key={id}
              onPress={() => onSelect(id)}
              style={({ pressed }) => [
                styles.goalCard,
                active && styles.goalCardActive,
                pressed && styles.pressed,
              ]}
              accessibilityRole="radio"
              accessibilityState={{ selected: active }}
            >
              <View style={styles.goalCopy}>
                <Text style={[styles.goalLabel, active && styles.goalLabelActive]}>
                  {t(`onboarding.goals.${id}.label`)}
                </Text>
                <Text style={styles.goalDetail}>{t(`onboarding.goals.${id}.detail`)}</Text>
              </View>
              <View style={[styles.radio, active && styles.radioActive]}>
                {active ? <View style={styles.radioDot} /> : null}
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function AboutStep(props: {
  units: Units;
  onUnitsChange: (u: Units) => void;
  heightText: string;
  weightText: string;
  birthYear: string;
  sex: Sex;
  activity: ActivityLevel;
  onHeightChange: (v: string) => void;
  onWeightChange: (v: string) => void;
  onBirthYearChange: (v: string) => void;
  onSexChange: (v: Sex) => void;
  onActivityChange: (v: ActivityLevel) => void;
}) {
  const { t } = useTranslation();
  const heightUnit = props.units === "metric" ? "cm" : "in";
  const weightUnit = props.units === "metric" ? "kg" : "lb";

  return (
    <View style={styles.stepBlock}>
      <StepHeader
        kicker={t("onboarding.aboutKicker")}
        title={t("onboarding.aboutTitle")}
        body={t("onboarding.aboutBody")}
      />

      <View style={styles.unitToggle}>
        {(["metric", "imperial"] as Units[]).map((u) => (
          <Pressable
            key={u}
            onPress={() => props.onUnitsChange(u)}
            style={[styles.unitChip, props.units === u && styles.unitChipActive]}
          >
            <Text style={[styles.unitChipText, props.units === u && styles.unitChipTextActive]}>
              {u === "metric" ? t("onboarding.metric") : t("onboarding.imperial")}
            </Text>
          </Pressable>
        ))}
      </View>

      <View style={styles.fieldGrid}>
        <Field
          label={t("onboarding.height", { unit: heightUnit })}
          value={props.heightText}
          onChange={props.onHeightChange}
        />
        <Field
          label={t("onboarding.weight", { unit: weightUnit })}
          value={props.weightText}
          onChange={props.onWeightChange}
        />
      </View>
      <Field
        label={t("onboarding.birthYear")}
        value={props.birthYear}
        onChange={props.onBirthYearChange}
      />

      <Text style={styles.sectionLabel}>{t("onboarding.sex")}</Text>
      <View style={styles.chipRow}>
        {SEX_IDS.map((id) => (
          <Pressable
            key={id}
            onPress={() => props.onSexChange(id)}
            style={[styles.chip, props.sex === id && styles.chipActive]}
          >
            <Text style={[styles.chipText, props.sex === id && styles.chipTextActive]}>
              {t(`onboarding.sexes.${id}`)}
            </Text>
          </Pressable>
        ))}
      </View>

      <Text style={[styles.sectionLabel, { marginTop: spacing.xl }]}>{t("onboarding.activity")}</Text>
      <View style={styles.activityList}>
        {ACTIVITY_IDS.map((id) => {
          const active = props.activity === id;
          return (
            <Pressable
              key={id}
              onPress={() => props.onActivityChange(id)}
              style={[styles.activityRow, active && styles.activityRowActive]}
            >
              <View style={styles.flex}>
                <Text style={[styles.activityLabel, active && styles.goalLabelActive]}>
                  {t(`onboarding.activities.${id}.label`)}
                </Text>
                <Text style={styles.activityDetail}>
                  {t(`onboarding.activities.${id}.detail`)}
                </Text>
              </View>
              <View style={[styles.radio, active && styles.radioActive]}>
                {active ? <View style={styles.radioDot} /> : null}
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function TargetsStep({
  targets,
  goal,
  onAdjust,
}: {
  targets: ReturnType<typeof dailyTargets>;
  goal: Goal;
  onAdjust: () => void;
}) {
  const { t } = useTranslation();
  const goalLabel = t(`onboarding.goals.${goal}.label`);

  return (
    <View style={styles.stepBlock}>
      <StepHeader
        kicker={t("onboarding.targetsKicker")}
        title={t("onboarding.targetsTitle")}
        body={t("onboarding.targetsBody", { goal: goalLabel.toLowerCase() })}
      />

      <View style={styles.targetHero}>
        <Text style={styles.targetCalories}>{targets.calories}</Text>
        <Text style={styles.targetCaloriesUnit}>{t("onboarding.kcalDay")}</Text>
      </View>

      <View style={styles.macroGrid}>
        <MacroTile label={t("common.protein")} value={`${targets.proteinG}g`} tone={colors.protein} />
        <MacroTile label={t("common.carbs")} value={`${targets.carbsG}g`} tone={colors.carbs} />
        <MacroTile label={t("common.fat")} value={`${targets.fatG}g`} tone={colors.fat} />
      </View>

      {targets.clamped ? (
        <Text style={styles.clampNote}>{t("onboarding.clampNote")}</Text>
      ) : null}

      <Pressable onPress={onAdjust} style={styles.adjustLink} hitSlop={8}>
        <Text style={styles.adjustLinkText}>{t("onboarding.adjustDetails")}</Text>
      </Pressable>
    </View>
  );
}

function MacroTile({ label, value, tone }: { label: string; value: string; tone: string }) {
  return (
    <View style={styles.macroTile}>
      <View style={[styles.macroSwatch, { backgroundColor: tone }]} />
      <Text style={styles.macroLabel}>{label}</Text>
      <Text style={styles.macroValue}>{value}</Text>
    </View>
  );
}

function Field({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <View style={styles.field}>
      <Text style={styles.sectionLabel}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChange}
        keyboardType="decimal-pad"
        placeholderTextColor={colors.muted}
        style={styles.input}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  atmosphere: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: "42%",
    backgroundColor: colors.accentMuted,
    opacity: 0.35,
  },
  safe: { flex: 1 },
  flex: { flex: 1 },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.sm,
    minHeight: 44,
  },
  topSpacer: { width: 48 },
  topAction: {
    ...typography.body,
    color: colors.accent,
    fontWeight: "600",
    minWidth: 48,
  },
  dots: { flexDirection: "row", gap: 6, alignItems: "center" },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: colors.border,
  },
  dotActive: {
    width: 18,
    backgroundColor: colors.accent,
  },
  dotDone: {
    backgroundColor: colors.accentMuted,
  },
  scrollContent: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.xxl,
    paddingBottom: spacing.xl,
    flexGrow: 1,
  },
  footer: {
    paddingHorizontal: spacing.xl,
    paddingBottom: spacing.md,
    paddingTop: spacing.md,
    gap: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    backgroundColor: colors.bg,
  },
  footerNote: {
    ...typography.caption,
    color: colors.muted,
    textAlign: "center",
  },
  welcome: {
    flexGrow: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingBottom: spacing.xxxl,
    gap: spacing.xxxl,
  },
  brandBlock: {
    alignItems: "center",
    gap: spacing.lg,
  },
  brandMark: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: colors.accent,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: colors.accent,
    shadowOpacity: 0.25,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 4,
  },
  brandMarkRing: {
    position: "absolute",
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 3,
    borderColor: "rgba(255,255,255,0.85)",
  },
  brandMarkCore: {
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: "rgba(255,255,255,0.9)",
  },
  brand: {
    fontSize: 52,
    lineHeight: 56,
    fontWeight: "700",
    color: colors.text,
    letterSpacing: -1.5,
    textAlign: "center",
  },
  welcomeCopy: {
    alignItems: "center",
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  heroTitle: {
    ...typography.title,
    color: colors.text,
    textAlign: "center",
  },
  heroSubtitle: {
    ...typography.headline,
    color: colors.muted,
    fontWeight: "500",
    textAlign: "center",
  },
  welcomeMeta: {
    ...typography.body,
    color: colors.muted,
    textAlign: "center",
    lineHeight: 26,
    maxWidth: 280,
  },
  stepBlock: { gap: spacing.sm, paddingBottom: spacing.xl },
  stepHeader: {
    alignItems: "center",
    marginBottom: spacing.lg,
    gap: spacing.sm,
    paddingHorizontal: spacing.sm,
  },
  kicker: {
    ...typography.caption,
    color: colors.accent,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 1.2,
    textAlign: "center",
  },
  stepTitle: {
    ...typography.title,
    color: colors.text,
    textAlign: "center",
  },
  stepBody: {
    ...typography.body,
    color: colors.muted,
    textAlign: "center",
    maxWidth: 320,
  },
  goalList: { gap: spacing.md },
  goalCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: radius.lg,
    padding: spacing.lg,
    minHeight: 84,
  },
  goalCardActive: {
    borderColor: colors.accent,
    backgroundColor: colors.accentMuted,
  },
  goalCopy: { flex: 1, gap: 2 },
  goalLabel: { ...typography.headline, color: colors.text },
  goalLabelActive: { color: colors.text },
  goalDetail: { ...typography.caption, color: colors.muted },
  pressed: { opacity: 0.9 },
  radio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.surface,
  },
  radioActive: { borderColor: colors.accent },
  radioDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.accent,
  },
  unitToggle: {
    flexDirection: "row",
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 4,
    marginBottom: spacing.lg,
    alignSelf: "center",
  },
  unitChip: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: radius.sm,
  },
  unitChipActive: { backgroundColor: colors.accent },
  unitChipText: { ...typography.caption, color: colors.muted, fontWeight: "600" },
  unitChipTextActive: { color: "#fff" },
  fieldGrid: { flexDirection: "row", gap: spacing.md },
  field: { flex: 1, gap: 6, marginBottom: spacing.md },
  sectionLabel: {
    ...typography.caption,
    color: colors.muted,
    fontWeight: "600",
    marginBottom: spacing.sm,
    textAlign: "center",
  },
  input: {
    ...typography.body,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    color: colors.text,
    fontVariant: ["tabular-nums"],
    minHeight: 48,
    textAlign: "center",
  },
  chipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
    justifyContent: "center",
  },
  chip: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    backgroundColor: colors.surface,
    minHeight: 44,
    justifyContent: "center",
  },
  chipActive: {
    borderColor: colors.accent,
    backgroundColor: colors.accentMuted,
  },
  chipText: { ...typography.body, color: colors.text, fontWeight: "500" },
  chipTextActive: { fontWeight: "600" },
  activityList: { gap: spacing.sm },
  activityRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  activityRowActive: {
    borderColor: colors.accent,
    backgroundColor: colors.accentMuted,
  },
  activityLabel: { ...typography.body, fontWeight: "600", color: colors.text },
  activityDetail: { ...typography.caption, color: colors.muted },
  targetHero: {
    alignItems: "center",
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: spacing.xxxl,
    marginTop: spacing.md,
    marginBottom: spacing.lg,
  },
  targetCalories: {
    fontSize: 56,
    lineHeight: 60,
    fontWeight: "700",
    color: colors.text,
    fontVariant: ["tabular-nums"],
  },
  targetCaloriesUnit: {
    ...typography.body,
    color: colors.muted,
    marginTop: spacing.xs,
  },
  macroGrid: { flexDirection: "row", gap: spacing.md },
  macroTile: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: 4,
  },
  macroSwatch: {
    width: 16,
    height: 4,
    borderRadius: 2,
    marginBottom: 4,
  },
  macroLabel: { ...typography.caption, color: colors.muted },
  macroValue: {
    ...typography.headline,
    color: colors.text,
    fontVariant: ["tabular-nums"],
  },
  clampNote: {
    ...typography.caption,
    color: colors.muted,
    marginTop: spacing.lg,
    textAlign: "center",
  },
  adjustLink: {
    alignSelf: "center",
    marginTop: spacing.xl,
    minHeight: 44,
    justifyContent: "center",
  },
  adjustLinkText: {
    ...typography.body,
    color: colors.accent,
    fontWeight: "600",
  },
});
