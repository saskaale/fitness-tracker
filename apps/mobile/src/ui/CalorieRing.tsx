import { View, Text, StyleSheet } from "react-native";
import { useTranslation } from "react-i18next";
import { colors, typography } from "../theme/tokens";

type Props = {
  consumed: number;
  target: number;
};

export function CalorieRing({ consumed, target }: Props) {
  const { t } = useTranslation();
  const pct = target > 0 ? Math.min(consumed / target, 1.5) : 0;
  const overflow = pct > 1;

  return (
    <View
      style={styles.wrap}
      accessibilityLabel={t("calorieRing.a11y", {
        consumed: Math.round(consumed),
        target,
      })}
    >
      <View style={[styles.ring, overflow && styles.ringOverflow]}>
        <View style={[styles.fill, { height: `${Math.min(pct, 1) * 100}%` as `${number}%` }]} />
        <View style={styles.center}>
          <Text style={styles.value}>{Math.round(consumed)}</Text>
          <Text style={styles.sub}>{t("calorieRing.of", { target })}</Text>
          <Text style={styles.unit}>{t("common.kcal")}</Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: "center", marginVertical: 12 },
  ring: {
    width: 180,
    height: 180,
    borderRadius: 90,
    borderWidth: 10,
    borderColor: colors.accentMuted,
    overflow: "hidden",
    justifyContent: "flex-end",
    backgroundColor: colors.surface,
  },
  ringOverflow: {
    borderColor: colors.accent,
  },
  fill: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.accentMuted,
  },
  center: {
    ...StyleSheet.absoluteFill,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "transparent",
  },
  value: {
    ...typography.title,
    color: colors.text,
    fontVariant: ["tabular-nums"],
  },
  sub: {
    ...typography.caption,
    color: colors.muted,
    fontVariant: ["tabular-nums"],
  },
  unit: {
    ...typography.caption,
    color: colors.muted,
    marginTop: 2,
  },
});
