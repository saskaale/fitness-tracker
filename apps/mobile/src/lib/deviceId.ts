import { Platform } from "react-native";
import { newId } from "./id";

const STORAGE_KEY = "plate.deviceId";

async function readNative(): Promise<string | null> {
  try {
    const SecureStore = await import("expo-secure-store");
    return SecureStore.getItemAsync(STORAGE_KEY);
  } catch {
    return null;
  }
}

async function writeNative(id: string): Promise<void> {
  try {
    const SecureStore = await import("expo-secure-store");
    await SecureStore.setItemAsync(STORAGE_KEY, id);
  } catch {
    // ignore — fall through to memory only for this session
  }
}

function readWeb(): string | null {
  if (typeof localStorage === "undefined") return null;
  return localStorage.getItem(STORAGE_KEY);
}

function writeWeb(id: string): void {
  if (typeof localStorage === "undefined") return;
  localStorage.setItem(STORAGE_KEY, id);
}

let cached: string | null = null;

export async function getDeviceId(): Promise<string> {
  if (cached) return cached;

  if (Platform.OS === "web") {
    const existing = readWeb();
    if (existing) {
      cached = existing;
      return existing;
    }
    const id = newId();
    writeWeb(id);
    cached = id;
    return id;
  }

  const existing = await readNative();
  if (existing) {
    cached = existing;
    return existing;
  }
  const id = newId();
  await writeNative(id);
  cached = id;
  return id;
}
