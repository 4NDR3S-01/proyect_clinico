import { router, useFocusEffect } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { StyleSheet, Text } from "react-native";
import { apiErrorMessage } from "@/api/errors";
import { AppHeader, Button, Card, EmptyState, LoadingState, Notice, Screen } from "@/components/ui/patient-ui";
import { palette, type as typography } from "@/constants/theme";
import { getPatientNotifications, markPatientNotificationRead } from "@/features/patient/notifications";
import { useRemote } from "@/hooks/use-remote";

const dateFormat = new Intl.DateTimeFormat("es-EC", {
  dateStyle: "medium", timeStyle: "short", timeZone: "America/Guayaquil",
});

export default function Notifications() {
  const { data, loading, error, reload } = useRemote(getPatientNotifications);
  const firstFocus = useRef(true);
  const mutation = useRef<string | null>(null);
  const [marking, setMarking] = useState<string | null>(null);
  const [confirmedIds, setConfirmedIds] = useState<ReadonlySet<string>>(() => new Set());
  const [mutationError, setMutationError] = useState("");

  useFocusEffect(useCallback(() => {
    if (firstFocus.current) firstFocus.current = false;
    else void reload();
  }, [reload]));

  const markRead = async (id: string) => {
    if (mutation.current || confirmedIds.has(id)) return;
    mutation.current = id;
    setMarking(id);
    setMutationError("");
    try {
      await markPatientNotificationRead(id);
      setConfirmedIds(previous => new Set(previous).add(id));
      const result = await reload(true);
      if (result.ok) setConfirmedIds(new Set());
    } catch (reason) {
      setMutationError(apiErrorMessage(reason, "No se pudo marcar el aviso como leído."));
    } finally {
      mutation.current = null;
      setMarking(null);
    }
  };

  const unread = Math.max(0, (data?.unread ?? 0) -
    (data?.items.filter(item => !item.readAt && confirmedIds.has(item.id)).length ?? 0));

  return (
    <Screen variant="tab" onRefresh={() => void reload()} refreshing={loading && data !== null}>
      <AppHeader title="Notificaciones" subtitle="Avisos del consultorio sobre tus citas." onBack={() => router.back()} />
      {error || mutationError ? <Notice tone="error">{mutationError || error}</Notice> : null}
      {data ? (
        <>
          <Text accessibilityLiveRegion="polite" style={styles.summary}>{unread === 1 ? "1 aviso sin leer" : `${unread} avisos sin leer`}</Text>
          {data.items.length ? data.items.map(item => {
            const read = Boolean(item.readAt) || confirmedIds.has(item.id);
            const date = new Date(item.createdAt);
            return (
              <Card key={item.id}>
                <Text accessibilityRole="header" style={styles.title}>{item.title}</Text>
                <Text style={styles.body}>{item.message}</Text>
                {!Number.isNaN(date.getTime()) ? <Text style={styles.metadata}>{dateFormat.format(date)}</Text> : null}
                {read ? <Text style={styles.metadata}>Leída</Text> : (
                  <Button title="Marcar como leída" icon="check" variant="ghost" loading={marking === item.id} disabled={marking !== null} onPress={() => void markRead(item.id)} />
                )}
              </Card>
            );
          }) : <EmptyState icon="bell-outline" title="Aún no tienes avisos" detail="Aquí aparecerán las actualizaciones de tus citas." />}
        </>
      ) : loading ? <LoadingState label="Consultando tus avisos…" /> : null}
      {error ? <Button title="Reintentar" icon="refresh" variant="ghost" onPress={() => void reload()} /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  summary: { color: palette.primary, ...typography.label },
  title: { color: palette.navy, ...typography.label },
  body: { color: palette.text, ...typography.body },
  metadata: { color: palette.textMuted, ...typography.caption },
});
