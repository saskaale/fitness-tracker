import { Platform } from "react-native";
import { drizzle, type ExpoSQLiteDatabase } from "drizzle-orm/expo-sqlite";
import { openDatabaseAsync, type SQLiteDatabase } from "expo-sqlite";
import * as schema from "./schema";

type AppSchema = typeof schema;

let initPromise: Promise<ExpoSQLiteDatabase<AppSchema>> | null = null;
let dbInstance: ExpoSQLiteDatabase<AppSchema> | null = null;
let expoDb: SQLiteDatabase | null = null;

function assertWebSqliteReady() {
  if (Platform.OS !== "web") return;
  if (typeof SharedArrayBuffer === "undefined") {
    throw new Error(
      "SQLite on web needs SharedArrayBuffer. Restart with `pnpm mobile:start -- --clear`, hard-refresh, or use Expo Go.",
    );
  }
}

export async function getDb(): Promise<ExpoSQLiteDatabase<AppSchema>> {
  if (dbInstance) return dbInstance;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    assertWebSqliteReady();
    expoDb = await openDatabaseAsync("plate.db", {
      enableChangeListener: Platform.OS !== "web",
    });
    dbInstance = drizzle(expoDb, { schema });
    return dbInstance;
  })();

  try {
    return await initPromise;
  } catch (error) {
    initPromise = null;
    throw error;
  }
}

export function getDbSync(): ExpoSQLiteDatabase<AppSchema> {
  if (!dbInstance) {
    throw new Error("Database not initialized yet. Wait for DatabaseProvider.");
  }
  return dbInstance;
}

export type Database = ExpoSQLiteDatabase<AppSchema>;
