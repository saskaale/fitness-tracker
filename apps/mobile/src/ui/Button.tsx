import { Pressable, Text, StyleSheet, type ViewStyle } from "react-native";
import { colors, radius, spacing, typography } from "../theme/tokens";

type Props = {
  label: string;
  onPress: () => void;
  variant?: "primary" | "secondary" | "danger";
  style?: ViewStyle;
  disabled?: boolean;
};

export function Button({ label, onPress, variant = "primary", style, disabled }: Props) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.base,
        variant === "primary" && styles.primary,
        variant === "secondary" && styles.secondary,
        variant === "danger" && styles.danger,
        (pressed || disabled) && styles.dim,
        style,
      ]}
    >
      <Text
        style={[
          styles.label,
          variant === "secondary" && styles.labelSecondary,
          variant === "danger" && styles.labelDanger,
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: 48,
    borderRadius: radius.md,
    paddingHorizontal: spacing.xl,
    alignItems: "center",
    justifyContent: "center",
  },
  primary: { backgroundColor: colors.accent },
  secondary: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  danger: { backgroundColor: "#F8E8E8" },
  dim: { opacity: 0.7 },
  label: { ...typography.body, fontWeight: "600", color: "#fff" },
  labelSecondary: { color: colors.text },
  labelDanger: { color: colors.danger },
});
