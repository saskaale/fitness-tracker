import { useCallback, useEffect, useRef, useState } from "react";
import {
  AppState,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
  Pressable,
} from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { CalorieRing } from "../../src/ui/CalorieRing";
import { MacroBar } from "../../src/ui/MacroBar";
import { MealCard } from "../../src/ui/MealCard";
import { EmptyState } from "../../src/ui/EmptyState";
import {
  getDayTotals,
  getMealsForDay,
  startOfLocalDay,
  type MealWithItems,
} from "../../src/db/repositories/meals";
import { getProfile, type Profile } from "../../src/db/repositories/profile";
import { subscribeAnalysisComplete, subscribeJobRunner } from "../../src/jobs/runner";
import { formatDate } from "../../src/i18n/date";
import { colors, spacing, typography } from "../../src/theme/tokens";

export default function TodayScreen() {
  const router = useRouter();
  const { t, i18n } = useTranslation();
  const [meals, setMeals] = useState<MealWithItems[]>([]);
  const [totals, setTotals] = useState({ calories: 0, proteinG: 0, carbsG: 0, fatG: 0 });
  const [profile, setProfile] = useState<Profile | null>(null);
  const focusedRef = useRef(false);

  const load = useCallback(() => {
    const day = startOfLocalDay();
    void Promise.all([getMealsForDay(day), getDayTotals(day), getProfile()]).then(
      ([nextMeals, nextTotals, nextProfile]) => {
        setMeals(nextMeals);
        setTotals(nextTotals);
        setProfile(nextProfile);
      },
    );
  }, []);

  useFocusEffect(
    useCallback(() => {
      focusedRef.current = true;
      load();
      return () => {
        focusedRef.current = false;
      };
    }, [load]),
  );

  useEffect(() => subscribeJobRunner(load), [load]);

  // Design: open review automatically when analysis completes while on Today.
  useEffect(
    () =>
      subscribeAnalysisComplete((mealId) => {
        load();
        if (!focusedRef.current) return;
        if (AppState.currentState !== "active") return;
        router.push(`/meal/${mealId}/review`);
      }),
    [load, router],
  );

  const dateLabel = formatDate(new Date(), {
    weekday: "long",
    month: "long",
    day: "numeric",
  });

  return (
    <ScrollView
      key={i18n.language}
      style={styles.screen}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={false} onRefresh={load} />}
    >
      <View style={styles.header}>
        <Text style={styles.date}>{dateLabel}</Text>
        <Pressable onPress={() => router.push("/settings")} hitSlop={12}>
          <Text style={styles.settings}>{t("common.settings")}</Text>
        </Pressable>
      </View>

      <CalorieRing consumed={totals.calories} target={profile?.targetCalories ?? 2200} />

      <View style={styles.macros}>
        <MacroBar
          label={t("common.protein")}
          value={totals.proteinG}
          target={profile?.targetProteinG ?? 140}
          color={colors.protein}
        />
        <MacroBar
          label={t("common.carbs")}
          value={totals.carbsG}
          target={profile?.targetCarbsG ?? 220}
          color={colors.carbs}
        />
        <MacroBar
          label={t("common.fat")}
          value={totals.fatG}
          target={profile?.targetFatG ?? 70}
          color={colors.fat}
        />
      </View>

      <Text style={styles.section}>{t("today.section")}</Text>

      {meals.length === 0 ? (
        <EmptyState title={t("today.emptyTitle")} body={t("today.emptyBody")} />
      ) : (
        <View style={styles.list}>
          {meals.map((meal) => (
            <MealCard
              key={meal.id}
              meal={meal}
              onPress={() =>
                router.push(
                  meal.status === "analyzed"
                    ? `/meal/${meal.id}/review`
                    : `/meal/${meal.id}`,
                )
              }
            />
          ))}
        </View>
      )}
      <View style={{ height: 88 }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing.xl, paddingBottom: spacing.xxxl },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  date: { ...typography.headline, color: colors.text },
  settings: { ...typography.caption, color: colors.accent, fontWeight: "600" },
  macros: { flexDirection: "row", gap: spacing.lg, marginTop: spacing.md },
  section: {
    ...typography.caption,
    color: colors.muted,
    fontWeight: "600",
    marginTop: spacing.xxxl,
    marginBottom: spacing.md,
    textTransform: "uppercase",
    letterSpacing: 0.6,
  },
  list: { gap: spacing.md },
});
