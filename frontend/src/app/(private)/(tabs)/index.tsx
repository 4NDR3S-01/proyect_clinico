import { useReducedMotionPreference } from "@/hooks/use-reduced-motion";
import { Icon } from "@/components/ui/icon";
import { router, useFocusEffect, type Href } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Image } from "expo-image";
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withTiming } from "react-native-reanimated";
import { useAppointmentRefresh } from '@/hooks/use-appointment-refresh';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { Button, LoadingState, Notice, Screen, StatusBadge } from "@/components/ui/patient-ui";
import { Appear } from "@/components/ui/motion";
import { elevation, font, palette, radius, statusTones, type as typography } from "@/constants/theme";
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
const greetingKicker = () => { const hour = new Date().getHours(); return hour < 12 ? "Buenos días" : hour < 19 ? "Buenas tardes" : "Buenas noches"; };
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
        <Icon name={unread ? "bell-ring-outline" : "bell-outline"} size={21} color={palette.textMuted} />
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
      <View style={styles.icon}><Icon name="calendar-check-outline" size={21} color="#1C7A7C" /></View>
      <View style={styles.flex}><Text style={styles.cardTitle}>{typeLabel(item)}</Text><Text style={styles.detail}>{scheduleLabel(item)}</Text></View>
      <Icon name="chevron-right" size={18} color={palette.primary} />
    </Pressable>
  );
  return (
    <Screen variant="tab" contentStyle={styles.content} onRefresh={() => { void reload(); void reloadInbox(); }} refreshing={loading && data !== null}>
      <View style={styles.header}>
        <Image source={require("../../../../assets/images/monograma-1024.png")} style={styles.mark} accessible={false} contentFit="contain" />
        <Text style={styles.brand}>Portal del paciente</Text>
        <NotificationButton unread={inbox?.unread} />
        <Pressable accessibilityRole="button" accessibilityLabel="Ver mi perfil" onPress={() => visit("profile")} style={[styles.headerButton, styles.avatar]}><Icon name="account-outline" size={22} color={palette.primary} /></Pressable>
      </View>
      <Appear style={styles.greeting} slide><Text style={styles.kicker}>{greetingKicker()}</Text><Text accessibilityRole="header" style={styles.greetingTitle}>{user?.name ? `Hola, ${user.name}` : "Hola"}</Text></Appear>
      <Appear style={styles.hero} slide delay={45}>
        <View style={styles.heroAccent} />
        <View style={styles.pill}><Icon name="calendar-month-outline" size={15} color={statusTones.ready.color} /><Text style={styles.pillText}>Tu próxima cita</Text></View>
        {loading && data === null ? <LoadingState label="Consultando tus citas…" /> : error ? <><Notice tone="error">{error}</Notice><Button title="Reintentar" onPress={() => void reload()} loading={loading} /></> : next ? <>
          <Text style={styles.heroTitle}>{typeLabel(next)}</Text>
          <View style={styles.meta}><Icon name="calendar-clock-outline" size={21} color={palette.textMuted} /><Text style={styles.metaText}>{scheduleLabel(next)}</Text></View>
          <StatusBadge status={next.status} />
          <Button title="Ver detalles de la cita" icon="chevron-right" onPress={() => setSelected(next)} />
        </> : <>
          <Text style={styles.heroTitle}>{pending ? "Tu solicitud está pendiente" : "Sin citas programadas"}</Text>
          <Text style={styles.detail}>{pending ? "Cuando la clínica asigne fecha y hora, podrás consultarlas aquí." : "No tienes citas próximas programadas."}</Text>
          <Button title={pending ? "Ver mi solicitud" : "Solicitar una cita"} icon="chevron-right" onPress={() => visit("appointments")} />
        </>}
      </Appear>
      <View style={styles.grid}>{actions.map((action, index) => <Appear key={action.route} style={(width < 350 || fontScale > 1.3) ? styles.fullWidth : styles.halfWidth} slide delay={75 + index * 28}><Pressable accessibilityRole="button" accessibilityLabel={action.title} accessibilityHint={action.detail} onPress={() => visit(action.route)} style={({ pressed }) => [styles.action, pressed && styles.pressed]}>
        <View style={styles.icon}><Icon name={action.icon} size={21} color="#1C7A7C" /></View>
        <View style={styles.actionTitle}><Text style={[styles.cardTitle, styles.flex]}>{action.title}</Text><Icon name="chevron-right" size={18} color={palette.textSoft} /></View>
        <Text style={styles.detail}>{action.detail}</Text>
      </Pressable></Appear>)}</View>
      <View style={styles.sectionHeader}><Text style={[styles.sectionTitle, styles.flex]}>Próximos recordatorios</Text><Pressable accessibilityRole="button" accessibilityLabel="Ver todos los recordatorios" onPress={() => setShowReminders(true)} style={styles.allButton}><Text style={styles.link}>Ver todos</Text><Icon name="chevron-right" size={16} color={palette.primary} /></Pressable></View>
      {available && next ? reminder(next) : <View style={styles.reminder}><Icon name="calendar-blank-outline" size={22} color={palette.primary} /><Text style={[styles.detail, styles.flex]}>{loading ? "Consultando tus citas…" : error ? "Los recordatorios no están disponibles. Reintenta la consulta." : "No tienes citas próximas para recordar."}</Text></View>}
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
  // .admin-brand-mark de la web.
  mark: { width: 40, height: 40, borderRadius: radius.lg, backgroundColor: palette.brandDark },
  brand: { flex: 1, paddingLeft: 4, fontSize: 15, letterSpacing: -0.15, color: palette.navy, ...font.bold },
  headerButton: { width: 44, height: 44, borderRadius: radius.md, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: palette.border, backgroundColor: palette.surface },
  counter: { minWidth: 17, height: 17, paddingHorizontal: 3, borderRadius: 9, backgroundColor: palette.primary, alignItems: "center", justifyContent: "center", position: "absolute", right: -7, top: -5, borderWidth: 1, borderColor: palette.surface },
  counterText: { color: palette.white, fontSize: 10, lineHeight: 13, ...font.bold },
  avatar: { borderRadius: radius.round, backgroundColor: palette.primarySoft, borderColor: palette.tealSoft },
  greeting: { gap: 4, paddingTop: 4 },
  kicker: { color: palette.primary, ...typography.kicker },
  greetingTitle: { fontSize: 28, lineHeight: 34, letterSpacing: -0.9, color: palette.navy, ...font.heavy },
  // Tarjeta destacada: .admin-surface con la barra de acento de .dashboard-metric.
  hero: { padding: 20, paddingLeft: 23, gap: 12, borderRadius: radius.panel, borderWidth: 1, borderColor: palette.border, backgroundColor: palette.surface, overflow: "hidden", ...elevation },
  heroAccent: { position: "absolute", left: 0, top: 16, bottom: 16, width: 3, borderTopRightRadius: 3, borderBottomRightRadius: 3, backgroundColor: palette.primaryBright },
  pill: { alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: 5, paddingHorizontal: 10, borderRadius: radius.round, borderWidth: 1, borderColor: statusTones.ready.borderColor, backgroundColor: statusTones.ready.backgroundColor },
  pillText: { color: statusTones.ready.color, fontSize: 12, letterSpacing: 0.24, ...font.bold },
  heroTitle: { color: palette.navy, fontSize: 22, lineHeight: 28, letterSpacing: -0.5, ...font.heavy },
  meta: { flexDirection: "row", alignItems: "center", gap: 9 },
  metaText: { flexShrink: 1, color: palette.navySoft, fontSize: 15, lineHeight: 22, ...font.medium },
  grid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 12 },
  halfWidth: { width: "48.5%" },
  action: { flexGrow: 1, padding: 16, gap: 6, minHeight: 124, borderRadius: radius.xl, borderWidth: 1, borderColor: palette.border, backgroundColor: palette.surface, ...elevation },
  fullWidth: { width: "100%" },
  pressed: { borderColor: "#A5DFE0", backgroundColor: "#F2FDFD" },
  icon: { width: 40, height: 40, borderRadius: 12, backgroundColor: "#D3F7F8", alignItems: "center", justifyContent: "center", marginBottom: 4 },
  actionTitle: { flexDirection: "row", alignItems: "center", gap: 3 },
  cardTitle: { color: palette.navy, fontSize: 16, lineHeight: 22, letterSpacing: -0.3, ...font.bold },
  detail: { color: palette.textMuted, fontSize: 14, lineHeight: 21, ...font.regular },
  sectionHeader: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 2, flexWrap: "wrap" },
  sectionTitle: { fontSize: 18, lineHeight: 24, letterSpacing: -0.3, color: palette.navy, ...font.bold },
  allButton: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: 2 },
  link: { color: palette.primary, fontSize: 14, ...font.semibold },
  reminder: { flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: palette.surface, borderWidth: 1, borderColor: palette.border, borderRadius: radius.xl, padding: 16 },
  backdrop: { flex: 1, backgroundColor: palette.scrim, justifyContent: "center", alignItems: "center", padding: 24 },
  modal: { width: "100%", maxWidth: 520, maxHeight: "85%", borderRadius: 22, backgroundColor: palette.surface, overflow: "hidden" },
  modalContent: { padding: 24, gap: 18 },
});
