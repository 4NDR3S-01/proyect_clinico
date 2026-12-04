import { apiRequest } from '@/api/client';
import { asArray, asOptionalString, asRecord, asString, parseEnvelope } from '@/validation/primitives';
import { registerSessionCleanup } from '../auth/session-cleanup';

export type PatientNotification = {
  id: string;
  title: string;
  message: string;
  createdAt: string;
  readAt: string | null;
};
type Inbox = { items: PatientNotification[]; unread: number };
let pendingInbox: Promise<Inbox> | undefined;
const invalidateInbox = () => { pendingInbox = undefined; };
registerSessionCleanup(invalidateInbox);

function parseNotification(value: unknown): PatientNotification {
  const notification = asRecord(value, 'La notificación');
  return {
    id: asString(notification, 'id'),
    title: asString(notification, 'titulo'),
    message: asString(notification, 'mensaje'),
    createdAt: asString(notification, 'created_at'),
    readAt: asOptionalString(notification, 'leida_en'),
  };
}

export function getPatientNotifications(): Promise<Inbox> {
  if (pendingInbox) return pendingInbox;
  const request = apiRequest('/paciente/notificaciones').then(value => {
    const response = asRecord(value, 'Las notificaciones');
    const unread = response.no_leidas;
    if (typeof unread !== 'number' || !Number.isSafeInteger(unread) || unread < 0) {
      throw new Error('El total de notificaciones sin leer no es válido.');
    }
    return { items: asArray(response, 'data').map(parseNotification), unread };
  }).finally(() => {
    if (pendingInbox === request) invalidateInbox();
  });
  pendingInbox = request;
  return request;
}

export async function markPatientNotificationRead(id: string) {
  const response = await apiRequest(`/paciente/notificaciones/${encodeURIComponent(id)}/leida`, { method: 'PUT' });
  const notification = parseEnvelope(response, parseNotification);
  if (notification.id !== id || !notification.readAt) {
    throw new Error('El servidor no confirmó la lectura de esta notificación.');
  }
  invalidateInbox();
  return notification;
}
