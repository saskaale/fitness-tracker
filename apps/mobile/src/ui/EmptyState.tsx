import { View, Text, StyleSheet } from "react-native";
import { colors, spacing, typography } from "../theme/tokens";

type Props = {
  title: string;
  body?: string;
};

export function EmptyState({ title, body }: Props) {
  return (
    <View style={styles.wrap}>
      <Text style={styles.title}>{title}</Text>
      {body ? <Text style={styles.body}>{body}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    paddingVertical: spacing.xxxl,
    paddingHorizontal: spacing.xl,
    alignItems: "center",
    gap: spacing.sm,
  },
  title: { ...typography.body, color: colors.text, textAlign: "center" },
  body: { ...typography.caption, color: colors.muted, textAlign: "center" },
});
