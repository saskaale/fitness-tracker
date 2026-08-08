import { type ReactNode, useEffect, useState } from "react";
import { ActivityIndicator, Text, StyleSheet, View } from "react-native";
import { useTranslation } from "react-i18next";
import { usesWebStore } from "./backend";
import { ensureDefaultProfile } from "./repositories/profile";
import { colors, typography } from "../theme/tokens";

export function DatabaseProvider({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        if (!usesWebStore()) {
          // Dynamic import keeps expo-sqlite / migrator out of the web bundle path.
          const [{ getDb }, { migrate }, migrationsModule] = await Promise.all([
            import("./client"),
            import("drizzle-orm/expo-sqlite/migrator"),
            import("./migrations"),
          ]);
          const database = await getDb();
          await migrate(database, migrationsModule.default);
        }

        await ensureDefaultProfile();
        if (!cancelled) setReady(true);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err : new Error(String(err)));
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  if (error) {
    return (
      <View style={styles.center}>
        <Text style={styles.title}>{t("errors.database")}</Text>
        <Text style={styles.body}>{error.message}</Text>
      </View>
    );
  }

  if (!ready) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.accent} />
      </View>
    );
  }

  return <>{children}</>;
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.bg,
    padding: 24,
    gap: 8,
  },
  title: { ...typography.headline, color: colors.text },
  body: { ...typography.caption, color: colors.muted, textAlign: "center" },
});
