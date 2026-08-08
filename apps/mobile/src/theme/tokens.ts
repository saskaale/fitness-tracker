export const colors = {
  bg: "#FAF9F7",
  bgDark: "#121110",
  surface: "#FFFFFF",
  surfaceDark: "#1C1B19",
  text: "#1A1917",
  textDark: "#F5F3EF",
  muted: "#6B6560",
  mutedDark: "#A39E97",
  border: "#E8E4DE",
  borderDark: "#2E2C29",
  accent: "#4A7C59",
  accentMuted: "#D7E6DB",
  protein: "#B56A4C",
  carbs: "#C4973B",
  fat: "#5C6B7A",
  pending: "#9A948C",
  danger: "#A13D3D",
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
} as const;

export const radius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  pill: 999,
} as const;

export const typography = {
  display: { fontSize: 44, lineHeight: 48, fontWeight: "700" as const },
  title: { fontSize: 28, lineHeight: 34, fontWeight: "700" as const },
  headline: { fontSize: 20, lineHeight: 26, fontWeight: "600" as const },
  body: { fontSize: 16, lineHeight: 24, fontWeight: "400" as const },
  caption: { fontSize: 13, lineHeight: 18, fontWeight: "400" as const },
};
