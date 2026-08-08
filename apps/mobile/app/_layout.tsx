import { Stack, useRouter, useSegments } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { DatabaseProvider } from "../src/db/DatabaseProvider";
import { getProfile } from "../src/db/repositories/profile";
import { I18nProvider } from "../src/i18n/I18nProvider";
import { JobRunnerProvider } from "../src/jobs/JobRunnerProvider";
import { colors } from "../src/theme/tokens";

function OnboardingGate({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const segments = useSegments();

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const profile = await getProfile();
      if (cancelled) return;
      const inOnboarding = segments[0] === "onboarding";
      if (!profile.onboardingComplete && !inOnboarding) {
        router.replace("/onboarding");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [router, segments]);

  return <>{children}</>;
}

function RootNavigator() {
  const { t } = useTranslation();

  return (
    <>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerShadowVisible: false,
          headerStyle: { backgroundColor: colors.bg },
          headerTintColor: colors.text,
          contentStyle: { backgroundColor: colors.bg },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen
          name="capture"
          options={{
            presentation: "fullScreenModal",
            headerShown: false,
            title: t("capture.title"),
            contentStyle: { backgroundColor: colors.bg },
          }}
        />
        <Stack.Screen name="meal/[id]/index" options={{ title: t("meal.title") }} />
        <Stack.Screen name="meal/[id]/review" options={{ title: t("review.title") }} />
        <Stack.Screen name="onboarding" options={{ headerShown: false }} />
        <Stack.Screen name="settings" options={{ title: t("settings.title") }} />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  return (
    <I18nProvider>
      <DatabaseProvider>
        <JobRunnerProvider>
          <OnboardingGate>
            <RootNavigator />
          </OnboardingGate>
        </JobRunnerProvider>
      </DatabaseProvider>
    </I18nProvider>
  );
}
