import { useReducedMotionPreference } from "@/hooks/use-reduced-motion";
import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  Inter_800ExtraBold,
  useFonts,
} from "@expo-google-fonts/inter";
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
  // Inter, la fuente del frontend web. Si no carga, la app sigue con la fuente del sistema.
  const [fontsLoaded, fontError] = useFonts({ Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold, Inter_800ExtraBold });
  const fontsReady = fontsLoaded || Boolean(fontError);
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
        {/* Android mide cada texto al dibujarlo por primera vez: si las pantallas se
            montan antes de cargar Inter, quedan medidas con la fuente del sistema y se cortan. */}
        {fontsReady ? <Stack screenOptions={{ headerShown: false, animation: reducedMotion ? "none" : "fade" }} /> : null}
      </View>
      {showSplash ? <SplashOverlay ready={fontsReady && (status !== "restoring" || Boolean(restoreError))} reducedMotion={reducedMotion} onFinish={finishSplash} /> : null}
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
