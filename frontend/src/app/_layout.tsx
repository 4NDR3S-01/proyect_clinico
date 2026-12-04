import { useReducedMotionPreference } from "@/hooks/use-reduced-motion";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { AuthProvider, useAuth } from "@/features/auth/auth-context";
import { SplashOverlay, usesNativeSplash } from "@/components/splash-overlay";
import { useCallback, useState } from "react";
import { View } from "react-native";
// Register native cleanup before restoring a token, including rejected identities.
import '@/features/patient/reminders';
import '@/features/patient/file-cache';
import {
  initialWindowMetrics,
  SafeAreaProvider,
} from "react-native-safe-area-context";

function AppStack() {
  const reducedMotion = useReducedMotionPreference();
  const { status, restoreError } = useAuth();
  const [showSplash, setShowSplash] = useState(usesNativeSplash);
  const finishSplash = useCallback(() => setShowSplash(false), []);
  return (
    <>
      <View
        style={{ flex: 1 }}
        accessibilityElementsHidden={showSplash}
        importantForAccessibility={showSplash ? "no-hide-descendants" : "auto"}
      >
        <StatusBar style="dark" />
        <Stack screenOptions={{ headerShown: false, animation: reducedMotion ? "none" : "fade" }} />
      </View>
      {showSplash ? <SplashOverlay ready={status !== "restoring" || Boolean(restoreError)} reducedMotion={reducedMotion} onFinish={finishSplash} /> : null}
    </>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider initialMetrics={initialWindowMetrics}>
      <AuthProvider>
        <AppStack />
      </AuthProvider>
    </SafeAreaProvider>
  );
}
