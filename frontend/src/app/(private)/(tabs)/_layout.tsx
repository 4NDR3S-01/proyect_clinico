import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { Tabs } from "expo-router";
import { useEffect, type ComponentProps } from "react";
import { Animated, Platform, StyleSheet, useAnimatedValue, useWindowDimensions, type ColorValue } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { palette } from "@/constants/theme";
import { useReducedMotionPreference } from "@/hooks/use-reduced-motion";
type IconProps = { color: ColorValue; size: number; focused: boolean };
const iconColor = (color: ColorValue) => color === null || typeof color === 'number' ? palette.textMuted : color;

function TabIcon({ name, color, size, focused }: IconProps & {
  name: ComponentProps<typeof MaterialCommunityIcons>["name"];
}) {
  const reduced = useReducedMotionPreference();
  const visible = useAnimatedValue(focused ? 1 : 0);
  useEffect(() => {
    const target = focused ? 1 : 0;
    if (reduced) {
      visible.setValue(target);
      return;
    }
    const transition = Animated.timing(visible, { toValue: target, duration: 180, useNativeDriver: Platform.OS !== "web" });
    transition.start();
    return () => transition.stop();
  }, [focused, reduced, visible]);
  return (
    <Animated.View style={styles.icon} accessible={false}>
      <Animated.View style={[styles.pill, {
        opacity: visible,
        transform: [{ scaleX: visible.interpolate({ inputRange: [0, 1], outputRange: [0.72, 1] }) }],
      }]} />
      <MaterialCommunityIcons name={name} size={size} color={iconColor(color)} />
    </Animated.View>
  );
}
function HomeIcon(props: IconProps) { return <TabIcon {...props} name="home-variant-outline" />; }
function EventIcon(props: IconProps) { return <TabIcon {...props} name="calendar-month-outline" />; }
function ServicesIcon(props: IconProps) { return <TabIcon {...props} name="tooth-outline" />; }
function ProfileIcon(props: IconProps) { return <TabIcon {...props} name="account-outline" />; }

export default function TabsLayout() {
  const insets = useSafeAreaInsets();
  const { fontScale } = useWindowDimensions();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: palette.primary,
        tabBarInactiveTintColor: palette.textMuted,
        tabBarLabelStyle: { fontSize: 12, lineHeight: 16, flexShrink: 0, fontWeight: "600" },
        tabBarItemStyle: { paddingTop: 4, paddingBottom: 4 },
        tabBarStyle: {
          height: 68 + Math.max(0, fontScale - 1) * 20 + insets.bottom,
          paddingBottom: Math.max(insets.bottom, 6),
          paddingTop: 2,
          borderTopColor: palette.border,
          backgroundColor: palette.surface,
          elevation: 2,
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{ title: "Inicio", tabBarAccessibilityLabel: "Inicio", tabBarIcon: HomeIcon }}
      />
      <Tabs.Screen
        name="appointments"
        options={{ title: "Citas", tabBarAccessibilityLabel: "Citas", tabBarIcon: EventIcon }}
      />
      <Tabs.Screen
        name="services"
        options={{ title: "Servicios", tabBarAccessibilityLabel: "Servicios", tabBarIcon: ServicesIcon }}
      />
      <Tabs.Screen
        name="profile"
        options={{ title: "Perfil", tabBarAccessibilityLabel: "Perfil", tabBarIcon: ProfileIcon }}
      />
      {/* SDK 58 treats href:null as a redirect. Hide only the tab buttons. */}
      <Tabs.Screen name="history" options={{ tabBarButton: () => null, tabBarItemStyle: { display: 'none' } }} />
      <Tabs.Screen name="documents" options={{ tabBarButton: () => null, tabBarItemStyle: { display: 'none' } }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  icon: { width: 54, height: 31, alignItems: "center", justifyContent: "center" },
  pill: { ...StyleSheet.absoluteFill, borderRadius: 16, backgroundColor: palette.primarySoft },
});
