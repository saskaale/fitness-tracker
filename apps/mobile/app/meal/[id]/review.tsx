import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import {
  confirmMeal,
  getMealById,
  softDeleteMeal,
  type MealItemInput,
  type MealWithItems,
} from "../../../src/db/repositories/meals";
import { Button } from "../../../src/ui/Button";
import { colors, radius, spacing, typography } from "../../../src/theme/tokens";
import { sumMacros } from "@plate/nutrition";

type DraftItem = {
  id: string;
  name: string;
  quantity: string;
  unit: string;
  calories: string;
  proteinG: string;
  carbsG: string;
  fatG: string;
  confidence: number | null;
};

function toDraft(meal: MealWithItems): { name: string; items: DraftItem[] } {
  return {
    name: meal.name ?? "",
    items: meal.items.map((item) => ({
      id: item.id,
      name: item.name,
      quantity: item.quantity != null ? String(item.quantity) : "",
      unit: item.unit ?? "serving",
      calories: item.calories != null ? String(Math.round(item.calories)) : "",
      proteinG: item.proteinG != null ? String(Math.round(item.proteinG)) : "",
      carbsG: item.carbsG != null ? String(Math.round(item.carbsG)) : "",
      fatG: item.fatG != null ? String(Math.round(item.fatG)) : "",
      confidence: item.confidence,
    })),
  };
}

function num(value: string): number {
  const n = Number(value.replace(",", "."));
  return Number.isFinite(n) ? n : 0;
}

