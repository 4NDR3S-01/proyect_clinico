import { isAxiosError } from 'axios'
import { ChevronDown } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { useClinicalQuery } from '../../services/clinicalQuery'
import { searchAgendaPatients, type AgendaPatient as Patient } from './agendaService'
import { applyFormat, NAME_MAX, titleCaseSearch } from '../../utils/personFormat'

/**
 * Buscador del formulario de cita médica.
 * - kind 'paciente': solo pacientes registrados, con su código (001, 002…).
 * - kind 'reserva': solo nombres guardados de reservas (sin cuenta ni expediente). Muestra únicamente
 *   nombres y apellidos; si el nombre no existe, se usa lo escrito (onTextChange) como una reserva nueva.
 */
export function AgendaPatientSearch({ selected, onSelect, disabled, kind = 'paciente', onTextChange }: { selected: Patient | null; onSelect: (patient: Patient | null) => void; disabled: boolean; kind?: 'paciente' | 'reserva'; onTextChange?: (text: string) => void }) {
  const reservation = kind === 'reserva'
  const [text, setText] = useState('')
  const [term, setTerm] = useState('')
  const [open, setOpen] = useState(false)
  // En reservas no se resalta ninguna opción hasta usar las flechas: Enter no debe cambiar el nombre escrito.
  const [active, setActive] = useState(reservation ? -1 : 0)
  const listId = useId()
  const listRef = useRef<HTMLUListElement>(null)

  useEffect(() => {
    const timer = window.setTimeout(() => setTerm(text.trim()), 250)
    return () => window.clearTimeout(timer)
  }, [text])

  const query = useClinicalQuery(['agenda', 'patient-search', kind, term], (signal) => searchAgendaPatients({ tipo: kind, ...(term ? { buscar: term } : {}) }, signal), { enabled: open && !disabled })
  const ready = open && term === text.trim()
  const patients = ready ? query.data?.data ?? [] : []
  useEffect(() => {
    if (!ready || active < 0 || !query.data?.data[active]) return
    const option = listRef.current?.children.item(active)
    if (option instanceof HTMLElement) option.scrollIntoView?.({ block: 'nearest' })
  }, [active, ready, query.data])
  const choose = (patient: Patient) => {
    const value = patient.codigo_paciente ? `${patient.nombres} (${patient.codigo_paciente})` : patient.nombre_reserva ?? ''
    onSelect(patient)
    setText(value)
    onTextChange?.(patient.nombre_reserva ?? value)
    setOpen(false)
  }
  const nameOf = (patient: Patient) => patient.nombres ?? patient.nombre_reserva

  return <div className="relative min-w-0 sm:col-span-2">
    <label className="text-sm font-medium text-ink-950" htmlFor={`${listId}-input`}>{reservation ? 'Nombres y apellidos' : 'Buscar paciente'}</label>
    <div className="relative">
    <input
      aria-activedescendant={ready && active >= 0 && patients[active] ? `${listId}-option-${active}` : undefined}
      aria-autocomplete="list"
      aria-controls={open ? listId : undefined}
      aria-expanded={open}
      autoComplete="off"
      className="admin-input mt-1 w-full pr-12 text-sm"
      data-dialog-initial
      disabled={disabled}
      id={`${listId}-input`}
      maxLength={reservation ? NAME_MAX : undefined}
      onChange={(event) => { applyFormat(event.target, titleCaseSearch); setText(event.target.value); onTextChange?.(event.target.value); onSelect(null); setActive(reservation ? -1 : 0); setOpen(true) }}
      onClick={() => { if (!selected) setOpen(true) }}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && open) { event.stopPropagation(); setOpen(false) }
        if (event.key === 'ArrowDown' && !open) { event.preventDefault(); setOpen(true); setActive(0); return }
        if (event.key === 'ArrowDown' && patients.length) { event.preventDefault(); setActive((index) => (index + 1) % patients.length) }
        if (event.key === 'ArrowUp' && patients.length) { event.preventDefault(); setActive((index) => (index <= 0 ? patients.length - 1 : index - 1)) }
        if (event.key === 'Enter' && open && patients.length) {
          const option = active >= 0 ? patients[active] : reservation ? undefined : patients[0]
          if (option) { event.preventDefault(); choose(option) } else setOpen(false)
        }
      }}
      placeholder={reservation ? 'Escribe o elige un nombre' : 'Nombre, código o cédula del paciente'}
      role="combobox"
      type="search"
      value={text}
    />
    <button aria-label={reservation ? 'Desplegar nombres' : 'Desplegar pacientes'} aria-expanded={open} aria-controls={open ? listId : undefined} className="absolute inset-y-1 right-1 grid w-10 place-items-center rounded-lg text-[color:var(--ds-text-secondary)] hover:bg-clinic-50" disabled={disabled} onClick={() => { setActive(reservation ? -1 : 0); setOpen((current) => !current) }} type="button"><ChevronDown aria-hidden="true" size={17}/></button>
    </div>
    {selected && !reservation ? <p className="admin-muted mt-2 text-sm" role="status"><strong className="text-ink-950">Paciente seleccionado:</strong> {selected.nombres} · Código: {selected.codigo_paciente}</p> : null}
    {open ? <div className="admin-surface absolute inset-x-0 top-full z-20 mt-1 min-w-0 rounded-xl border border-[color:var(--ds-border)] p-2 shadow-lg">
      {!ready || !query.data && !query.isError ? <p className="admin-muted p-2 text-sm" role="status">{reservation ? (term ? 'Buscando nombres…' : 'Cargando nombres…') : (term ? 'Buscando pacientes…' : 'Cargando pacientes…')}</p> : null}
      {ready && query.isError ? <p className="p-2 text-sm text-red-700" role="alert">{isAxiosError(query.error) && !query.error.response ? 'No fue posible comunicarse con el servidor.' : reservation ? 'No fue posible buscar los nombres.' : 'No fue posible buscar pacientes.'} <button className="dashboard-retry" onClick={() => { void query.refetch() }} type="button">Reintentar</button></p> : null}
      {ready && query.data && patients.length === 0 ? <p className="admin-muted p-2 text-sm">{reservation ? (term ? 'Sin coincidencias: se agendará con el nombre escrito.' : 'Aún no hay nombres guardados.') : (term ? 'Sin coincidencias. Prueba otro nombre, código o cédula.' : 'No hay pacientes registrados.')}</p> : null}
      <ul className="max-h-44 overflow-x-hidden overflow-y-auto overscroll-contain" id={listId} ref={listRef} role="listbox">
        {patients.map((patient, index) => {
          // El nombre accesible se calcula del texto visible; el espacio evita leer "MoraCódigo" (WCAG 4.1.2 y 2.5.3).
          return <li aria-selected={index === active} className={`cursor-pointer rounded-lg p-2 text-left text-sm ${index === active ? 'bg-clinic-50' : 'hover:bg-clinic-50'}`} id={`${listId}-option-${index}`} key={patient.id ?? patient.nombre_reserva} onClick={() => choose(patient)} onMouseDown={(event) => event.preventDefault()} role="option"><strong className="block break-words text-ink-950">{nameOf(patient)}</strong>{patient.codigo_paciente ? <>{' '}<span className="admin-muted break-all">Código: {patient.codigo_paciente}</span></> : null}</li>
        })}
      </ul>
      {ready && patients.length >= 20 ? <p className="admin-muted border-t border-[color:var(--ds-border)] p-2 text-xs">{reservation ? 'Refina la búsqueda para ver otros nombres.' : 'Refina la búsqueda para encontrar otros pacientes.'}</p> : null}
    </div> : null}
  </div>
}
