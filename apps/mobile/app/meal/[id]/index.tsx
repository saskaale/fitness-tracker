import { useCallback, useState } from "react";
import { Alert, Image, ScrollView, StyleSheet, Text, View } from "react-native";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import {
  getMealById,
  repeatMeal,
  retryFailedMeal,
  softDeleteMeal,
  type MealWithItems,
} from "../../../src/db/repositories/meals";
import { kickJobRunner } from "../../../src/jobs/runner";
import { formatDateTime } from "../../../src/i18n/date";
import { Button } from "../../../src/ui/Button";
import { colors, spacing, typography } from "../../../src/theme/tokens";

export default function MealDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { t } = useTranslation();
  const [meal, setMeal] = useState<MealWithItems | null>(null);

  const load = useCallback(() => {
    if (!id) return;
    void getMealById(id).then((next) => {
      setMeal(next);
      if (next?.status === "analyzed") {
        router.replace(`/meal/${id}/review`);
      }
    });
  }, [id, router]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  if (!meal) {
    return (
      <View style={styles.center}>
        <Text style={styles.meta}>{t("meal.notFound")}</Text>
      </View>
    );
  }

  if (meal.status === "pending") {
    return (
      <View style={styles.center}>
        {meal.imageUri ? (
          <Image source={{ uri: meal.imageUri }} style={[styles.hero, { marginBottom: spacing.lg }]} />
        ) : null}
        <Text style={styles.title}>{t("mealCard.analyzing")}</Text>
        {meal.rawInput ? (
          <Text style={[styles.meta, { marginTop: spacing.md, textAlign: "center" }]}>
            {meal.rawInput}
          </Text>
        ) : null}
      </View>
    );
  }

  if (meal.status === "failed") {
    return (
      <ScrollView contentContainerStyle={[styles.content, styles.centerPad]}>
        <Text style={styles.title}>{t("meal.failedTitle")}</Text>
        <Text style={styles.meta}>{t("meal.failedBody")}</Text>
        {meal.rawInput ? (
          <Text style={[styles.meta, { marginTop: spacing.md }]}>{meal.rawInput}</Text>
        ) : null}
        <View style={styles.actions}>
          <Button
            label={t("meal.retryAnalysis")}
            onPress={() => {
              void retryFailedMeal(meal.id).then(() => {
                kickJobRunner();
                load();
              });
            }}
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
          />
        </View>
      </ScrollView>
    );
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      {meal.imageUri ? (
        <Image source={{ uri: meal.imageUri }} style={styles.hero} />
      ) : null}
      <Text style={styles.title}>{meal.name ?? t("meal.untitled")}</Text>
      <Text style={styles.meta}>
        {formatDateTime(meal.loggedAt)} · {meal.source}
      </Text>
      <Text style={styles.totals}>
        {t("meal.totals", {
          calories: Math.round(meal.totals.calories),
          protein: Math.round(meal.totals.proteinG),
          carbs: Math.round(meal.totals.carbsG),
          fat: Math.round(meal.totals.fatG),
        })}
      </Text>

      <Text style={styles.section}>{t("meal.items")}</Text>
      {meal.items.map((item) => (
        <View key={item.id} style={styles.item}>
          <Text style={styles.itemName}>{item.name}</Text>
          <Text style={styles.itemMeta}>
            {t("meal.itemMeta", {
              quantity: item.quantity ?? "",
              unit: item.unit ?? "",
              calories: Math.round(item.calories ?? 0),
            })}
          </Text>
        </View>
      ))}

      <View style={styles.actions}>
        <Button
          label={t("meal.logAgain")}
          variant="secondary"
          onPress={() => {
            void repeatMeal(meal.id).then((newId) => {
              if (newId) router.replace(`/meal/${newId}`);
            });
          }}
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
        />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing.xl, gap: spacing.sm },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: spacing.xl },
  centerPad: { flexGrow: 1, justifyContent: "center" },
  hero: {
    width: "100%",
    height: 200,
    borderRadius: 12,
    backgroundColor: colors.border,
    marginBottom: spacing.md,
  },
  title: { ...typography.title, color: colors.text },
  meta: { ...typography.caption, color: colors.muted },
  totals: {
    ...typography.body,
    color: colors.text,
    fontWeight: "600",
    marginTop: spacing.sm,
    fontVariant: ["tabular-nums"],
  },
  section: {
    ...typography.caption,
    color: colors.muted,
    fontWeight: "600",
    marginTop: spacing.xxl,
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  item: {
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  itemName: { ...typography.body, color: colors.text, fontWeight: "600" },
  itemMeta: {
    ...typography.caption,
    color: colors.muted,
    fontVariant: ["tabular-nums"],
  },
  actions: { marginTop: spacing.xxxl, gap: spacing.md },
});
