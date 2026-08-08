import { View, Text, StyleSheet } from "react-native";
import { colors, typography } from "../theme/tokens";

type Props = {
  label: string;
  value: number;
  target: number;
  color: string;
};

export function MacroBar({ label, value, target, color }: Props) {
  const pct = target > 0 ? Math.min(value / target, 1) : 0;

  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>{label}</Text>
      <Text style={styles.value}>
        {Math.round(value)}/{target} g
      </Text>
      <View style={styles.track}>
        <View style={[styles.fill, { width: `${pct * 100}%` as `${number}%`, backgroundColor: color }]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, gap: 4 },
  label: { ...typography.caption, color: colors.muted },
  value: {
    ...typography.caption,
    color: colors.text,
    fontVariant: ["tabular-nums"],
    fontWeight: "600",
  },
  track: {
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.border,
    overflow: "hidden",
  },
  fill: {
    height: "100%",
    borderRadius: 3,
  },
});
