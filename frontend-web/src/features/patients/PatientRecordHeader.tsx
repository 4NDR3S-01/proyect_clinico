import { ClipboardList, Images, LayoutList, Pencil, Printer, Stethoscope } from 'lucide-react'
import type { Ref } from 'react'
import { NavLink } from 'react-router-dom'
import { Button } from '../../components/ui/Button'
import { buttonClassName } from '../../components/ui/buttonStyles'
import { StatusBadge } from '../../components/ui/StatusBadge'
import { ProtectedPhoto } from '../auth/ProtectedPhoto'
import { ageFromBirthDate, missingDataLabel, missingPatientData, patientInitials } from './patientDisplay'
import type { Patient } from './patientService'

const sections = [
  { path: 'historial', label: 'Historial clínico', icon: ClipboardList },
  { path: 'diagnosticos', label: 'Diagnósticos', icon: Stethoscope },
  { path: 'radiografias', label: 'Evidencias clínicas', icon: Images },
] as const

type PatientRecordHeaderProps = { patient: Patient; canEdit: boolean; onEdit: () => void; editRef: Ref<HTMLButtonElement> }

/** Encabezado compacto del expediente: identidad, datos clave, acción autorizada y secciones. */
export function PatientRecordHeader({ patient, canEdit, onEdit, editRef }: PatientRecordHeaderProps) {
  const age = ageFromBirthDate(patient.fecha_nacimiento)
  const missing = missingPatientData(patient)
  return (
    <section aria-label="Resumen del paciente" className="admin-surface patients-record">
      <div className="patients-record-head">
        <ProtectedPhoto className="patients-record-avatar" fallbackText={patientInitials(patient.nombres)} name={patient.nombres} photoUrl={patient.foto_perfil_url}/>
        <div className="patients-record-identity">
          <p className="admin-kicker">Expediente clínico</p>
          <h1 className="patients-record-name">{patient.nombres}</h1>
          <ul aria-label="Datos clave" className="patients-record-meta">
            <li>Código {patient.codigo_paciente}</li>
            <li>C.I. {patient.cedula}</li>
            {age !== null ? <li>{age === 1 ? '1 año' : `${age} años`}</li> : null}
            {patient.telefono?.trim() ? <li>Tel. {patient.telefono}</li> : null}
          </ul>
        </div>
        <div className="patients-record-actions">
          {missing.length ? <StatusBadge tone="warning"><span title={missingDataLabel(missing)}>Datos incompletos</span><span className="sr-only"> ({missingDataLabel(missing).toLocaleLowerCase('es')})</span></StatusBadge> : null}
          {/* Vistas de consulta del expediente (5.3 y 5.5): fuera de las tres secciones principales. */}
          <NavLink className={({ isActive }) => buttonClassName({ variant: isActive ? 'primary' : 'secondary', className: 'patients-record-view' })} to="resumen"><LayoutList aria-hidden="true" size={16}/>Resumen</NavLink>
          <NavLink className={({ isActive }) => buttonClassName({ variant: isActive ? 'primary' : 'secondary', className: 'patients-record-view' })} to="imprimir"><Printer aria-hidden="true" size={16}/>Imprimir</NavLink>
          {canEdit ? <Button onClick={onEdit} ref={editRef} variant="secondary"><Pencil aria-hidden="true" size={16}/>Editar datos</Button> : null}
        </div>
      </div>
      <nav aria-label="Secciones del expediente" className="patients-record-tabs">
        {sections.map(({ path, label, icon: Icon }) => <NavLink className="admin-tab patients-record-tab" key={path} to={path}><Icon aria-hidden="true" size={16}/>{label}</NavLink>)}
      </nav>
    </section>
  )
}
