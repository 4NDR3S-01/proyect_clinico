import { useClinicalQuery } from '../../services/clinicalQuery'
import { formatCurrency } from '../../utils/displayFormat'
import { getActiveServices, type ConsultingService } from '../catalog/catalogService'
import { formatDuration } from './agendaDisplay'


const optionLabel = (service: ConsultingService) => [
  service.nombre,
  service.precio !== null ? formatCurrency(service.precio) : null,
  service.duracion_minutos ? formatDuration(service.duracion_minutos) : null,
].filter(Boolean).join(' · ')

/**
 * Selector del catálogo de servicios. Al elegir uno, el formulario rellena solo la duración, la actividad y el
 * precio. Si el catálogo no carga o está vacío no se muestra nada: el formulario sigue funcionando a mano.
 */
export function ServiceSelect({ value, onChange, disabled = false, label = 'Servicio', className = '' }: {
  value: string; onChange: (id: string, service: ConsultingService | null) => void
  disabled?: boolean; label?: string; className?: string
}) {
  const query = useClinicalQuery(['catalog', 'active'], getActiveServices, { staleTime: 5 * 60_000 })
  const services = query.data ?? []
  if (!services.length) return null
  return <label className={`text-sm font-medium text-ink-950 ${className}`}>{label} <span className="admin-muted font-normal">(opcional)</span>
    <select className="admin-input mt-1 w-full text-sm" disabled={disabled} onChange={(event) => onChange(event.target.value, services.find((service) => service.id === event.target.value) ?? null)} value={services.some((service) => service.id === value) ? value : ''}>
      <option value="">Sin servicio del catálogo</option>
      {services.map((service) => <option key={service.id} value={service.id}>{optionLabel(service)}</option>)}
    </select>
  </label>
}
