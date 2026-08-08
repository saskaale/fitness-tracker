export const SUPPORTED_LANGUAGES = [
  { code: "en", nativeLabel: "English" },
  { code: "ru", nativeLabel: "Русский" },
  { code: "es", nativeLabel: "Español" },
  { code: "pt", nativeLabel: "Português" },
  { code: "de", nativeLabel: "Deutsch" },
  { code: "fr", nativeLabel: "Français" },
  { code: "it", nativeLabel: "Italiano" },
  { code: "pl", nativeLabel: "Polski" },
  { code: "nl", nativeLabel: "Nederlands" },
  { code: "cs", nativeLabel: "Čeština" },
  { code: "sk", nativeLabel: "Slovenčina" },
  { code: "uk", nativeLabel: "Українська" },
  { code: "ro", nativeLabel: "Română" },
  { code: "hu", nativeLabel: "Magyar" },
  { code: "sv", nativeLabel: "Svenska" },
  { code: "da", nativeLabel: "Dansk" },
  { code: "fi", nativeLabel: "Suomi" },
  { code: "nb", nativeLabel: "Norsk" },
  { code: "el", nativeLabel: "Ελληνικά" },
  { code: "bg", nativeLabel: "Български" },
  { code: "hr", nativeLabel: "Hrvatski" },
  { code: "sl", nativeLabel: "Slovenščina" },
  { code: "lt", nativeLabel: "Lietuvių" },
  { code: "lv", nativeLabel: "Latviešu" },
  { code: "et", nativeLabel: "Eesti" },
  { code: "hi", nativeLabel: "हिन्दी" },
] as const;

export type AppLanguage = (typeof SUPPORTED_LANGUAGES)[number]["code"];

export const LANGUAGE_CODES = SUPPORTED_LANGUAGES.map((l) => l.code);
