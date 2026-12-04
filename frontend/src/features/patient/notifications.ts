import { apiRequest } from '@/api/client';
import { asArray, asOptionalString, asRecord, asString, parseEnvelope } from '@/validation/primitives';

export type PatientNotification = {
  id: string;
  title: string;
  message: string;
  createdAt: string;
  readAt: string | null;
};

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

export async function getPatientNotifications() {
  const response = asRecord(await apiRequest('/paciente/notificaciones'), 'Las notificaciones');
  const unread = response.no_leidas;
  if (typeof unread !== 'number' || !Number.isSafeInteger(unread) || unread < 0) {
    throw new Error('El total de notificaciones sin leer no es válido.');
  }
  return { items: asArray(response, 'data').map(parseNotification), unread };
}

export async function markPatientNotificationRead(id: string) {
  const response = await apiRequest(`/paciente/notificaciones/${encodeURIComponent(id)}/leida`, { method: 'PUT' });
  const notification = parseEnvelope(response, parseNotification);
  if (notification.id !== id || !notification.readAt) {
    throw new Error('El servidor no confirmó la lectura de esta notificación.');
  }
  return notification;
}
