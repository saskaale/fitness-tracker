import { Image, Pressable, Text, View, StyleSheet } from "react-native";
import { useTranslation } from "react-i18next";
import { colors, radius, spacing, typography } from "../theme/tokens";
import type { MealWithItems } from "../db/repositories/meals";
import { formatTime } from "../i18n/date";

type Props = {
  meal: MealWithItems;
  onPress: () => void;
  onLongPress?: () => void;
};

export function MealCard({ meal, onPress, onLongPress }: Props) {
  const { t } = useTranslation();
  const pending = meal.status === "pending";
  const failed = meal.status === "failed";
  const analyzed = meal.status === "analyzed";
  const time = formatTime(meal.loggedAt);
  const name = meal.name ?? t("meal.untitled");
  const calories = Math.round(meal.totals.calories);
  const protein = Math.round(meal.totals.proteinG);

  const title = pending
    ? t("mealCard.analyzing")
    : failed
      ? t("mealCard.failed")
      : analyzed
        ? t("mealCard.readyToReview", { name })
        : name;

  const meta = pending
    ? time
    : failed
      ? t("mealCard.failedMeta", { time })
      : t("mealCard.meta", { time, calories, protein });

  const thumbLabel =
    meal.source === "manual" ? "Aa" : meal.source === "text" ? "··" : "◉";

  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
      accessibilityRole="button"
      accessibilityLabel={t("mealCard.a11y", { name: title, time, calories })}
    >
      {meal.imageUri ? (
        <Image
          source={{ uri: meal.imageUri }}
          style={[
            styles.thumbImage,
            pending && styles.thumbPending,
            failed && styles.thumbFailed,
          ]}
        />
      ) : (
        <View
          style={[
            styles.thumb,
            pending && styles.thumbPending,
            failed && styles.thumbFailed,
            analyzed && styles.thumbAnalyzed,
          ]}
        >
          <Text style={styles.thumbText}>{thumbLabel}</Text>
        </View>
      )}
      <View style={styles.body}>
        <Text
          style={[
            styles.title,
            pending && styles.pendingText,
            failed && styles.failedText,
          ]}
          numberOfLines={1}
        >
          {title}
        </Text>
        <Text style={styles.meta}>{meta}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  pressed: { opacity: 0.85 },
  thumb: {
    width: 48,
    height: 48,
    borderRadius: radius.md,
    backgroundColor: colors.accentMuted,
    alignItems: "center",
    justifyContent: "center",
  },
  thumbImage: {
    width: 48,
    height: 48,
    borderRadius: radius.md,
    backgroundColor: colors.border,
  },
  thumbPending: { opacity: 0.5 },
  thumbFailed: { backgroundColor: "#F8E8E8", opacity: 0.7 },
  thumbAnalyzed: { backgroundColor: colors.accentMuted },
  thumbText: { color: colors.accent, fontWeight: "700" },
  body: { flex: 1, gap: 2 },
  title: { ...typography.body, fontWeight: "600", color: colors.text },
  pendingText: { color: colors.pending },
  failedText: { color: colors.danger },
  meta: { ...typography.caption, color: colors.muted, fontVariant: ["tabular-nums"] },
});
