import { isAxiosError } from 'axios'
import { ChevronDown } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { useClinicalQuery } from '../../services/clinicalQuery'
import { searchAgendaPatients, type AgendaPatient as Patient } from './agendaService'

export function AgendaPatientSearch({ selected, onSelect, disabled }: { selected: Patient | null; onSelect: (patient: Patient | null) => void; disabled: boolean }) {
  const [text, setText] = useState('')
  const [term, setTerm] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const listId = useId()
  const listRef = useRef<HTMLUListElement>(null)

  useEffect(() => {
    const timer = window.setTimeout(() => setTerm(text.trim()), 250)
    return () => window.clearTimeout(timer)
  }, [text])

  const query = useClinicalQuery(['agenda', 'patient-search', term], (signal) => searchAgendaPatients({ ...(term ? { buscar: term } : {}) }, signal), { enabled: open && !disabled })
  const ready = open && term === text.trim()
  const patients = ready ? query.data?.data ?? [] : []
  useEffect(() => {
    if (!ready || !query.data?.data[active]) return
    const option = listRef.current?.children.item(active)
    if (option instanceof HTMLElement) option.scrollIntoView?.({ block: 'nearest' })
  }, [active, ready, query.data])
  const choose = (patient: Patient) => {
    onSelect(patient)
    setText(patient.codigo_paciente ? `${patient.nombres} (${patient.codigo_paciente})` : patient.nombre_reserva ?? '')
    setOpen(false)
  }

  return <div className="relative min-w-0 sm:col-span-2">
    <label className="text-sm font-medium text-ink-950" htmlFor={`${listId}-input`}>Buscar paciente</label>
    <div className="relative">
    <input
      aria-activedescendant={ready && patients[active] ? `${listId}-option-${active}` : undefined}
      aria-autocomplete="list"
      aria-controls={open ? listId : undefined}
      aria-expanded={open}
      autoComplete="off"
      className="admin-input mt-1 w-full pr-12 text-sm"
      data-dialog-initial
      disabled={disabled}
      id={`${listId}-input`}
      onChange={(event) => { setText(event.target.value); onSelect(null); setActive(0); setOpen(true) }}
      onClick={() => { if (!selected) setOpen(true) }}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && open) { event.stopPropagation(); setOpen(false) }
        if (event.key === 'ArrowDown' && !open) { event.preventDefault(); setOpen(true); setActive(0); return }
        if (event.key === 'ArrowDown' && patients.length) { event.preventDefault(); setActive((index) => (index + 1) % patients.length) }
        if (event.key === 'ArrowUp' && patients.length) { event.preventDefault(); setActive((index) => (index - 1 + patients.length) % patients.length) }
        if (event.key === 'Enter' && open && patients.length) { event.preventDefault(); choose(patients[active] ?? patients[0]) }
      }}
      placeholder="Nombre o código del paciente"
      role="combobox"
      type="search"
      value={text}
    />
    <button aria-label="Desplegar pacientes" aria-expanded={open} aria-controls={open ? listId : undefined} className="absolute inset-y-1 right-1 grid w-10 place-items-center rounded-lg text-[color:var(--ds-text-secondary)] hover:bg-clinic-50" disabled={disabled} onClick={() => { setActive(0); setOpen((current) => !current) }} type="button"><ChevronDown aria-hidden="true" size={17}/></button>
    </div>
    {selected ? <p className="admin-muted mt-2 text-sm" role="status"><strong className="text-ink-950">Paciente seleccionado:</strong> {selected.nombres ?? selected.nombre_reserva} · {selected.codigo_paciente ? `Código: ${selected.codigo_paciente}` : 'Reserva sin registro'}</p> : null}
    {open ? <div className="admin-surface absolute inset-x-0 top-full z-20 mt-1 min-w-0 rounded-xl border border-[color:var(--ds-border)] p-2 shadow-lg">
      {!ready || !query.data && !query.isError ? <p className="admin-muted p-2 text-sm" role="status">{term ? 'Buscando pacientes…' : 'Cargando pacientes…'}</p> : null}
      {ready && query.isError ? <p className="p-2 text-sm text-red-700" role="alert">{isAxiosError(query.error) && !query.error.response ? 'No fue posible comunicarse con el servidor.' : 'No fue posible buscar pacientes.'} <button className="dashboard-retry" onClick={() => { void query.refetch() }} type="button">Reintentar</button></p> : null}
      {ready && query.data && patients.length === 0 ? <p className="admin-muted p-2 text-sm">{term ? 'Sin coincidencias. Prueba otro nombre o código.' : 'No hay pacientes registrados.'}</p> : null}
      <ul className="max-h-44 overflow-x-hidden overflow-y-auto overscroll-contain" id={listId} ref={listRef} role="listbox">
        {patients.map((patient, index) => {
          const name = patient.nombres ?? patient.nombre_reserva
          const detail = patient.codigo_paciente ? `Código: ${patient.codigo_paciente}` : 'Reserva sin registro'
          // El nombre accesible se calcula del texto visible; el espacio evita leer "MoraCódigo" (WCAG 4.1.2 y 2.5.3).
          return <li aria-selected={index === active} className={`cursor-pointer rounded-lg p-2 text-left text-sm ${index === active ? 'bg-clinic-50' : 'hover:bg-clinic-50'}`} id={`${listId}-option-${index}`} key={patient.id ?? patient.nombre_reserva} onClick={() => choose(patient)} onMouseDown={(event) => event.preventDefault()} role="option"><strong className="block break-words text-ink-950">{name}</strong>{' '}<span className="admin-muted break-all">{detail}</span></li>
        })}
      </ul>
      {ready && patients.length >= 20 ? <p className="admin-muted border-t border-[color:var(--ds-border)] p-2 text-xs">Refina la búsqueda para encontrar otros pacientes o reservas.</p> : null}
    </div> : null}
  </div>
}
