import { Platform } from "react-native";

/**
 * Web uses localStorage in Phase 0.
 * expo-sqlite on web is alpha (SharedArrayBuffer / sync timeouts),
 * and importing its migrator on web can crash the first load.
 */
export function usesWebStore(): boolean {
  return Platform.OS === "web";
}
