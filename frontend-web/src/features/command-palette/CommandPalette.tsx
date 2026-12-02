import { isAxiosError } from 'axios'
import { CalendarDays, CalendarPlus, CalendarRange, ClipboardPlus, CornerDownLeft, ReceiptText, Search, UserPlus, UserRound, type LucideIcon } from 'lucide-react'
import { useEffect, useId, useRef, useState, type ComponentType, type KeyboardEvent as ReactKeyboardEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { AccessibleDialog } from '../../components/ui/AccessibleDialog'
import { setClinicalViewState } from '../../services/clinicalViewState'
import type { UserRole } from '../auth/authService'
import { canAccessArea } from '../auth/roleAccess'
import { getPatients, type Patient } from '../patients/patientService'
import './commandPalette.css'

type IconType = LucideIcon | ComponentType<{ size?: number; strokeWidth?: number; 'aria-hidden'?: boolean | 'true' }>
export type PaletteModule = { to: string; label: string; group: string; icon: IconType }
type Command = { id: string; group: 'Acciones rápidas' | 'Módulos' | 'Pacientes'; label: string; hint?: string; icon: IconType; keywords?: string; run: () => void }
type PatientSearch = { status: 'idle' } | { status: 'loading' } | { status: 'error' } | { status: 'ready'; patients: Patient[]; total: number }

const MIN_QUERY = 2
const MAX_PATIENTS = 6
const DEBOUNCE_MS = 250
/** Sin tildes ni mayúsculas, para que «clinica» encuentre «Clínica». */
const normalize = (value: string) => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('es').trim()
const two = (value: number) => String(value).padStart(2, '0')
const todayKey = () => { const now = new Date(); return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}` }

/** Acciones rápidas autorizadas: solo abren formularios o vistas existentes, nunca guardan nada por sí solas. */
function quickActions(role: UserRole | undefined, go: (to: string, action?: string) => void, openAgenda: (view: 'day' | 'week') => void): Command[] {
  const commands: Command[] = []
  if (canAccessArea(role, 'agenda')) {
    commands.push({ id: 'action-programar-cita', group: 'Acciones rápidas', label: 'Programar cita', hint: 'Abre el formulario de la Agenda', icon: CalendarPlus, keywords: 'agendar nueva cita turno', run: () => go('/agenda', 'programar-cita') })
    commands.push({ id: 'action-agenda-dia', group: 'Acciones rápidas', label: 'Agenda de hoy', hint: 'Vista diaria por horas', icon: CalendarDays, keywords: 'dia hoy horario', run: () => openAgenda('day') })
    commands.push({ id: 'action-agenda-semana', group: 'Acciones rápidas', label: 'Agenda de esta semana', hint: 'Vista semanal por horas', icon: CalendarRange, keywords: 'semana semanal horario', run: () => openAgenda('week') })
  }
  if (canAccessArea(role, 'pacientes')) commands.push({ id: 'action-registrar-paciente', group: 'Acciones rápidas', label: 'Registrar paciente', hint: 'Abre el formulario de Pacientes', icon: UserPlus, keywords: 'nuevo paciente crear alta', run: () => go('/pacientes', 'registrar-paciente') })
  if (role === 'doctora' && canAccessArea(role, 'actividades')) commands.push({ id: 'action-registrar-actividad', group: 'Acciones rápidas', label: 'Registrar actividad', hint: 'Abre el formulario de Actividades', icon: ClipboardPlus, keywords: 'nueva actividad procedimiento cobro', run: () => go('/actividades', 'registrar-actividad') })
  if (canAccessArea(role, 'caja')) commands.push({ id: 'action-registrar-egreso', group: 'Acciones rápidas', label: 'Registrar egreso', hint: 'Abre el formulario de Caja', icon: ReceiptText, keywords: 'gasto egreso caja', run: () => go('/caja', 'registrar-egreso') })
  return commands
}

/** Disparador del encabezado y atajo global Ctrl + K (⌘ K en macOS). */
export function CommandPaletteTrigger({ role, modules }: { role: UserRole | undefined; modules: PaletteModule[] }) {
  const [open, setOpen] = useState(false)
  const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey || event.key.toLowerCase() !== 'k') return
      event.preventDefault()
      // No se abre encima de otro diálogo (formularios con cambios, confirmaciones): el foco y el contexto se respetan.
      if (document.querySelector('[aria-modal="true"]')) return
      setOpen(true)
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [])
  return <>
    <button aria-haspopup="dialog" aria-keyshortcuts={isMac ? 'Meta+K' : 'Control+K'} aria-label="Buscar en el sistema" className="command-trigger" onClick={() => setOpen(true)} type="button">
      <Search aria-hidden="true" size={16}/><span className="command-trigger-text">Buscar pacientes, módulos…</span><kbd aria-hidden="true" className="command-trigger-kbd">{isMac ? '⌘' : 'Ctrl'} K</kbd>
    </button>
    {open ? <CommandPalette modules={modules} onClose={() => setOpen(false)} role={role}/> : null}
  </>
}

export function CommandPalette({ role, modules, onClose }: { role: UserRole | undefined; modules: PaletteModule[]; onClose: () => void }) {
  const navigate = useNavigate()
  const listId = useId()
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const [result, setResult] = useState<{ key: string; outcome: PatientSearch } | null>(null)
  const [retryTick, setRetryTick] = useState(0)
  const listRef = useRef<HTMLDivElement>(null)
  const canSearchPatients = canAccessArea(role, 'pacientes')
  const term = query.trim()

  // Búsqueda de pacientes con el endpoint paginado existente: espera, cancela la consulta anterior y no guarda nada.
  const searchKey = `${retryTick}:${term}`
  const searchEnabled = canSearchPatients && term.length >= MIN_QUERY
  const search: PatientSearch = !searchEnabled ? { status: 'idle' } : result?.key === searchKey ? result.outcome : { status: 'loading' }
  useEffect(() => {
    if (!searchEnabled) return
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      getPatients({ buscar: term }, controller.signal).then(
        (page) => { if (!controller.signal.aborted) setResult({ key: searchKey, outcome: { status: 'ready', patients: page.data.slice(0, MAX_PATIENTS), total: page.total } }) },
        (error: unknown) => { if (!controller.signal.aborted && !(isAxiosError(error) && error.code === 'ERR_CANCELED')) setResult({ key: searchKey, outcome: { status: 'error' } }) },
      )
    }, DEBOUNCE_MS)
    return () => { window.clearTimeout(timer); controller.abort() }
  }, [searchEnabled, searchKey, term])

  const commands = (() => {
    const finish = (run: () => void) => () => { onClose(); run() }
    const go = (to: string, action?: string) => navigate(to, action ? { state: { dashboardAction: action } } : undefined)
    const openAgenda = (view: 'day' | 'week') => {
      const key = todayKey()
      setClinicalViewState('agenda.view', view)
      setClinicalViewState('agenda.month', { year: Number(key.slice(0, 4)), value: Number(key.slice(5, 7)) })
      setClinicalViewState('agenda.date', key)
      setClinicalViewState('agenda.daySelected', true)
      navigate('/agenda')
    }
    const needle = normalize(term)
    const matches = (command: Command) => !needle || normalize(`${command.label} ${command.keywords ?? ''} ${command.hint ?? ''}`).includes(needle)
    const actions = quickActions(role, go, openAgenda).filter(matches)
    const moduleCommands: Command[] = modules.map((module): Command => ({ id: `module-${module.to}`, group: 'Módulos', label: module.label, hint: module.group, icon: module.icon, run: () => { void navigate(module.to) } })).filter(matches)
    const patientCommands: Command[] = search.status === 'ready' ? search.patients.map((patient) => ({ id: `patient-${patient.id}`, group: 'Pacientes', label: patient.nombres, hint: `Código ${patient.codigo_paciente} · abrir expediente`, icon: UserRound, run: () => navigate(`/pacientes/${encodeURIComponent(patient.id)}`) })) : []
    if (search.status === 'ready' && search.total > search.patients.length) {
      patientCommands.push({ id: 'patients-all', group: 'Pacientes', label: `Ver los ${search.total} resultados en Pacientes`, icon: Search, run: () => {
        setClinicalViewState('patients.search', term)
        setClinicalViewState('patients.page', 1)
        setClinicalViewState('patients.incomplete', false)
        navigate('/pacientes')
      } })
    }
    // Con texto, los pacientes van primero: es la búsqueda más frecuente.
    const ordered = term ? [...patientCommands, ...actions, ...moduleCommands] : [...actions, ...moduleCommands]
    return ordered.map((command) => ({ ...command, run: finish(command.run) }))
  })()

  const activeIndex = commands.length ? Math.min(active, commands.length - 1) : -1
  const activeId = activeIndex >= 0 ? `${listId}-${commands[activeIndex].id}` : undefined
  useEffect(() => {
    if (!activeId) return
    const option = document.getElementById(activeId)
    if (option && typeof option.scrollIntoView === 'function') option.scrollIntoView({ block: 'nearest' })
  }, [activeId])

  const onKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (!commands.length) return
    if (event.key === 'ArrowDown') { event.preventDefault(); setActive((activeIndex + 1) % commands.length) }
    else if (event.key === 'ArrowUp') { event.preventDefault(); setActive((activeIndex - 1 + commands.length) % commands.length) }
    else if (event.key === 'PageDown') { event.preventDefault(); setActive(commands.length - 1) }
    else if (event.key === 'PageUp') { event.preventDefault(); setActive(0) }
    else if (event.key === 'Enter' && activeIndex >= 0) { event.preventDefault(); commands[activeIndex].run() }
  }

  const groupIds = { Pacientes: 'pacientes', 'Acciones rápidas': 'acciones', Módulos: 'modulos' } as const
  const groups = (['Pacientes', 'Acciones rápidas', 'Módulos'] as const).map((name) => ({ name, items: commands.filter((command) => command.group === name) }))
  const ordered = term ? groups : [groups[1], groups[2], groups[0]]
  const patientStatus = !canSearchPatients ? null
    : term.length < MIN_QUERY ? `Escribe al menos ${MIN_QUERY} letras para buscar pacientes por nombre, código o cédula.`
      : search.status === 'loading' ? 'Buscando pacientes…'
        : search.status === 'ready' && !search.patients.length ? 'Ningún paciente coincide con la búsqueda.' : null
  const resultsAnnouncement = search.status === 'ready' ? `${search.total} ${search.total === 1 ? 'paciente encontrado' : 'pacientes encontrados'}` : ''

  return <AccessibleDialog closeLabel="Cerrar búsqueda" onClose={onClose} title="Buscar en el sistema" titleId="command-palette-title">
    <div className="command-palette">
      <div className="command-search">
        <Search aria-hidden="true" className="command-search-icon" size={18}/>
        <input aria-activedescendant={activeId} aria-autocomplete="list" aria-controls={commands.length ? listId : undefined} aria-expanded={commands.length > 0} aria-label="Buscar pacientes, módulos o acciones" autoComplete="off" className="command-input" data-dialog-initial onChange={(event) => { setQuery(event.target.value); setActive(0) }} onKeyDown={onKeyDown} placeholder="Paciente, módulo o acción…" role="combobox" spellCheck={false} type="text" value={query}/>
      </div>
      <p aria-live="polite" className="sr-only">{resultsAnnouncement}</p>
      {search.status === 'error' ? <p className="command-state command-state-error" role="alert">No fue posible buscar pacientes. <button className="command-retry" onClick={() => setRetryTick((tick) => tick + 1)} type="button">Reintentar</button></p>
        : patientStatus ? <p className="command-state">{search.status === 'loading' ? <span aria-hidden="true" className="admin-spinner"/> : null}{patientStatus}</p> : null}
      {commands.length ? <div aria-label="Resultados" className="command-results" id={listId} ref={listRef} role="listbox">
        {ordered.filter(({ items }) => items.length).map(({ name, items }) => <div aria-labelledby={`${listId}-group-${groupIds[name]}`} className="command-group" key={name} role="group">
          <p className="command-group-label" id={`${listId}-group-${groupIds[name]}`}>{name}</p>
          {items.map((command) => {
            const index = commands.indexOf(command)
            const Icon = command.icon
            return <div aria-selected={index === activeIndex} className="command-option" id={`${listId}-${command.id}`} key={command.id} onClick={command.run} onMouseMove={() => { if (index !== activeIndex) setActive(index) }} role="option">
              <span aria-hidden="true" className="command-option-icon"><Icon size={17} strokeWidth={1.8}/></span>
              <span className="command-option-text"><span className="command-option-label">{command.label}</span>{command.hint ? <span className="command-option-hint">{command.hint}</span> : null}</span>
              {index === activeIndex ? <CornerDownLeft aria-hidden="true" className="command-option-enter" size={15}/> : null}
            </div>
          })}
        </div>)}
      </div> : search.status === 'loading' ? null : <p className="command-state">Sin resultados para «{term}».</p>}
      <p className="command-footer"><span><kbd>↑</kbd><kbd>↓</kbd> navegar</span><span><kbd>Enter</kbd> abrir</span><span><kbd>Esc</kbd> cerrar</span></p>
    </div>
  </AccessibleDialog>
}
