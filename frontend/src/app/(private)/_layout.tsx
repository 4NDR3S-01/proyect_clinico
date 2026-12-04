import { Redirect, Stack, type Href } from "expo-router";
import { ReminderSync } from "@/components/reminder-sync";
import { SessionRestoration } from "@/components/session-restoration";
import { useAuth } from "@/features/auth/auth-context";
import { useReducedMotionPreference } from "@/hooks/use-reduced-motion";
export default function PrivateLayout() {
  const { status, user } = useAuth();
  const reducedMotion = useReducedMotionPreference();
  if (status === "restoring")
    return (
      <SessionRestoration />
    );
  if (status !== "authenticated")
    return <Redirect href={"/(public)/login" as Href} />;
  return (
    <SessionScope key={user?.id}>
      <ReminderSync />
      <Stack screenOptions={{ headerShown: false, animation: reducedMotion ? "none" : "fade" }} />
    </SessionScope>
  );
}
function SessionScope({ children }: { children: React.ReactNode }) { return <>{children}</>; }
