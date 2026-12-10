import { apiRequest } from '@/api/client';
import { getPatientNotifications, markPatientNotificationRead } from '../notifications';

jest.mock('@/api/client', () => ({ apiRequest: jest.fn() }));

const entry = {
  id: 'f50bf9ab-792c-474d-91ab-2f30ba85d8d0',
  titulo: 'Cita programada',
  mensaje: 'El consultorio confirmó tu cita.',
  created_at: '2026-12-04T12:00:00Z',
  leida_en: null,
};

test('reads the inbox and total unread count from the patient endpoint', async () => {
  jest.mocked(apiRequest).mockResolvedValueOnce({ data: [entry], no_leidas: 55 });
  await expect(getPatientNotifications()).resolves.toEqual({
    items: [{ id: entry.id, title: entry.titulo, message: entry.mensaje, createdAt: entry.created_at, readAt: null }],
    unread: 55,
  });
  expect(apiRequest).toHaveBeenCalledWith('/paciente/notificaciones');
});

test('marks only the requested notification as read and uses the server timestamp', async () => {
  const readAt = '2026-12-04T12:31:00Z';
  jest.mocked(apiRequest).mockResolvedValueOnce({ data: { ...entry, leida_en: readAt } });
  await expect(markPatientNotificationRead(entry.id)).resolves.toMatchObject({ id: entry.id, readAt });
  expect(apiRequest).toHaveBeenLastCalledWith(`/paciente/notificaciones/${entry.id}/leida`, { method: 'PUT' });
});
