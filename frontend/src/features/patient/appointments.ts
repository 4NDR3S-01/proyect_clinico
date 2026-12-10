import { apiRequest } from "@/api/client";
import { clinicAppointmentStart } from './appointment-display';
import { publishAppointments } from './appointment-events';
import { registerSessionCleanup } from '../auth/session-cleanup';
import {
  asArray,
  asOptionalString,
  asRecord,
  asString,
  parseEnvelope,
} from "@/validation/primitives";

let revision = 0;
let pending: Promise<Appointment[]> | undefined;
const invalidate = () => {
  revision += 1;
  pending = undefined;
};
registerSessionCleanup(invalidate);
const changed = (appointmentId?: string) => {
  invalidate();
  publishAppointments({ type: 'changed', appointmentId });
};

export type Appointment = {
  id: string;
  patientId: string;
  date: string | null;
  startTime: string | null;
  endTime: string | null;
  type: string;
  description: string | null;
  status: string;
  createdAt: string;
  updatedAt: string;
};

const parseAppointment = (value: unknown): Appointment => {
  const r = asRecord(value, "La cita");
  return {
    id: asString(r, "id"),
    patientId: asString(r, "paciente_id"),
    date: asOptionalString(r, "fecha"),
    startTime: asOptionalString(r, "hora_inicio"),
    endTime: asOptionalString(r, "hora_fin"),
    type: asString(r, "tipo"),
    description: asOptionalString(r, "descripcion"),
    status: asString(r, "estado"),
    createdAt: asString(r, "created_at"),
    updatedAt: asString(r, "updated_at"),
  };
};

export const parseAppointments = (value: unknown): Appointment[] =>
  parseEnvelope(value, (data) =>
    asArray({ data }, "data").map(parseAppointment),
  );
export const getAppointments = () => {
  if (pending) return pending;
  const scope = revision;
  const request = apiRequest("/agenda/mis-citas").then(response => {
    if (scope !== revision) throw new Error('La consulta de citas quedó obsoleta. Actualiza el listado.');
    const items = parseAppointments(response);
    publishAppointments({ type: 'loaded', items });
    return items;
  }).finally(() => {
    if (pending === request) pending = undefined;
  });
  pending = request;
  return request;
};
const messageOf = (value: unknown): string =>
  asString(asRecord(value, "La respuesta del servidor"), "message");
export const cancelAppointment = async (id: string): Promise<string> => {
  const message = messageOf(
    await apiRequest(`/agenda/mis-citas/${encodeURIComponent(id)}/cancelar`, {
      method: "PUT",
    }),
  );
  changed(id);
  return message;
};
const cancellationWindowMs = 24 * 60 * 60 * 1000;

export const canChangeAppointment = (item: Appointment, now = new Date()) => {
  if (item.status !== "pendiente" && item.status !== "programada")
    return false;
  if (!item.date && !item.startTime) return item.status === "pendiente";
  const start = clinicAppointmentStart(item.date, item.startTime);
  if (!start) return false;
  const remaining = start.getTime() - now.getTime();
  return item.status === "programada" ? remaining >= cancellationWindowMs : remaining > 0;
};
export const requestAppointment = async (): Promise<string> => {
  const r = asRecord(
    await apiRequest("/agenda/solicitar-cita", { method: "POST" }),
    "La respuesta del servidor",
  );
  const message = asString(r, "message");
  changed();
  return message;
};
