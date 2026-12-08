import { BarChart3, CalendarDays, Camera, ChevronDown, ChevronRight, ClipboardList, KeyRound, Layers3, LayoutDashboard, LogOut, Menu, PanelLeftClose, PanelLeftOpen, Settings, UserRound, UsersRound, Wallet, X, type LucideIcon } from 'lucide-react'
import { useContext, useEffect, useId, useRef, useState, type SVGProps } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../features/auth/authContext'
import type { UserRole } from '../features/auth/authService'
import { canAccessArea, canReadClinicNotifications, type RestrictedArea } from '../features/auth/roleAccess'
import { NotificationBell } from '../features/notifications/NotificationBell'
import { ProtectedPhoto } from '../features/auth/ProtectedPhoto'
import { ProfilePhotoControl } from '../features/auth/ProfilePhotoControl'
import { OwnPasswordForm } from '../features/auth/OwnPasswordForm'
import { AccessibleDialog } from '../components/ui/AccessibleDialog'
import { discardChangesOptions, useConfirmDialog } from '../components/ui/useConfirmDialog'
import { UnsavedEditorsContext } from '../services/navigationGuardContext'
import { CommandPaletteTrigger } from '../features/command-palette/CommandPaletteTrigger'

function ToothNavIcon({ size = 18, strokeWidth = 1.8, ...props }: SVGProps<SVGSVGElement> & { size?: number; strokeWidth?: number }) {
  return <svg {...props} fill="none" height={size} viewBox="0 0 64 72" width={size}><path d="M32 10C24 10 19 5 12 8 4 11 5 23 8 33c3 11 8 30 13 31 5 1 6-18 11-18s6 19 11 18c5-1 10-20 13-31 3-10 4-22-4-25-7-3-12 2-20 2Z" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth={strokeWidth * 2.3}/></svg>
}

type NavItem = { to: string; label: string; icon: LucideIcon | typeof ToothNavIcon; access?: RestrictedArea }
type NavGroup = { label: string; items: NavItem[] }

// Módulos agrupados por tarea. Las rutas y los permisos por rol son los mismos de antes.
const navGroups: NavGroup[] = [
  { label: 'General', items: [{ to: '/', label: 'Dashboard', icon: LayoutDashboard }] },
  { label: 'Atención clínica', items: [
    { to: '/agenda', label: 'Agenda', icon: CalendarDays, access: 'agenda' },
    { to: '/citas-medicas', label: 'Citas médicas', icon: ToothNavIcon, access: 'agenda' },
    { to: '/pacientes', label: 'Pacientes', icon: UserRound, access: 'pacientes' },
    { to: '/actividades', label: 'Actividades', icon: ClipboardList, access: 'actividades' },
  ] },
  { label: 'Gestión', items: [
    { to: '/caja', label: 'Caja', icon: Wallet, access: 'caja' },
    { to: '/servicios', label: 'Mis servicios', icon: Layers3, access: 'servicios' },
    { to: '/reportes', label: 'Reportes', icon: BarChart3, access: 'reportes' },
  ] },
  { label: 'Administración', items: [
    { to: '/usuarios', label: 'Usuarios', icon: UsersRound, access: 'usuarios' },
    { to: '/configuracion', label: 'Configuración', icon: Settings, access: 'configuracion' },
  ] },
]
const navItems = navGroups.flatMap((group) => group.items.map((item) => ({ ...item, group: group.label })))

const roleLabels: Record<UserRole, string> = { doctora: 'Doctora', asistente: 'Asistente', paciente: 'Paciente' }
const headerDate = new Intl.DateTimeFormat('es-EC', { weekday: 'long', day: 'numeric', month: 'long' })

function BrandEmblem() {
  return <span aria-hidden="true" className="admin-brand-mark"><ToothNavIcon size={22} strokeWidth={2}/></span>
}

