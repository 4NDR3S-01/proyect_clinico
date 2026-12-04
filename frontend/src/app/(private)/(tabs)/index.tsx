import { useReducedMotionPreference } from "@/hooks/use-reduced-motion";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { router, useFocusEffect, type Href } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Image } from "expo-image";
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withTiming } from "react-native-reanimated";
import { useAppointmentRefresh } from '@/hooks/use-appointment-refresh';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { Button, LoadingState, Notice, Screen, StatusBadge } from "@/components/ui/patient-ui";
import { Appear } from "@/components/ui/motion";
import { elevation, palette } from "@/constants/theme";
import { useAuth } from "@/features/auth/auth-context";
import { getAppointments, type Appointment } from "@/features/patient/appointments";
import { formatScheduledAppointment } from "@/features/patient/appointment-display";
import { appointmentStart } from "@/features/patient/reminder-plan";
import { useRemote } from "@/hooks/use-remote";
import { getPatientNotifications } from "@/features/patient/notifications";

const actions = [
  { title: "Agendar cita", detail: "Solicita tu próxima cita", icon: "calendar-plus", route: "appointments" },
  { title: "Historial", detail: "Consulta tu información clínica", icon: "file-document-plus-outline", route: "history" },
  { title: "Servicios", detail: "Consulta el catálogo", icon: "tooth-outline", route: "services" },
  { title: "Mis archivos", detail: "Radiografías y documentos", icon: "folder-outline", route: "documents" },
] as const;
const visit = (route: string) => router.push(`/(private)/(tabs)/${route}` as Href);
const typeLabel = (item: Appointment) => item.type === "cita_medica" ? "Cita médica" : item.type.replaceAll("_", " ");
const scheduleLabel = (item: Appointment) => formatScheduledAppointment(item.date?.slice(0, 10) ?? null, item.startTime) ?? "Horario por confirmar";

function NotificationButton({ unread }: { unread: number | undefined }) {
  const reduced = useReducedMotionPreference();
  const previous = useRef<number | undefined>(undefined);
  const pulse = useSharedValue(1);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: pulse.get() }] }));
  useEffect(() => {
    if (!reduced && unread !== undefined && previous.current !== undefined && previous.current !== unread) {
      pulse.set(withSequence(withTiming(1.14, { duration: 95 }), withTiming(1, { duration: 155 })));
    }
    if (reduced) pulse.set(1);
    previous.current = unread;
  }, [pulse, reduced, unread]);
  const label = unread ? `Ver notificaciones, ${unread} ${unread === 1 ? "aviso sin leer" : "avisos sin leer"}` : "Ver notificaciones";
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={() => router.push("/(private)/notifications")} style={styles.headerButton}>
      <Animated.View style={style} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        <MaterialCommunityIcons name={unread ? "bell-ring-outline" : "bell-outline"} size={24} color={palette.navy} />
        {unread ? <View style={styles.counter}><Text style={styles.counterText}>{unread > 99 ? "99+" : unread}</Text></View> : null}
      </Animated.View>
    </Pressable>
  );
}

