import { Bell, CalendarClock, Check, RefreshCw } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { isAxiosError } from 'axios'
import { invalidateClinicalQueries, useClinicalQuery } from '../../services/clinicalQuery'
import { getClinicNotifications, markNotificationRead, notificationTime, NOTIFICATIONS_POLL_MS, type ClinicNotification } from './notificationService'
import './notifications.css'

const errorText = (error: unknown) => isAxiosError(error) && !error.response ? 'Sin conexión con el servidor.' : 'No fue posible consultar las notificaciones.'

/**
 * Etapa 7.1 · campana de notificaciones clínicas (doctora y asistente). Contador = `no_leidas` del servidor (puede
 * superar las 50 listadas). Sondeo moderado de 60 s solo con la pestaña visible y actualización al recuperar el foco.
 */
export function NotificationBell() {
  const navigate = useNavigate()
  const panelId = useId()
  const [open, setOpen] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const root = useRef<HTMLDivElement | null>(null)
  const trigger = useRef<HTMLButtonElement | null>(null)
  const query = useClinicalQuery(['notifications'], getClinicNotifications, { refetchInterval: NOTIFICATIONS_POLL_MS, refetchOnWindowFocus: true, staleTime: 15_000 })
  const unread = query.data?.no_leidas ?? 0
  const badge = unread > 99 ? '99+' : String(unread)

  useEffect(() => {
    if (!open) return
    const onPointer = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) setOpen(false) }
    document.addEventListener('pointerdown', onPointer)
    return () => document.removeEventListener('pointerdown', onPointer)
  }, [open])

  const close = () => { setOpen(false); trigger.current?.focus() }
  const markRead = async (notification: ClinicNotification): Promise<boolean> => {
    if (notification.leida_en) return true
    setBusyId(notification.id); setActionError(null)
    try {
      await markNotificationRead(notification.id)
      await invalidateClinicalQueries(['notifications'])
      return true
    } catch (error) {
      setActionError(isAxiosError(error) && error.response?.status === 404 ? 'La notificación ya no existe (por ejemplo, el paciente canceló la solicitud).' : 'No fue posible marcarla como leída. Inténtalo de nuevo.')
      if (isAxiosError(error) && error.response?.status === 404) void invalidateClinicalQueries(['notifications'])
      return false
    } finally { setBusyId(null) }
  }
  const openRequest = async (notification: ClinicNotification) => {
    if (!notification.cita_id) return
    await markRead(notification)
    setOpen(false)
    navigate('/citas-medicas', { state: { solicitud: notification.cita_id } })
  }

  const list = query.data?.data ?? []
  const label = query.data ? `Notificaciones, ${unread === 0 ? 'ninguna sin leer' : `${unread} sin leer`}` : 'Notificaciones'
  return <div className="notification-root" onKeyDown={(event) => { if (event.key === 'Escape' && open) { event.stopPropagation(); close() } }} ref={root}>
    <button aria-controls={open ? panelId : undefined} aria-expanded={open} aria-label={label} className="notification-trigger" data-unread={unread > 0} onClick={() => { setActionError(null); setOpen((value) => !value) }} ref={trigger} type="button">
      <Bell aria-hidden="true" size={19}/>
      {unread > 0 ? <span aria-hidden="true" className="notification-badge">{badge}</span> : null}
    </button>
    {open ? <section aria-label="Notificaciones clínicas" className="notification-panel" id={panelId} role="dialog">
      <header className="notification-head">
        <div className="min-w-0"><h2 className="notification-title">Notificaciones</h2><p className="notification-subtitle">{query.data ? `${unread === 0 ? 'Todo leído' : `${unread} sin leer`} · compartidas por el equipo clínico` : 'Solicitudes de cita de los pacientes'}</p></div>
        <button aria-label="Actualizar notificaciones" className="notification-icon-button" disabled={query.isFetching} onClick={() => { void query.refetch() }} type="button"><RefreshCw aria-hidden="true" className={query.isFetching ? 'notification-spin' : undefined} size={16}/></button>
      </header>
      {actionError ? <p className="notification-alert" role="alert">{actionError}</p> : null}
      {query.isError && !query.data ? <div className="notification-state" role="alert"><p>{errorText(query.error)}</p><button className="notification-retry" onClick={() => { void query.refetch() }} type="button">Reintentar</button></div>
        : !query.data ? <p className="notification-state" role="status"><span aria-hidden="true" className="admin-spinner"/>Consultando notificaciones…</p>
          : list.length === 0 ? <div className="notification-state notification-empty"><Bell aria-hidden="true" size={22}/><p>No hay notificaciones.</p><p className="notification-meta">Aquí aparecerán las solicitudes de cita de los pacientes.</p></div>
            : <ul aria-label="Notificaciones recientes" className="notification-list">{list.map((notification) => {
              const time = notificationTime(notification.created_at)
              const isUnread = !notification.leida_en
              return <li className="notification-item" data-unread={isUnread} key={notification.id}>
                <span aria-hidden="true" className="notification-dot"/>
                <div className="min-w-0 flex-1">
                  <p className="notification-item-title">{notification.titulo}{isUnread ? <span className="sr-only"> (sin leer)</span> : null}</p>
                  <p className="notification-item-text">{notification.mensaje}</p>
                  <p className="notification-meta"><time dateTime={notification.created_at} title={time.full}>{time.label}</time></p>
                  <div className="notification-actions">
                    {notification.cita_id ? <button className="notification-action notification-action-primary" disabled={busyId === notification.id} onClick={() => { void openRequest(notification) }} type="button"><CalendarClock aria-hidden="true" size={14}/>Abrir solicitud</button> : null}
                    {isUnread ? <button className="notification-action" disabled={busyId === notification.id} onClick={() => { void markRead(notification) }} type="button"><Check aria-hidden="true" size={14}/>{busyId === notification.id ? 'Marcando…' : 'Marcar como leída'}</button> : null}
                  </div>
                </div>
              </li>
            })}</ul>}
      {query.data && query.data.data.length >= 50 ? <p className="notification-foot">Se muestran las 50 más recientes{unread > query.data.data.filter((item) => !item.leida_en).length ? '; hay más sin leer que las listadas.' : '.'}</p> : null}
      {query.data && query.isError ? <p className="notification-foot" role="alert">No se pudo actualizar; se muestra la última consulta.</p> : null}
    </section> : null}
  </div>
}
