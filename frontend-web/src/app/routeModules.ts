// Cargadores de los fragmentos de cada ruta protegida. React.lazy (AppRouter) y la precarga usan la misma
// función, así que comparten la promesa de import(): precargar nunca descarga dos veces.
export const routeModules = {
  dashboard: () => import('../features/dashboard/DashboardPage'),
  agenda: () => import('../features/agenda/AgendaPage'),
  medicalAppointments: () => import('../features/medical-appointments/MedicalAppointmentsPage'),
  activities: () => import('../features/activities/ActivitiesPage'),
  cash: () => import('../features/cash/CashPage'),
  patients: () => import('../features/patients/PatientsPage'),
  patientWorkspace: () => import('../features/patients/PatientWorkspace'),
  patientSummary: () => import('../features/patients/PatientSummarySection'),
  patientPrint: () => import('../features/patients/PatientPrintView'),
  patientDiagnosis: () => import('../features/patients/PatientDiagnosisSection'),
  clinicalHistory: () => import('../features/clinical-history/ClinicalHistorySection'),
  patientEvidence: () => import('../features/evidence/PatientEvidenceSection'),
  users: () => import('../features/assistant/UsersPage'),
  systemActivity: () => import('../features/audit/SystemActivityPage'),
  reports: () => import('../features/reports/ReportsPage'),
  catalog: () => import('../features/catalog/CatalogPage'),
}

type RouteModule = keyof typeof routeModules

const BY_SEGMENT: Record<string, RouteModule> = {
  '': 'dashboard', agenda: 'agenda', 'citas-medicas': 'medicalAppointments', actividades: 'activities', caja: 'cash',
  reportes: 'reports', usuarios: 'users', configuracion: 'systemActivity', servicios: 'catalog',
}
const BY_PATIENT_SECTION: Record<string, RouteModule> = {
  '': 'clinicalHistory', historial: 'clinicalHistory', resumen: 'patientSummary', imprimir: 'patientPrint',
  diagnosticos: 'patientDiagnosis', tratamientos: 'patientDiagnosis', odontograma: 'patientDiagnosis', radiografias: 'patientEvidence',
}

/** Fragmentos que necesita una ruta interna. Rutas desconocidas o públicas: ninguno. */
export function routeModulesFor(path: string): RouteModule[] {
  if (!path.startsWith('/') || path.startsWith('//')) return []
  const [, first = '', patientId, section = ''] = path.split(/[?#]/)[0].split('/')
  if (first === 'pacientes') {
    if (!patientId) return ['patients']
    const sectionModule = BY_PATIENT_SECTION[section]
    return sectionModule ? ['patientWorkspace', sectionModule] : ['patientWorkspace']
  }
  const module = BY_SEGMENT[first]
  return module ? [module] : []
}

/**
 * Precarga en reposo el CÓDIGO (nunca datos) de la ruta de destino mientras el servidor valida las credenciales,
 * para que su descarga no espere a que termine el inicio de sesión (medido: −0,5 s en móvil). No se usa durante la
 * verificación de una sesión guardada: allí /user domina el camino crítico y no hubo mejora medible. Sin requestIdleCallback (p. ej., jsdom) no hace
 * nada; un fallo de red tampoco tiene efecto: la ruta lo volverá a intentar al mostrarse.
 */
export function prefetchRoute(path: string): void {
  if (typeof window === 'undefined' || typeof window.requestIdleCallback !== 'function') return
  const modules = routeModulesFor(path)
  if (!modules.length) return
  window.requestIdleCallback(() => { for (const name of modules) void routeModules[name]().catch(() => undefined) }, { timeout: 200 })
}
