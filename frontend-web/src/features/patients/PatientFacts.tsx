import type { PatientProfile } from './patientService'
import './patients.css'

function formatBirthDate(value: string | null): string {
  if (value === null) return 'No registrada'
  const datePart = value.slice(0, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(datePart)) return value
  const date = new Date(`${datePart}T00:00:00Z`)
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== datePart) return value
  return new Intl.DateTimeFormat('es-EC', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(date)
}

const fact = (label: string, value: string, empty = false) => <div className="patients-fact"><dt className="patients-fact-label">{label}</dt><dd className={empty ? 'patients-fact-value patients-fact-empty' : 'patients-fact-value'}>{value}</dd></div>

/**
 * Datos generales del paciente. `contact` muestra solo lo que no está ya en el encabezado del expediente
 * (código, nombre y cédula se ven siempre arriba).
 */
export function PatientFacts({ patient, fields = 'all' }: { patient: PatientProfile; fields?: 'all' | 'contact' }) {
  return (
    <dl className={fields === 'contact' ? 'patients-facts patients-facts-stacked' : 'patients-facts'}>
      {fields === 'all' ? <>
        {fact('Código de paciente', patient.codigo_paciente)}
        {fact('Nombres', patient.nombres)}
        {fact('Cédula', patient.cedula)}
      </> : null}
      {fact('Teléfono', patient.telefono ?? 'No registrado', patient.telefono === null)}
      {fact('Dirección', patient.direccion ?? 'No registrada', patient.direccion === null)}
      {fact('Fecha de nacimiento', formatBirthDate(patient.fecha_nacimiento), patient.fecha_nacimiento === null)}
    </dl>
  )
}
