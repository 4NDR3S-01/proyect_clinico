import { ExternalLink } from 'lucide-react'
import { Link, useInRouterContext } from 'react-router-dom'

/**
 * Acceso directo al expediente desde registros relacionados (citas, actividades). Solo navega: los permisos
 * los aplica la ruta `/pacientes/:id`, disponible para doctora y asistente. Sin router (pruebas aisladas)
 * no se muestra, porque no hay a dónde navegar.
 */
export function PatientRecordLink({ patientId, name, className = '' }: { patientId: string | null | undefined; name: string; className?: string }) {
  const inRouter = useInRouterContext()
  if (!patientId || !inRouter) return null
  return <Link aria-label={`Abrir expediente de ${name}`} className={`patient-record-link ${className}`.trim()} to={`/pacientes/${encodeURIComponent(patientId)}`}><ExternalLink aria-hidden="true" size={14}/>Expediente</Link>
}
