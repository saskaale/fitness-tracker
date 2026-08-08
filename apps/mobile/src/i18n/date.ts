import i18n from "./index";

export function formatDate(date: Date | number, options: Intl.DateTimeFormatOptions): string {
  const value = typeof date === "number" ? new Date(date) : date;
  const locale = i18n.language || "en";
  return value.toLocaleDateString(locale, options);
}

export function formatTime(ms: number): string {
  const locale = i18n.language || "en";
  return new Date(ms).toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" });
}

export function formatDateTime(ms: number): string {
  const locale = i18n.language || "en";
  return new Date(ms).toLocaleString(locale);
}
