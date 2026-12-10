import { ChevronRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { ProtectedPhoto } from '../auth/ProtectedPhoto'
import { missingDataLabel, missingPatientData, patientInitials } from './patientDisplay'
import type { Patient } from './patientService'

/**
 * Celda con la etiqueta en el mismo texto («Cédula: 0912…»): visible en móvil y solo para lectores de pantalla en
 * escritorio, donde la columna ya la nombra y se muestra únicamente el valor (oculto a la tecnología de apoyo).
 */
function cell(label: string, value: string | null) {
  const text = value ?? 'No registrado'
  return <span className={value ? 'patients-cell' : 'patients-cell patients-cell-empty'}><span className="patients-cell-full">{label}: {text}</span><span aria-hidden="true" className="patients-cell-value">{text}</span></span>
}

/**
 * Directorio de pacientes: una sola estructura que se ve como tabla en escritorio y como tarjetas en móvil.
 * Cada fila es un único enlace al expediente; las etiquetas de columna quedan disponibles para lectores de pantalla.
 */
export function PatientDirectoryList({ patients, highlightId }: { patients: readonly Patient[]; highlightId?: string | null }) {
  return (
    <>
      <div aria-hidden="true" className="patients-columns"><span>Paciente</span><span>Código</span><span>Cédula</span><span>Teléfono</span><span/></div>
      <ul aria-label="Pacientes registrados" className="patients-list">
        {patients.map((patient) => {
          const missing = missingPatientData(patient)
          return (
            <li key={patient.id}>
              <Link className={patient.id === highlightId ? 'patients-row patients-row-new' : 'patients-row'} to={`/pacientes/${encodeURIComponent(patient.id)}/historial`}>
                <span className="patients-cell-main">
                  <ProtectedPhoto className="patients-avatar" deferUntilVisible fallbackText={patientInitials(patient.nombres)} name={patient.nombres} photoUrl={patient.foto_perfil_url}/>
                  <span className="patients-name">{patient.nombres}</span>
                  {missing.length ? <span className="patients-flag" title={`Datos incompletos: ${missingDataLabel(missing).toLocaleLowerCase('es')}`}><span className="sr-only">Datos incompletos ({missingDataLabel(missing).toLocaleLowerCase('es')})</span></span> : null}
                </span>
                {cell('Código', patient.codigo_paciente)}
                {cell('Cédula', patient.cedula)}
                {cell('Teléfono', patient.telefono?.trim() ? patient.telefono : null)}
                <ChevronRight aria-hidden="true" className="patients-row-icon" size={18}/>
              </Link>
            </li>
          )
        })}
      </ul>
    </>
  )
}