function Sidebar({ close, compact = false, collapsed = false, toggleCollapse }: { close?: () => void; compact?: boolean; collapsed?: boolean; toggleCollapse?: () => void }) {
  const { user } = useAuth()
  const groupId = useId()
  const groups = navGroups
    .map((group) => ({ ...group, items: group.items.filter(({ access }) => !access || canAccessArea(user?.role, access)) }))
    .filter((group) => group.items.length)

  return (
    <div className={`admin-sidebar${compact ? ' admin-sidebar-compact' : ''}`}>
      <div className="admin-sidebar-brand">
        <BrandEmblem/>
        {!compact ? <div className="min-w-0">
          <p className="admin-brand-name truncate">Clínica Dental</p>
          <p className="admin-brand-tagline">Historial clínico odontológico</p>
        </div> : null}
        {close ? <button aria-label="Cerrar menú" autoFocus className="admin-sidebar-close" onClick={close} type="button"><X aria-hidden="true" size={20}/></button> : null}
      </div>

      <div className="admin-sidebar-scroll">
        <nav aria-label="Navegación principal" id={toggleCollapse ? 'desktop-sidebar-navigation' : undefined}>
          {groups.map((group, index) => (
            <div aria-labelledby={`${groupId}-${index}`} className="admin-nav-group" key={group.label} role="group">
              <p className={compact ? 'sr-only' : 'admin-nav-group-label'} id={`${groupId}-${index}`}>{group.label}</p>
              {compact && index > 0 ? <span aria-hidden="true" className="admin-nav-divider"/> : null}
              <div className="admin-nav-list">
                {group.items.map(({ to, label, icon: Icon }) => (
                  <NavLink aria-label={compact ? label : undefined} className="admin-nav-link" end={to === '/'} key={to} onClick={close} title={compact ? label : undefined} to={to}>
                    <span aria-hidden="true" className="admin-nav-icon"><Icon size={19} strokeWidth={1.8}/></span><span className={compact ? 'sr-only' : 'truncate'}>{label}</span>
                  </NavLink>
                ))}
              </div>
            </div>
          ))}
        </nav>
      </div>

      {toggleCollapse ? <div className="admin-sidebar-footer">
        <button aria-controls="desktop-sidebar-navigation" aria-expanded={!collapsed} aria-label={collapsed ? 'Expandir menú lateral' : 'Contraer menú lateral'} className="admin-sidebar-toggle" data-sidebar-toggle="true" onClick={toggleCollapse} title={collapsed ? 'Expandir menú lateral' : 'Contraer menú lateral'} type="button">
          <span aria-hidden="true" className="admin-nav-icon">{collapsed ? <PanelLeftOpen size={19}/> : <PanelLeftClose size={19}/>}</span>{!compact ? <span>{collapsed ? 'Expandir menú' : 'Contraer menú'}</span> : null}
        </button>
      </div> : null}
    </div>
  )
}

type ProfileView = 'details' | 'photo' | 'password'

const profileTitles: Record<ProfileView, string> = { details: 'Mi perfil', photo: 'Fotografía de perfil', password: 'Cambiar contraseña' }

