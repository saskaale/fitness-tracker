import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import * as Localization from "expo-localization";
import { LANGUAGE_CODES, type AppLanguage } from "./languages";
import { getStoredLanguage, setStoredLanguage } from "./storage";
import { resources } from "./locales";

function deviceLanguage(): string {
  const deviceLocales = Localization.getLocales();
  for (const locale of deviceLocales) {
    const code = locale.languageCode;
    if (code && (LANGUAGE_CODES as readonly string[]).includes(code)) {
      return code;
    }
  }
  return "en";
}

let initPromise: Promise<typeof i18n> | null = null;

export function initI18n(): Promise<typeof i18n> {
  if (i18n.isInitialized) return Promise.resolve(i18n);
  if (initPromise) return initPromise;

  initPromise = (async () => {
    const stored = await getStoredLanguage();
    const lng =
      stored && (LANGUAGE_CODES as readonly string[]).includes(stored)
        ? stored
        : deviceLanguage();

    await i18n.use(initReactI18next).init({
      resources,
      lng,
      fallbackLng: "en",
      compatibilityJSON: "v4",
      interpolation: { escapeValue: false },
      returnNull: false,
    });

    return i18n;
  })();

  return initPromise;
}

export async function setAppLanguage(code: AppLanguage | "system"): Promise<void> {
  if (code === "system") {
    await setStoredLanguage(null);
    await i18n.changeLanguage(deviceLanguage());
    return;
  }
  await setStoredLanguage(code);
  await i18n.changeLanguage(code);
}

export function getAppLanguage(): string {
  return i18n.language?.split("-")[0] ?? "en";
}

export async function getLanguagePreference(): Promise<AppLanguage | "system"> {
  const stored = await getStoredLanguage();
  if (stored && (LANGUAGE_CODES as readonly string[]).includes(stored)) {
    return stored as AppLanguage;
  }
  return "system";
}

export default i18n;
