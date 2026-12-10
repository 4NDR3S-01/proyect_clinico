import { Redirect, Stack, type Href } from "expo-router";
import { SessionRestoration } from "@/components/session-restoration";
import { useAuth } from "@/features/auth/auth-context";
import { useReducedMotionPreference } from "@/hooks/use-reduced-motion";
export default function PublicLayout() {
  const { status } = useAuth();
  const reduced = useReducedMotionPreference();
  if (status === "restoring")
    return (
      <SessionRestoration />
    );
  if (status === "authenticated")
    return <Redirect href={"/(private)/(tabs)" as Href} />;
  return <Stack screenOptions={{ headerShown: false, animation: reduced ? "none" : "fade" }} />;
}
