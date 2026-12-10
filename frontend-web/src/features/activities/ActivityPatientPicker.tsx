import { isAxiosError } from 'axios'
import { Search } from 'lucide-react'
import { useEffect, useId, useState } from 'react'
import { useClinicalQuery } from '../../services/clinicalQuery'
import { getPatients } from '../patients/patientService'
import { applyFormat, titleCaseSearch } from '../../utils/personFormat'

const MIN_TERM = 2
const MAX_OPTIONS = 8

/**
 * Busca pacientes por nombre o cédula con el listado autorizado (GET /pacientes?buscar=) y entrega su código real.
 * El registro de la actividad sigue usando solo `codigo_paciente`, confirmado después con el endpoint oficial de Actividades.
 */
export function ActivityPatientPicker({ disabled, onPick }: { disabled: boolean; onPick: (code: string) => void }) {
  const [text, setText] = useState('')
  const [term, setTerm] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const id = useId()
  useEffect(() => {
    const timer = window.setTimeout(() => setTerm(text.trim()), 250)
    return () => window.clearTimeout(timer)
  }, [text])
  const searchable = term.length >= MIN_TERM
  const query = useClinicalQuery(['activities', 'patient-picker', term], (signal) => getPatients({ buscar: term }, signal), { enabled: open && searchable && !disabled })
  const ready = open && searchable && term === text.trim()
  const options = ready ? (query.data?.data ?? []).slice(0, MAX_OPTIONS) : []
  const choose = (index: number) => {
    const patient = options[index]
    if (!patient) return
    setText(patient.nombres)
    setOpen(false)
    onPick(patient.codigo_paciente)
  }
  return <div className="activities-picker">
    <label className="admin-field-label" htmlFor={`${id}-input`}>Buscar por nombre o cédula</label>
    <div className="activities-picker-control">
      <Search aria-hidden="true" className="activities-picker-icon" size={16}/>
      <input
        aria-activedescendant={options[active] ? `${id}-option-${active}` : undefined}
        aria-autocomplete="list"
        aria-controls={open ? `${id}-list` : undefined}
        aria-describedby={`${id}-hint`}
        aria-expanded={open && ready}
        autoComplete="off"
        className="admin-input activities-picker-input"
        disabled={disabled}
        id={`${id}-input`}
        onBlur={() => window.setTimeout(() => setOpen(false), 150)}
        onChange={(event) => { applyFormat(event.target, titleCaseSearch); setText(event.target.value); setActive(0); setOpen(true) }}
        onKeyDown={(event) => {
          if (event.key === 'Escape' && open) { event.stopPropagation(); setOpen(false) }
          if (event.key === 'ArrowDown' && options.length) { event.preventDefault(); setOpen(true); setActive((index) => (index + 1) % options.length) }
          if (event.key === 'ArrowUp' && options.length) { event.preventDefault(); setActive((index) => (index - 1 + options.length) % options.length) }
          if (event.key === 'Enter' && open && options.length) { event.preventDefault(); choose(active) }
        }}
        placeholder="Ej. Lucía o 0999…"
        role="combobox"
        type="search"
        value={text}
      />
    </div>
    <p className="admin-field-hint" id={`${id}-hint`}>Al elegir un paciente se completa su código y se confirma.</p>
    {open && searchable ? <div className="activities-picker-panel">
      {!ready || (!query.data && !query.isError) ? <p className="activities-picker-message" role="status">Buscando pacientes…</p> : null}
      {ready && query.isError ? <p className="activities-picker-message activities-picker-error" role="alert">{isAxiosError(query.error) && !query.error.response ? 'No fue posible comunicarse con el servidor.' : 'No fue posible buscar pacientes.'}</p> : null}
      {ready && query.data && !options.length ? <p className="activities-picker-message">Sin coincidencias. Prueba con otro nombre o cédula.</p> : null}
      {options.length ? <ul aria-label="Pacientes encontrados" className="activities-picker-list" id={`${id}-list`} role="listbox">
        {options.map((patient, index) => <li aria-selected={index === active} className="activities-picker-option" id={`${id}-option-${index}`} key={patient.id} onMouseDown={(event) => { event.preventDefault(); choose(index) }} role="option">
          <span className="activities-picker-name">{patient.nombres}</span> <span className="activities-picker-meta">C.I. {patient.cedula} · Código {patient.codigo_paciente}</span>
        </li>)}
      </ul> : null}
      {ready && (query.data?.data.length ?? 0) > MAX_OPTIONS ? <p className="activities-picker-message">Hay más coincidencias: escribe más letras para acotar.</p> : null}
    </div> : null}
  </div>
}