export default function Home() {
  const reducedMotion = useReducedMotionPreference();
  const { user } = useAuth();
  const { width, fontScale } = useWindowDimensions();
  const { data, loading, error, reload } = useRemote(getAppointments);
  const { data: inbox, reload: reloadInbox } = useRemote(getPatientNotifications);
  const firstFocus = useRef(true);
  const [selected, setSelected] = useState<Appointment | null>(null);
  const [showReminders, setShowReminders] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  useFocusEffect(useCallback(() => {
    if (firstFocus.current) firstFocus.current = false;
    else void reloadInbox();
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, [reloadInbox]));
  useAppointmentRefresh(reload);
  const scheduled = useMemo(() => (data ?? [])
    .filter(item => item.status.toLowerCase() === "programada")
    .map(item => ({ item, start: appointmentStart(item)?.getTime() ?? 0 }))
    .sort((a, b) => a.start - b.start), [data]);
  const upcoming = scheduled.filter(({ start }) => start > now).map(({ item }) => item);
  const next = upcoming[0];
  const pending = data?.some((item) => item.status.toLowerCase() === "pendiente");
  const available = data !== null && !error;
  const reminder = (item: Appointment) => (
    <Pressable key={item.id} accessibilityRole="button" accessibilityLabel={`Ver cita: ${scheduleLabel(item)}`} onPress={() => { setShowReminders(false); setSelected(item); }} style={styles.reminder}>
      <View style={styles.icon}><MaterialCommunityIcons name="calendar-check-outline" size={27} color={palette.primary} /></View>
      <View style={styles.flex}><Text style={styles.cardTitle}>{typeLabel(item)}</Text><Text style={styles.detail}>{scheduleLabel(item)}</Text></View>
      <MaterialCommunityIcons name="chevron-right" size={23} color={palette.primary} />
    </Pressable>
  );
  return (
    <Screen variant="tab" contentStyle={styles.content} onRefresh={() => { void reload(); void reloadInbox(); }} refreshing={loading && data !== null}>
      <View style={styles.header}>
        <Image source={require("../../../../assets/images/monograma-1024.png")} style={styles.mark} accessible={false} contentFit="contain" />
        <Text style={styles.brand}>Portal del paciente</Text>
        <NotificationButton unread={inbox?.unread} />
        <Pressable accessibilityRole="button" accessibilityLabel="Ver mi perfil" onPress={() => visit("profile")} style={[styles.headerButton, styles.avatar]}><MaterialCommunityIcons name="account-outline" size={28} color={palette.navy} /></Pressable>
      </View>
      <Appear style={styles.greeting} slide><Text accessibilityRole="header" style={styles.greetingTitle}>{user?.name ? `Hola, ${user.name}` : "Hola"}</Text></Appear>
      <Appear style={styles.hero} slide delay={45}>
        <View style={styles.pill}><MaterialCommunityIcons name="calendar-month-outline" size={20} color={palette.primary} /><Text style={styles.pillText}>Tu próxima cita</Text></View>
        {loading && data === null ? <LoadingState label="Consultando tus citas…" /> : error ? <><Notice tone="error">{error}</Notice><Button title="Reintentar" onPress={() => void reload()} loading={loading} /></> : next ? <>
          <Text style={styles.heroTitle}>{typeLabel(next)}</Text>
          <View style={styles.meta}><MaterialCommunityIcons name="calendar-clock-outline" size={21} color={palette.textMuted} /><Text style={styles.metaText}>{scheduleLabel(next)}</Text></View>
          <StatusBadge status={next.status} />
          <Button title="Ver detalles de la cita" icon="chevron-right" onPress={() => setSelected(next)} />
        </> : <>
          <Text style={styles.heroTitle}>{pending ? "Tu solicitud está pendiente" : "Sin citas programadas"}</Text>
          <Text style={styles.detail}>{pending ? "Cuando la clínica asigne fecha y hora, podrás consultarlas aquí." : "No tienes citas próximas programadas."}</Text>
          <Button title={pending ? "Ver mi solicitud" : "Solicitar una cita"} icon="chevron-right" onPress={() => visit("appointments")} />
        </>}
      </Appear>
      <View style={styles.grid}>{actions.map((action, index) => <Appear key={action.route} style={(width < 350 || fontScale > 1.3) ? styles.fullWidth : styles.halfWidth} slide delay={75 + index * 28}><Pressable accessibilityRole="button" accessibilityLabel={action.title} accessibilityHint={action.detail} onPress={() => visit(action.route)} style={({ pressed }) => [styles.action, pressed && styles.pressed]}>
        <View style={styles.icon}><MaterialCommunityIcons name={action.icon} size={29} color={palette.primary} /></View>
        <View style={styles.actionTitle}><Text style={[styles.cardTitle, styles.flex]}>{action.title}</Text><MaterialCommunityIcons name="chevron-right" size={23} color={palette.textSoft} /></View>
        <Text style={styles.detail}>{action.detail}</Text>
      </Pressable></Appear>)}</View>
      <View style={styles.sectionHeader}><Text style={[styles.sectionTitle, styles.flex]}>Próximos recordatorios</Text><Pressable accessibilityRole="button" accessibilityLabel="Ver todos los recordatorios" onPress={() => setShowReminders(true)} style={styles.allButton}><Text style={styles.link}>Ver todos</Text><MaterialCommunityIcons name="chevron-right" size={20} color={palette.primary} /></Pressable></View>
      {available && next ? reminder(next) : <View style={styles.reminder}><MaterialCommunityIcons name="calendar-blank-outline" size={28} color={palette.primary} /><Text style={[styles.detail, styles.flex]}>{loading ? "Consultando tus citas…" : error ? "Los recordatorios no están disponibles. Reintenta la consulta." : "No tienes citas próximas para recordar."}</Text></View>}
      <Modal visible={Boolean(selected) || showReminders} transparent animationType={reducedMotion ? "none" : "fade"} onRequestClose={() => { setSelected(null); setShowReminders(false); }}>
        <View style={styles.backdrop}><View accessibilityViewIsModal style={styles.modal}><ScrollView contentContainerStyle={styles.modalContent}>
          <Text style={styles.sectionTitle}>{selected ? "Detalles de tu cita" : "Recordatorios de citas"}</Text>
          {selected ? <><Text style={styles.heroTitle}>{typeLabel(selected)}</Text><Text style={styles.metaText}>{scheduleLabel(selected)}</Text><StatusBadge status={selected.status} />{selected.description ? <Text style={styles.detail}>{selected.description}</Text> : null}</> : <><Text style={styles.detail}>Tus próximas citas programadas.</Text>{available ? upcoming.length ? upcoming.map(reminder) : <Text style={styles.detail}>No tienes citas próximas para recordar.</Text> : <Text style={styles.detail}>{loading ? "Consultando tus citas…" : "No se pudieron consultar tus citas."}</Text>}</>}
          <Button title="Cerrar" variant="secondary" onPress={() => { setSelected(null); setShowReminders(false); }} />
        </ScrollView></View></View>
      </Modal>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { maxWidth: 780, width: "100%", alignSelf: "center", gap: 20, paddingTop: 16 },
  flex: { flex: 1 },
  header: { flexDirection: "row", alignItems: "center", gap: 8 },
  mark: { width: 38, height: 38, borderRadius: 10, backgroundColor: palette.navy },
  brand: { flex: 1, paddingLeft: 3, fontSize: 15, fontWeight: "700", color: palette.navy },
  headerButton: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  counter: { minWidth: 17, height: 17, paddingHorizontal: 3, borderRadius: 9, backgroundColor: palette.primary, alignItems: "center", justifyContent: "center", position: "absolute", right: -7, top: -5, borderWidth: 1, borderColor: palette.canvas },
  counterText: { color: palette.white, fontSize: 10, lineHeight: 13, fontWeight: "700" },
  avatar: { borderRadius: 24, backgroundColor: "#DFEFFF" },
  greeting: { gap: 5, paddingVertical: 6 },
  greetingTitle: { fontSize: 28, lineHeight: 35, fontWeight: "800", color: palette.navy },
  hero: { padding: 18, gap: 12, borderRadius: 22, borderWidth: 1, borderColor: "#D1E3F3", backgroundColor: "#EFF6FC" },
  pill: { alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 8, paddingHorizontal: 12, borderRadius: 30, backgroundColor: "#DDEEFF" },
  pillText: { color: "#125391", fontSize: 14, fontWeight: "600" },
  heroTitle: { color: palette.navy, fontSize: 24, lineHeight: 31, fontWeight: "700" },
  meta: { flexDirection: "row", alignItems: "center", gap: 9 },
  metaText: { flexShrink: 1, color: palette.navySoft, fontSize: 16, lineHeight: 24 },
  grid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 12 },
  halfWidth: { width: "48.5%" },
  action: { flexGrow: 1, padding: 12, gap: 5, minHeight: 117, borderRadius: 16, borderWidth: 1, borderColor: palette.border, backgroundColor: palette.surface, ...elevation },
  fullWidth: { width: "100%" },
  pressed: { opacity: 0.7 },
  icon: { width: 40, height: 38, borderRadius: 13, backgroundColor: palette.primarySoft, alignItems: "center", justifyContent: "center", marginBottom: 3 },
  actionTitle: { flexDirection: "row", alignItems: "center", gap: 3 },
  cardTitle: { color: palette.navy, fontSize: 18, lineHeight: 24, fontWeight: "700" },
  detail: { color: palette.textMuted, fontSize: 14, lineHeight: 21 },
  sectionHeader: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 2, flexWrap: "wrap" },
  sectionTitle: { fontSize: 20, lineHeight: 27, fontWeight: "700", color: palette.navy },
  allButton: { minHeight: 44, flexDirection: "row", alignItems: "center" },
  link: { color: palette.primary, fontSize: 14, fontWeight: "600" },
  reminder: { flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: "#EAF5FF", borderRadius: 18, padding: 16 },
  backdrop: { flex: 1, backgroundColor: palette.scrim, justifyContent: "center", alignItems: "center", padding: 24 },
  modal: { width: "100%", maxWidth: 520, maxHeight: "85%", borderRadius: 24, backgroundColor: palette.surface, overflow: "hidden" },
  modalContent: { padding: 24, gap: 18 },
});