export default function ReviewScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { t } = useTranslation();
  const [meal, setMeal] = useState<MealWithItems | null>(null);
  const [name, setName] = useState("");
  const [items, setItems] = useState<DraftItem[]>([]);
  const [saving, setSaving] = useState(false);

  const load = useCallback(() => {
    if (!id) return;
    void getMealById(id).then((next) => {
      setMeal(next);
      if (!next) return;
      if (next.status === "confirmed") {
        router.replace(`/meal/${id}`);
        return;
      }
      if (next.status === "pending" || next.status === "failed") {
        router.replace(`/meal/${id}`);
        return;
      }
      const draft = toDraft(next);
      setName(draft.name);
      setItems(draft.items);
    });
  }, [id, router]);

  useEffect(() => {
    load();
  }, [load]);

  const totals = useMemo(
    () =>
      sumMacros(
        items.map((item) => ({
          calories: num(item.calories),
          proteinG: num(item.proteinG),
          carbsG: num(item.carbsG),
          fatG: num(item.fatG),
        })),
      ),
    [items],
  );

  function updateItem(index: number, patch: Partial<DraftItem>) {
    setItems((prev) => prev.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  }

  function removeItem(index: number) {
    setItems((prev) => prev.filter((_, i) => i !== index));
  }

  function addItem() {
    setItems((prev) => [
      ...prev,
      {
        id: `new-${prev.length}`,
        name: "",
        quantity: "1",
        unit: "serving",
        calories: "",
        proteinG: "",
        carbsG: "",
        fatG: "",
        confidence: 1,
      },
    ]);
  }

  async function onConfirm() {
    if (!meal) return;
    const cleaned = items
      .map(
        (item): MealItemInput => ({
          name: item.name.trim(),
          quantity: num(item.quantity) || 1,
          unit: item.unit || "serving",
          calories: num(item.calories),
          proteinG: num(item.proteinG),
          carbsG: num(item.carbsG),
          fatG: num(item.fatG),
          confidence: item.confidence ?? 1,
        }),
      )
      .filter((item) => item.name.length > 0);

    if (!name.trim()) {
      Alert.alert(t("capture.needName"));
      return;
    }
    if (cleaned.length === 0) {
      Alert.alert(t("capture.needItem"));
      return;
    }

    setSaving(true);
    try {
      await confirmMeal(meal.id, {
        name: name.trim(),
        items: cleaned,
        previousItems: meal.items.map((item) => ({
          id: item.id,
          name: item.name,
          calories: item.calories,
        })),
      });
      router.replace(`/meal/${meal.id}`);
    } finally {
      setSaving(false);
    }
  }

  if (!meal) {
    return (
      <View style={styles.center}>
        <Text style={styles.hint}>{t("meal.notFound")}</Text>
      </View>
    );
  }

  const assumptions = meal.notes
    ? meal.notes.split("\n").filter(Boolean)
    : [];

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.hint}>{t("review.hint")}</Text>

        {meal.imageUri ? (
          <Image source={{ uri: meal.imageUri }} style={styles.hero} />
        ) : null}

        <Text style={styles.label}>{t("capture.mealName")}</Text>
        <TextInput
          value={name}
          onChangeText={setName}
          style={styles.input}
          placeholderTextColor={colors.muted}
        />

        <Text style={styles.totals}>
          {t("meal.totals", {
            calories: Math.round(totals.calories),
            protein: Math.round(totals.proteinG),
            carbs: Math.round(totals.carbsG),
            fat: Math.round(totals.fatG),
          })}
        </Text>

        {assumptions.length > 0 ? (
          <View style={styles.assumptions}>
            <Text style={styles.label}>{t("review.assumptions")}</Text>
            {assumptions.map((line) => (
              <Text key={line} style={styles.assumptionLine}>
                • {line}
              </Text>
            ))}
          </View>
        ) : null}

        <Text style={[styles.label, { marginTop: spacing.xl }]}>{t("meal.items")}</Text>
        {items.map((item, index) => {
          const low =
            item.confidence != null && item.confidence < 0.55
              ? t("review.lowConfidence")
              : null;
          return (
            <View key={`${item.id}-${index}`} style={styles.itemCard}>
              <TextInput
                value={item.name}
                onChangeText={(v) => updateItem(index, { name: v })}
                placeholder={t("capture.foodNamePlaceholder")}
                placeholderTextColor={colors.muted}
                style={styles.input}
              />
              {low ? <Text style={styles.lowConf}>{low}</Text> : null}
              <View style={styles.row}>
                <Field
                  label={t("common.kcal")}
                  value={item.calories}
                  onChange={(calories) => updateItem(index, { calories })}
                />
                <Field
                  label="P"
                  value={item.proteinG}
                  onChange={(proteinG) => updateItem(index, { proteinG })}
                />
                <Field
                  label="C"
                  value={item.carbsG}
                  onChange={(carbsG) => updateItem(index, { carbsG })}
                />
                <Field
                  label="F"
                  value={item.fatG}
                  onChange={(fatG) => updateItem(index, { fatG })}
                />
              </View>
              <Pressable onPress={() => removeItem(index)} hitSlop={8}>
                <Text style={styles.remove}>{t("review.removeItem")}</Text>
              </Pressable>
            </View>
          );
        })}

        <Button
          label={t("capture.addItem")}
          variant="secondary"
          onPress={addItem}
          style={{ marginBottom: spacing.lg }}
        />

        <Button
          label={saving ? t("common.saving") : t("review.confirm")}
          onPress={() => void onConfirm()}
          disabled={saving}
        />

        <Button
          label={t("meal.deleteMeal")}
          variant="danger"
          onPress={() => {
            Alert.alert(t("meal.deleteConfirm"), undefined, [
              { text: t("common.cancel"), style: "cancel" },
              {
                text: t("common.delete"),
                style: "destructive",
                onPress: () => {
                  void softDeleteMeal(meal.id).then(() => router.back());
                },
              },
            ]);
          }}
          style={{ marginTop: spacing.md }}
        />
      </ScrollView>
    </KeyboardAvoidingView>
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
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChange}
        keyboardType="decimal-pad"
        placeholder="0"
        placeholderTextColor={colors.muted}
        style={styles.fieldInput}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing.xl, paddingBottom: 48 },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  hint: { ...typography.caption, color: colors.muted, marginBottom: spacing.xl },
  hero: {
    width: "100%",
    height: 180,
    borderRadius: radius.lg,
    backgroundColor: colors.border,
    marginBottom: spacing.lg,
  },
  label: {
    ...typography.caption,
    color: colors.muted,
    fontWeight: "600",
    marginBottom: spacing.sm,
    textTransform: "uppercase",
    letterSpacing: 0.5,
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
  },
  totals: {
    ...typography.body,
    color: colors.text,
    fontWeight: "600",
    marginTop: spacing.md,
    marginBottom: spacing.md,
    fontVariant: ["tabular-nums"],
  },
  assumptions: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    padding: spacing.lg,
    marginBottom: spacing.md,
  },
  assumptionLine: { ...typography.caption, color: colors.muted, marginTop: 4 },
  itemCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.md,
    marginBottom: spacing.md,
  },
  lowConf: { ...typography.caption, color: colors.pending, fontStyle: "italic" },
  row: { flexDirection: "row", gap: spacing.sm },
  field: { flex: 1, gap: 4 },
  fieldLabel: { ...typography.caption, color: colors.muted },
  fieldInput: {
    ...typography.body,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.sm,
    color: colors.text,
    fontVariant: ["tabular-nums"],
  },
  remove: { ...typography.caption, color: colors.danger, fontWeight: "600" },
});
