import AsyncStorage from "@react-native-async-storage/async-storage";

const KEY = "plate.language";

export async function getStoredLanguage(): Promise<string | null> {
  try {
    return await AsyncStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export async function setStoredLanguage(code: string | null): Promise<void> {
  try {
    if (code) await AsyncStorage.setItem(KEY, code);
    else await AsyncStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}
