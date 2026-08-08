import { useCallback, useEffect, useState } from "react";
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
import { useTranslation } from "react-i18next";
import { getProfile, updateTargets, type Profile } from "../src/db/repositories/profile";
import {
  getLanguagePreference,
  setAppLanguage,
} from "../src/i18n";
import { SUPPORTED_LANGUAGES, type AppLanguage } from "../src/i18n/languages";
import { scaleMacrosToCalories, withMacroChange } from "../src/lib/targets";
import { Button } from "../src/ui/Button";
import { colors, radius, spacing, typography } from "../src/theme/tokens";

type Draft = {
  calories: string;
  proteinG: string;
  carbsG: string;
  fatG: string;
};

function profileToDraft(profile: Profile): Draft {
  return {
    calories: String(profile.targetCalories ?? 2200),
    proteinG: String(profile.targetProteinG ?? 140),
    carbsG: String(profile.targetCarbsG ?? 220),
    fatG: String(profile.targetFatG ?? 70),
  };
}

function parsePositive(value: string, fallback: number): number {
  const n = Number(value.replace(",", "."));
  if (!Number.isFinite(n) || n < 0) return fallback;
  return n;
}

export default function SettingsScreen() {
  const { t, i18n } = useTranslation();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [preference, setPreference] = useState<AppLanguage | "system">("system");
  const [showPolicy, setShowPolicy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedFlash, setSavedFlash] = useState(false);
  const [lastEdited, setLastEdited] = useState<"calories" | "macro">("macro");

  const load = useCallback(() => {
    void getProfile().then((p) => {
      setProfile(p);
      setDraft(profileToDraft(p));
    });
    void getLanguagePreference().then(setPreference);
  }, []);

  useEffect(() => {
    load();
  }, [load, i18n.language]);

  async function selectLanguage(code: AppLanguage | "system") {
    setPreference(code);
    await setAppLanguage(code);
  }

  function onCaloriesChange(text: string) {
    setLastEdited("calories");
    setDraft((prev) => (prev ? { ...prev, calories: text } : prev));
  }

  /** Apply calorie → macro ratio only when the field is finished (blur), not per keystroke. */
  function onCaloriesBlur() {
    setDraft((prev) => {
      if (!prev) return prev;
      const current = {
        calories: parsePositive(prev.calories, profile?.targetCalories ?? 0),
        proteinG: parsePositive(prev.proteinG, 0),
        carbsG: parsePositive(prev.carbsG, 0),
        fatG: parsePositive(prev.fatG, 0),
      };
      const scaled = scaleMacrosToCalories(current, current.calories);
      return {
        calories: String(scaled.calories),
        proteinG: String(scaled.proteinG),
        carbsG: String(scaled.carbsG),
        fatG: String(scaled.fatG),
      };
    });
  }

  function onMacroChange(field: "proteinG" | "carbsG" | "fatG", text: string) {
    setLastEdited("macro");
    setDraft((prev) => {
      if (!prev) return prev;
      if (text === "" || text.endsWith(".") || text.endsWith(",")) {
        return { ...prev, [field]: text };
      }
      const current = {
        calories: parsePositive(prev.calories, 0),
        proteinG: parsePositive(prev.proteinG, 0),
        carbsG: parsePositive(prev.carbsG, 0),
        fatG: parsePositive(prev.fatG, 0),
      };
      const next = withMacroChange(current, field, parsePositive(text, current[field]));
      return {
        calories: String(next.calories),
        proteinG: field === "proteinG" ? text : String(next.proteinG),
        carbsG: field === "carbsG" ? text : String(next.carbsG),
        fatG: field === "fatG" ? text : String(next.fatG),
      };
    });
  }

  function onMacroBlur(field: "proteinG" | "carbsG" | "fatG") {
    setDraft((prev) => {
      if (!prev) return prev;
      const current = {
        calories: parsePositive(prev.calories, 0),
        proteinG: parsePositive(prev.proteinG, 0),
        carbsG: parsePositive(prev.carbsG, 0),
        fatG: parsePositive(prev.fatG, 0),
      };
      const next = withMacroChange(current, field, current[field]);
      return {
        calories: String(next.calories),
        proteinG: String(next.proteinG),
        carbsG: String(next.carbsG),
        fatG: String(next.fatG),
      };
    });
  }

  async function save() {
    if (!draft) return;
    const current = {
      calories: parsePositive(draft.calories, profile?.targetCalories ?? 2200),
      proteinG: parsePositive(draft.proteinG, profile?.targetProteinG ?? 140),
      carbsG: parsePositive(draft.carbsG, profile?.targetCarbsG ?? 220),
      fatG: parsePositive(draft.fatG, profile?.targetFatG ?? 70),
    };
    const finalized =
      lastEdited === "calories"
        ? scaleMacrosToCalories(current, current.calories)
        : withMacroChange(current, "proteinG", current.proteinG);

    setSaving(true);
    try {
      const updated = await updateTargets({
        targetCalories: finalized.calories,
        targetProteinG: finalized.proteinG,
        targetCarbsG: finalized.carbsG,
        targetFatG: finalized.fatG,
      });
      setProfile(updated);
      setDraft(profileToDraft(updated));
      setSavedFlash(true);
      setTimeout(() => setSavedFlash(false), 1600);
    } finally {
      setSaving(false);
    }
  }

  const dirty =
    !!profile &&
    !!draft &&
    (Math.round(parsePositive(draft.calories, -1)) !== (profile.targetCalories ?? 0) ||
      Math.round(parsePositive(draft.proteinG, -1)) !== (profile.targetProteinG ?? 0) ||
      Math.round(parsePositive(draft.carbsG, -1)) !== (profile.targetCarbsG ?? 0) ||
      Math.round(parsePositive(draft.fatG, -1)) !== (profile.targetFatG ?? 0));

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView
        style={styles.screen}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.section}>{t("settings.targets")}</Text>
        <Text style={styles.hint}>{t("settings.targetsHint")}</Text>

        {draft ? (
          <View style={styles.targetCard}>
            <TargetField
              label={t("settings.calories")}
              unit={t("common.kcal")}
              value={draft.calories}
              onChange={onCaloriesChange}
              onBlur={onCaloriesBlur}
              accent
            />
            <TargetField
              label={t("common.protein")}
              unit="g"
              value={draft.proteinG}
              onChange={(v) => onMacroChange("proteinG", v)}
              onBlur={() => onMacroBlur("proteinG")}
              tone={colors.protein}
            />
            <TargetField
              label={t("common.carbs")}
              unit="g"
              value={draft.carbsG}
              onChange={(v) => onMacroChange("carbsG", v)}
              onBlur={() => onMacroBlur("carbsG")}
              tone={colors.carbs}
            />
            <TargetField
              label={t("common.fat")}
              unit="g"
              value={draft.fatG}
              onChange={(v) => onMacroChange("fatG", v)}
              onBlur={() => onMacroBlur("fatG")}
              tone={colors.fat}
              last
            />
          </View>
        ) : null}

        <Button
          label={
            saving
              ? t("common.saving")
              : savedFlash
                ? t("settings.targetsSaved")
                : t("settings.saveTargets")
          }
          onPress={() => void save()}
          disabled={saving || !dirty}
          style={{ marginTop: spacing.md, marginBottom: spacing.sm }}
        />

        <Text style={[styles.section, { marginTop: spacing.xxxl }]}>{t("common.language")}</Text>
        <Text style={styles.hint}>{t("settings.languageHint")}</Text>

        <Pressable
          onPress={() => void selectLanguage("system")}
          style={[styles.langRow, preference === "system" && styles.langRowActive]}
        >
          <Text style={styles.langLabel}>{t("settings.systemDefault")}</Text>
          {preference === "system" ? <Text style={styles.check}>✓</Text> : null}
        </Pressable>

        {SUPPORTED_LANGUAGES.map((lang) => {
          const active = preference === lang.code;
          return (
            <Pressable
              key={lang.code}
              onPress={() => void selectLanguage(lang.code)}
              style={[styles.langRow, active && styles.langRowActive]}
            >
              <Text style={styles.langLabel}>{lang.nativeLabel}</Text>
              {active ? <Text style={styles.check}>✓</Text> : null}
            </Pressable>
          );
        })}

        <Text style={[styles.section, { marginTop: spacing.xxxl }]}>{t("settings.privacy")}</Text>
        <Text style={styles.body}>{t("settings.privacySummary")}</Text>

        <Pressable
          onPress={() => setShowPolicy((v) => !v)}
          style={styles.policyToggle}
          accessibilityRole="button"
        >
          <Text style={styles.policyToggleText}>
            {showPolicy ? "▾ " : "▸ "}
            {t("settings.privacyPolicyTitle")}
          </Text>
        </Pressable>

        {showPolicy ? (
          <Text style={styles.policyBody} selectable>
            {t("settings.privacyPolicy")}
          </Text>
        ) : null}

        <Text style={[styles.section, { marginTop: spacing.xxxl }]}>{t("settings.about")}</Text>
        <Text style={styles.body}>{t("settings.aboutBody")}</Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function TargetField({
  label,
  unit,
  value,
  onChange,
  onBlur,
  tone,
  accent,
  last,
}: {
  label: string;
  unit: string;
  value: string;
  onChange: (v: string) => void;
  onBlur?: () => void;
  tone?: string;
  accent?: boolean;
  last?: boolean;
}) {
  return (
    <View style={[styles.targetRow, last && styles.targetRowLast]}>
      <View style={styles.targetLabelWrap}>
        {tone ? <View style={[styles.swatch, { backgroundColor: tone }]} /> : null}
        {accent ? <View style={[styles.swatch, { backgroundColor: colors.accent }]} /> : null}
        <Text style={styles.targetLabel}>{label}</Text>
      </View>
      <View style={styles.inputWrap}>
        <TextInput
          value={value}
          onChangeText={onChange}
          onBlur={onBlur}
          keyboardType="decimal-pad"
          style={styles.targetInput}
          placeholderTextColor={colors.muted}
        />
        <Text style={styles.unit}>{unit}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing.xl, paddingBottom: spacing.xxxl },
  section: {
    ...typography.caption,
    color: colors.muted,
    fontWeight: "600",
    textTransform: "uppercase",
    letterSpacing: 0.5,
    marginBottom: spacing.md,
  },
  hint: {
    ...typography.caption,
    color: colors.muted,
    marginBottom: spacing.md,
  },
  targetCard: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    overflow: "hidden",
  },
  targetRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
    gap: spacing.md,
    minHeight: 56,
  },
  targetRowLast: { borderBottomWidth: 0 },
  targetLabelWrap: { flexDirection: "row", alignItems: "center", gap: spacing.sm, flex: 1 },
  swatch: { width: 8, height: 8, borderRadius: 4 },
  targetLabel: { ...typography.body, color: colors.text, fontWeight: "500" },
  inputWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    minWidth: 120,
  },
  targetInput: {
    ...typography.body,
    color: colors.text,
    fontVariant: ["tabular-nums"],
    fontWeight: "600",
    minWidth: 56,
    textAlign: "right",
    paddingVertical: spacing.sm,
  },
  unit: { ...typography.caption, color: colors.muted },
  langRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    marginBottom: spacing.sm,
    minHeight: 48,
  },
  langRowActive: {
    borderColor: colors.accent,
    backgroundColor: colors.accentMuted,
  },
  langLabel: { ...typography.body, color: colors.text, fontWeight: "500" },
  check: { ...typography.body, color: colors.accent, fontWeight: "700" },
  body: { ...typography.body, color: colors.muted, marginBottom: spacing.md },
  policyToggle: {
    minHeight: 44,
    justifyContent: "center",
    marginBottom: spacing.md,
  },
  policyToggleText: {
    ...typography.body,
    color: colors.accent,
    fontWeight: "600",
  },
  policyBody: {
    ...typography.caption,
    color: colors.text,
    lineHeight: 20,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    padding: spacing.lg,
  },
});