export function AppLayout() {
  const { user, logout } = useAuth()
  const unsavedChanges = useContext(UnsavedEditorsContext)
  const { confirm: confirmDiscard, dialog: discardDialog } = useConfirmDialog()
  const [open, setOpen] = useState(false)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [sidebarHovered, setSidebarHovered] = useState(false)
  const [sidebarFocused, setSidebarFocused] = useState(false)
  const [sidebarHoverSuppressed, setSidebarHoverSuppressed] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)
  const [profileView, setProfileView] = useState<ProfileView>('details')
  const [headerMenuOpen, setHeaderMenuOpen] = useState(false)
  const [photoBusy, setPhotoBusy] = useState(false)
  const [passwordBusy, setPasswordBusy] = useState(false)
  const profileBusy = photoBusy || passwordBusy
  const [logoutBusy, setLogoutBusy] = useState(false)
  const [photoUrl, setPhotoUrl] = useState(user?.foto_perfil_url ?? null)
  const [photoRevision, setPhotoRevision] = useState(0)
  const logoutPending = useRef(false)
  const headerProfileTrigger = useRef<HTMLButtonElement>(null)
  const headerMenuRoot = useRef<HTMLDivElement>(null)
  const headerMenuFirst = useRef<HTMLButtonElement>(null)
  const headerMenuPhoto = useRef<HTMLButtonElement>(null)
  const headerMenuPassword = useRef<HTMLButtonElement>(null)
  const headerMenuLast = useRef<HTMLButtonElement>(null)
  const headerMenuId = useId()
  const menuTriggerRef = useRef<HTMLButtonElement>(null)
  const drawerRef = useRef<HTMLDivElement>(null)
  const location = useLocation()
  const current = navItems.find((item) => item.to === '/' ? location.pathname === '/' : location.pathname.startsWith(item.to))
  const title = current?.label ?? 'Expediente clínico'
  const section = current?.group ?? 'Portal clínico'
  const [today] = useState(() => new Date())
  const sidebarCompact = sidebarCollapsed && (!sidebarHovered || sidebarHoverSuppressed) && !sidebarFocused
  const dashboard = location.pathname === '/'
  // Módulos del buscador global: los mismos del menú, filtrados con los mismos permisos por rol.
  const paletteModules = navItems.filter(({ access }) => !access || canAccessArea(user?.role, access)).map(({ to, label, group, icon }) => ({ to, label, group, icon }))

  useEffect(() => {
    const onPhoto = (event: Event) => { setPhotoUrl((event as CustomEvent<string | null>).detail); setPhotoRevision((value) => value + 1) }
    window.addEventListener('clinic:profile-photo-changed', onPhoto)
    return () => window.removeEventListener('clinic:profile-photo-changed', onPhoto)
  }, [])

  useEffect(() => {
    if (!headerMenuOpen) return
    headerMenuFirst.current?.focus()
    const onOutside = (event: PointerEvent) => { if (event.target instanceof Node && !headerMenuRoot.current?.contains(event.target)) setHeaderMenuOpen(false) }
    document.addEventListener('pointerdown', onOutside)
    return () => document.removeEventListener('pointerdown', onOutside)
  }, [headerMenuOpen])

  const closeProfile = () => {
    if (profileBusy || logoutBusy) return
    setProfileOpen(false)
    headerProfileTrigger.current?.focus()
  }

  const openProfile = (view: ProfileView) => {
    if (profileBusy || logoutBusy) return
    setProfileView(view)
    setProfileOpen(true)
  }

  const signOut = async () => {
    if (logoutPending.current) return
    if (unsavedChanges && !(await confirmDiscard(discardChangesOptions('Hay cambios sin guardar. Si cierras sesión, se perderán.', 'Descartar y cerrar sesión')))) return
    setHeaderMenuOpen(false)
    logoutPending.current = true
    setLogoutBusy(true)
    try { await logout() } finally { logoutPending.current = false; setLogoutBusy(false); setProfileOpen(false) }
  }

  const closeMenu = () => {
    setOpen(false)
    menuTriggerRef.current?.focus()
  }

  useEffect(() => {
    if (!open || profileOpen) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false)
        menuTriggerRef.current?.focus()
      }
      if (event.key === 'Tab' && drawerRef.current?.getClientRects().length) {
        const controls = [...drawerRef.current.querySelectorAll<HTMLElement>('a[href], button:not(:disabled)')]
          .filter((control) => control.tabIndex >= 0)
        const first = controls[0]
        const last = controls[controls.length - 1]
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault()
          last?.focus()
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault()
          first?.focus()
        }
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [open, profileOpen])

  return (
    <div className={`admin-shell min-h-screen lg:grid ${sidebarCollapsed ? 'lg:grid-cols-[72px_minmax(0,1fr)]' : 'lg:grid-cols-[264px_minmax(0,1fr)]'} ${dashboard ? 'dashboard-shell' : ''} ${sidebarCollapsed ? 'admin-sidebar-collapsed' : ''}`}>
      {/* WCAG 2.4.1: evita recorrer todo el menú lateral con el teclado en cada página. */}
      <a className="admin-skip-link" href="#contenido-principal" onClick={(event) => { event.preventDefault(); document.getElementById('contenido-principal')?.focus() }}>Saltar al contenido</a>
      <aside className={`fixed inset-y-0 left-0 z-30 hidden lg:block ${sidebarCompact ? 'admin-sidebar-compact-width w-[72px]' : 'w-[264px]'} motion-safe:transition-[width] motion-safe:duration-200 ${sidebarCollapsed && !sidebarCompact ? 'shadow-2xl' : ''}`} onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setSidebarFocused(false) }} onFocus={(event) => { if (!(event.target instanceof HTMLElement) || event.target.dataset.sidebarToggle !== 'true') setSidebarFocused(true) }} onMouseEnter={() => setSidebarHovered(true)} onMouseLeave={() => { setSidebarHovered(false); setSidebarHoverSuppressed(false) }} onMouseMove={() => setSidebarHoverSuppressed(false)}><Sidebar collapsed={sidebarCollapsed} compact={sidebarCompact} toggleCollapse={() => { setSidebarCollapsed((value) => !value); setSidebarFocused(false); setSidebarHoverSuppressed(true) }}/></aside>
      {open ? (
        <div aria-label="Menú de navegación" aria-modal="true" className="fixed inset-0 z-40 lg:hidden" ref={drawerRef} role="dialog">
          <button aria-label="Cerrar navegación" className="admin-drawer-backdrop absolute inset-0 bg-[#04112c]/60" onClick={closeMenu} tabIndex={-1} type="button"/>
          <aside className="admin-drawer-panel relative h-full w-[288px] max-w-[85vw] shadow-2xl"><Sidebar close={closeMenu}/></aside>
        </div>
      ) : null}
      <div className="min-w-0 lg:col-start-2">
        <header className="admin-header">
          <button aria-expanded={open} aria-label="Abrir menú" className="admin-header-menu" onClick={() => setOpen(true)} ref={menuTriggerRef} type="button">
            <Menu aria-hidden="true" size={22}/>
          </button>
          <div className="admin-header-context">
            <p className="admin-header-section hidden sm:block">{section}</p>
            <p className="admin-header-title">{title}</p>
          </div>
          <div className="admin-header-actions">
            {user ? <CommandPaletteTrigger modules={paletteModules} role={user.role}/> : null}
            {user && canReadClinicNotifications(user.role) ? <NotificationBell/> : null}
            <p className="admin-header-date" title={headerDate.format(today).replace(/^./, (letter) => letter.toLocaleUpperCase('es'))}><CalendarDays aria-hidden="true" size={15}/><span className="first-letter:uppercase">{headerDate.format(today)}</span></p>
            {user ? <div className="relative" onKeyDown={(event) => {
              if (event.key === 'Escape' && headerMenuOpen) { event.stopPropagation(); setHeaderMenuOpen(false); headerProfileTrigger.current?.focus() }
              const menuItems = [headerMenuFirst.current, headerMenuPhoto.current, headerMenuPassword.current, headerMenuLast.current]
              if (event.key === 'ArrowDown' && headerMenuOpen) { event.preventDefault(); menuItems[(menuItems.indexOf(document.activeElement as HTMLButtonElement) + 1) % menuItems.length]?.focus() }
              if (event.key === 'ArrowUp' && headerMenuOpen) { event.preventDefault(); menuItems[(menuItems.indexOf(document.activeElement as HTMLButtonElement) + menuItems.length - 1) % menuItems.length]?.focus() }
            }} ref={headerMenuRoot}>
              <button aria-controls={headerMenuOpen ? headerMenuId : undefined} aria-expanded={headerMenuOpen} aria-haspopup="menu" className="admin-profile-trigger" onClick={() => setHeaderMenuOpen((value) => !value)} ref={headerProfileTrigger} type="button">
                <ProtectedPhoto className="size-9 rounded-full text-sm font-semibold" key={`${user.id}-${photoRevision}`} name={user.name} photoUrl={photoUrl}/>
                <span className="sr-only sm:hidden">{user.name}, {roleLabels[user.role]}</span><span className="hidden min-w-0 flex-col text-left leading-tight sm:flex"><span className="admin-profile-name" title={user.name}>{user.name}</span>{user.name.trim().toLocaleLowerCase('es') !== roleLabels[user.role].toLocaleLowerCase('es') ? <>{' '}<span className="admin-profile-role">{roleLabels[user.role]}</span></> : null}</span><span className="sr-only">, abrir menú de perfil</span><ChevronDown aria-hidden="true" className={`motion-safe:transition-transform ${headerMenuOpen ? 'rotate-180' : ''}`} size={16}/>
              </button>
              {headerMenuOpen ? <div aria-label="Opciones de usuario" className="admin-profile-menu" id={headerMenuId} role="menu">
                <div className="admin-profile-head" role="presentation">
                  <ProtectedPhoto className="size-12 shrink-0 rounded-full text-base font-semibold" key={`${user.id}-${photoRevision}-menu`} name={user.name} photoUrl={photoUrl}/>
                  <div className="min-w-0 flex-1 leading-tight">
                    <p className="truncate text-[15px] font-semibold" title={user.name}>{user.name}</p>
                    <p className="mt-1 text-sm text-[color:var(--ds-text-secondary)]">Personal clínico</p>
                    <p className="mt-1 break-all text-xs text-[color:var(--ds-text-meta)]">{user.email || 'Correo no registrado'}</p>
                  </div>
                </div>
                <div className="grid gap-1 p-2">
                  <button aria-label="Mi perfil" className="admin-profile-item" onClick={() => { setHeaderMenuOpen(false); openProfile('details') }} ref={headerMenuFirst} role="menuitem" type="button"><span aria-hidden="true" className="admin-profile-item-icon"><UserRound size={18}/></span><span className="min-w-0 flex-1"><span className="block text-sm font-semibold">Mi perfil</span><span className="mt-0.5 block text-xs text-[color:var(--ds-text-meta)]">Consultar información de mi cuenta</span></span><ChevronRight aria-hidden="true" className="shrink-0 text-[color:var(--ds-text-meta)]" size={16}/></button>
                  <button aria-label="Cambiar fotografía" className="admin-profile-item" onClick={() => { setHeaderMenuOpen(false); openProfile('photo') }} ref={headerMenuPhoto} role="menuitem" type="button"><span aria-hidden="true" className="admin-profile-item-icon"><Camera size={18}/></span><span className="min-w-0 flex-1"><span className="block text-sm font-semibold">Cambiar fotografía</span><span className="mt-0.5 block text-xs text-[color:var(--ds-text-meta)]">Actualizar o eliminar imagen</span></span><ChevronRight aria-hidden="true" className="shrink-0 text-[color:var(--ds-text-meta)]" size={16}/></button>
                  <button aria-label="Cambiar contraseña" className="admin-profile-item" onClick={() => { setHeaderMenuOpen(false); openProfile('password') }} ref={headerMenuPassword} role="menuitem" type="button"><span aria-hidden="true" className="admin-profile-item-icon"><KeyRound size={18}/></span><span className="min-w-0 flex-1"><span className="block text-sm font-semibold">Cambiar contraseña</span><span className="mt-0.5 block text-xs text-[color:var(--ds-text-meta)]">Actualizar la contraseña de mi cuenta</span></span><ChevronRight aria-hidden="true" className="shrink-0 text-[color:var(--ds-text-meta)]" size={16}/></button>
                </div>
                <div className="border-t border-[color:var(--ds-border)] p-2" role="separator"/>
                <div className="px-2 pb-2"><button className="admin-danger-ghost flex min-h-11 w-full items-center gap-3 rounded-[10px] px-3 text-left text-sm font-semibold disabled:opacity-60" disabled={logoutBusy} onClick={() => { void signOut() }} ref={headerMenuLast} role="menuitem" type="button"><LogOut aria-hidden="true" size={18}/>{logoutBusy ? 'Cerrando sesión…' : 'Cerrar sesión'}</button></div>
              </div> : null}
              {profileOpen ? <AccessibleDialog busy={profileBusy || logoutBusy} closeLabel="Cerrar" compact onClose={closeProfile} title={profileTitles[profileView]} titleId="profile-photo-title">
                {profileView === 'photo' ? <ProfilePhotoControl initialPhotoUrl={photoUrl} onBusyChange={setPhotoBusy}/> : profileView === 'password' ? <OwnPasswordForm onBusyChange={setPasswordBusy}/> : <div className="flex items-center gap-4 rounded-xl bg-[color:var(--ds-slate-100)] p-4"><ProtectedPhoto className="size-14 rounded-full text-base font-semibold" key={`${user.id}-${photoRevision}-details`} name={user.name} photoUrl={photoUrl}/><div className="min-w-0"><p className="truncate font-semibold text-ink-950" title={user.name}>{user.name}</p><p className="text-sm text-slate-600">Personal clínico</p></div></div>}
                {profileView === 'details' ? <dl className="mt-4 rounded-xl border border-[color:var(--ds-border)] px-4 py-3 text-left text-sm"><div><dt className="text-xs font-medium text-slate-500">Correo</dt><dd className="mt-0.5 break-all font-medium text-ink-950">{user.email || 'Correo no registrado'}</dd></div><div className="mt-3"><dt className="text-xs font-medium text-slate-500">Usuario</dt><dd className="mt-0.5 break-all font-medium text-ink-950">{user.username}</dd></div></dl> : null}
                <div className="mt-6 border-t border-[color:var(--ds-border)] pt-4"><button className="admin-secondary min-h-11 w-full rounded-lg text-sm font-semibold disabled:opacity-60" disabled={profileBusy} onClick={closeProfile} type="button">Volver</button></div>
              </AccessibleDialog> : null}
            </div> : null}
          </div>
        </header>
        <main className="admin-main mx-auto w-full max-w-[1600px] p-4 sm:p-6 lg:px-8 lg:py-7" id="contenido-principal" tabIndex={-1}><Outlet/></main>
      </div>
      {discardDialog}
    </div>
  )
}
