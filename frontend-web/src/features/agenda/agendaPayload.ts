import type { AgendaEntry, AgendaSlot, AgendaUpdatePayload } from './agendaService'

// Etapa 7.1 · backend 3a383c2: PUT /agenda/{id} trata como «cambio de horario» la mera PRESENCIA de fecha u horas
// (array_key_exists) y entonces aplica el horario de atención. Para no bloquear la edición de la descripción de
// citas pasadas, el horario solo se envía cuando realmente cambia (y entonces completo).
export function slotChanged(entry: Pick<AgendaEntry, 'fecha' | 'hora_inicio' | 'hora_fin'>, slot: AgendaSlot): boolean {
  return slot.fecha !== (entry.fecha?.slice(0, 10) ?? '') || slot.hora_inicio !== (entry.hora_inicio?.slice(0, 5) ?? '') || slot.hora_fin !== (entry.hora_fin?.slice(0, 5) ?? '')
}

export function agendaUpdatePayload(entry: Pick<AgendaEntry, 'fecha' | 'hora_inicio' | 'hora_fin'>, values: AgendaSlot & { descripcion?: string | null; servicio_id?: string | null }): AgendaUpdatePayload {
  const { fecha, hora_inicio, hora_fin, ...rest } = values
  return { ...(slotChanged(entry, { fecha, hora_inicio, hora_fin }) ? { fecha, hora_inicio, hora_fin } : {}), ...rest }
}
