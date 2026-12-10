import { Image } from "expo-image";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { Animated, Easing, Platform, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { palette } from "@/constants/theme";

export const usesNativeSplash = Platform.OS === "android" || Platform.OS === "ios";

if (usesNativeSplash) void SplashScreen.preventAutoHideAsync().catch(() => undefined);

type Props = { ready: boolean; reducedMotion: boolean; onFinish: () => void };

export function SplashOverlay({ ready, reducedMotion, onFinish }: Props) {
  const [opacity] = useState(() => new Animated.Value(1));
  const [laidOut, setLaidOut] = useState(false);
  const insets = useSafeAreaInsets();

  useEffect(() => {
    if (laidOut) void SplashScreen.hideAsync().catch(() => undefined);
  }, [laidOut]);

  useEffect(() => {
    if (!laidOut || !ready) return;
    if (reducedMotion) {
      onFinish();
      return;
    }
    const fade = Animated.timing(opacity, {
      toValue: 0,
      duration: 220,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    });
    fade.start(({ finished }) => { if (finished) onFinish(); });
    return () => fade.stop();
  }, [laidOut, onFinish, opacity, ready, reducedMotion]);

  return (
    <Animated.View
      accessibilityRole="progressbar"
      accessibilityLabel="Portal del paciente, cargando"
      onLayout={() => setLaidOut(true)}
      style={[styles.container, { opacity, paddingTop: insets.top, paddingBottom: insets.bottom }]}
    >
      <StatusBar style="light" />
      <Image source={require("../../assets/images/monograma-1024.png")} style={styles.seal} contentFit="contain" accessible={false} />
      <View style={styles.copy}>
        <Text style={styles.title}>Consultorio Odontológico</Text>
        <View style={styles.divider} />
        <Text style={styles.subtitle}>Portal del Paciente</Text>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    ...StyleSheet.absoluteFill,
    zIndex: 10,
    paddingHorizontal: 24,
    backgroundColor: palette.brandDark, // mismo color que el splash nativo (app.json)
    justifyContent: "center",
    alignItems: "center",
    gap: 20,
  },
  seal: { width: 192, height: 192, maxHeight: "45%" },
  copy: { alignItems: "center", gap: 10 },
  // El splash se dibuja antes de cargar Inter, así que usa la fuente del sistema.
  title: { color: palette.white, fontSize: 24, fontWeight: "800", textAlign: "center" },
  divider: { width: 36, height: 3, borderRadius: 2, backgroundColor: palette.accent },
  subtitle: { color: "#CFE6E6", fontSize: 16, fontWeight: "600", textAlign: "center" },
});
