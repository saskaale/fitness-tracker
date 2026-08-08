import { useCallback, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { getRecentMeals, type MealWithItems } from "../../src/db/repositories/meals";
import { MealCard } from "../../src/ui/MealCard";
import { EmptyState } from "../../src/ui/EmptyState";
import { formatDate } from "../../src/i18n/date";
import { colors, radius, spacing, typography } from "../../src/theme/tokens";

type DayGroup = {
  key: string;
  label: string;
  meals: MealWithItems[];
  calories: number;
  proteinG: number;
};

function dayKey(ms: number) {
  const d = new Date(ms);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

function groupByDay(items: MealWithItems[]): DayGroup[] {
  const map = new Map<string, DayGroup>();
  for (const meal of items) {
    const key = dayKey(meal.loggedAt);
    const existing = map.get(key);
    if (!existing) {
      map.set(key, {
        key,
        label: formatDate(meal.loggedAt, {
          weekday: "long",
          month: "short",
          day: "numeric",
        }),
        meals: [meal],
        calories: meal.totals.calories,
        proteinG: meal.totals.proteinG,
      });
    } else {
      existing.meals.push(meal);
      existing.calories += meal.totals.calories;
      existing.proteinG += meal.totals.proteinG;
    }
  }
  return Array.from(map.values());
}

export default function HistoryScreen() {
  const router = useRouter();
  const { t, i18n } = useTranslation();
  const [groups, setGroups] = useState<DayGroup[]>([]);

  const load = useCallback(() => {
    void getRecentMeals(100).then((meals) => setGroups(groupByDay(meals)));
  }, [i18n.language]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  return (
    <ScrollView key={i18n.language} style={styles.screen} contentContainerStyle={styles.content}>
      {groups.length === 0 ? (
        <View style={styles.empty}>
          <EmptyState title={t("history.emptyTitle")} body={t("history.emptyBody")} />
          <Pressable
            onPress={() => router.push("/capture")}
            style={({ pressed }) => [styles.cta, pressed && styles.ctaPressed]}
            accessibilityRole="button"
            accessibilityLabel={t("history.emptyCta")}
          >
            <View style={styles.ctaIcon}>
              <Text style={styles.ctaPlus}>+</Text>
            </View>
            <Text style={styles.ctaLabel}>{t("history.emptyCta")}</Text>
          </Pressable>
        </View>
      ) : (
        groups.map((group) => (
          <View key={group.key} style={styles.group}>
            <View style={styles.groupHeader}>
              <Text style={styles.groupTitle}>{group.label}</Text>
              <Text style={styles.groupMeta}>
                {t("history.dayMeta", {
                  calories: Math.round(group.calories),
                  protein: Math.round(group.proteinG),
                })}
              </Text>
            </View>
            <View style={styles.list}>
              {group.meals.map((meal) => (
                <MealCard
                  key={meal.id}
                  meal={meal}
                  onPress={() => router.push(`/meal/${meal.id}`)}
                />
              ))}
            </View>
          </View>
        ))
      )}
      <View style={{ height: 88 }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing.xl, flexGrow: 1 },
  empty: {
    flexGrow: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingVertical: spacing.xxxl,
    gap: spacing.xl,
  },
  cta: {
    alignItems: "center",
    gap: spacing.md,
    minHeight: 48,
    paddingHorizontal: spacing.xl,
  },
  ctaPressed: { opacity: 0.85 },
  ctaIcon: {
    width: 64,
    height: 64,
    borderRadius: radius.lg,
    backgroundColor: colors.accent,
    alignItems: "center",
    justifyContent: "center",
  },
  ctaPlus: {
    fontSize: 36,
    lineHeight: 40,
    color: "#fff",
    fontWeight: "400",
    marginTop: -2,
  },
  ctaLabel: {
    ...typography.body,
    color: colors.accent,
    fontWeight: "600",
  },
  group: { marginBottom: spacing.xxxl },
  groupHeader: { marginBottom: spacing.md, gap: 2 },
  groupTitle: { ...typography.headline, color: colors.text },
  groupMeta: {
    ...typography.caption,
    color: colors.muted,
    fontVariant: ["tabular-nums"],
  },
  list: { gap: spacing.md },
});
