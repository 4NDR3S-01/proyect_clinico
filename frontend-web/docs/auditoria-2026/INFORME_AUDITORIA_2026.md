# Informe de auditoría integral 2026 — Sistema Clínico Odontológico

| Dato | Valor |
|---|---|
| Fecha | 24 de noviembre de 2026 · versión final (v2) |
| Rama auditada | `frontend-web` (HEAD `a1e1d12`, verificada) |
| Contrato backend de referencia | `origin/backend@7ea26c5` |
| Alcance | `frontend-web` (prioritario) y contratos de `backend-api` |
| Naturaleza | Auditoría, diagnóstico, pruebas y planificación. **Sin correcciones ni cambios de código.** |
| Archivos | Este informe · [`matriz-hallazgos.csv`](matriz-hallazgos.csv) · [`evidencias/`](evidencias/) (63 archivos) · [`AVANCE.md`](AVANCE.md) |

---

## 0. Resumen ejecutivo

**Estado real: 7,0 / 10.** Es un sistema funcional, integrado de verdad con Laravel y técnicamente cuidadoso. Todavía no está al nivel de un producto clínico profesional competitivo.

**Lo que funciona (verificado con uso real contra un backend aislado):**
- Autenticación y roles.
- Pacientes: búsqueda, alta y validaciones.
- Agenda con detección de horarios ocupados.
- Registro clínico y cierre de cita con precio.
- Reflejo coherente del ingreso en Caja y Dashboard.
- Registro de egresos.

Además: cero errores de consola, 20 endpoints sin fallos, sin datos simulados, 458/458 pruebas del frontend, 177/177 del backend en SQLite y 22/23 de las pruebas exclusivas de PostgreSQL.

**Lo que impide el salto profesional:**
1. **Seguridad de sesión (backend)**: los tokens nunca expiran, CORS está abierto por defecto, faltan CSP y HSTS, y hay 2 vulnerabilidades altas en dependencias.
2. **Un defecto clínico visible**: el odontograma oculta entre 6 y 14 piezas en pantallas de portátil (1280–1440 px).
3. **Deuda de mantenibilidad**: 215 líneas JSX de más de 300 caracteres, 12 manejadores de error duplicados y 155 colores escritos a mano.
4. **Interfaz decorativa y poco densa** para el trabajo clínico diario: sin agenda por franjas horarias y con listas en tarjetas grandes.
5. **Brechas de dominio**: no hay pagos ni comprobantes, el catálogo no tiene precios, no hay recordatorios, faltan alertas clínicas (alergias) y la asistente no puede agendar.
6. **Repositorio**: el `backend-api/` de esta rama está desactualizado frente a `origin/backend`, y el seeder deja una instalación nueva sin posibilidad de iniciar sesión.

**Qué implementar primero:** ver la §15. En resumen, una "Etapa 0" de unos 5–7 días con seguridad de sesión, dependencias, odontograma, sesión expirada, accesibilidad sistémica y CI. Después, refactor y sistema de diseño, y solo entonces la modernización visual y las funciones nuevas.

**Nivel alcanzable:** 8,0 tras las etapas 0–1, 8,5 tras la etapa 2 y 9,0–9,5 tras las etapas 3–4.

---

## 1. Diagnóstico general

| Dimensión | Diagnóstico |
|---|---|
| Arquitectura | SPA en React 19, TypeScript 6, Vite 8, React Router 7, TanStack Query 5, Zod 4, RHF, Tailwind 4 y Axios. Organización por *features* (`src/features/*`), rutas *lazy* y servicios tipados con validación Zod de las respuestas. **Sólida.** |
| Integración | 100 % contra endpoints oficiales; sin *mocks* en producción. La orquestación académica está aislada tras un *flag* desactivado. **Muy buena.** |
| Lógica de negocio | Respeta las reglas del servidor: conflictos 409, diagnóstico obligatorio antes de completar, ingresos generados solo por el servidor y roles. **Correcta.** |
| Calidad estática | Lint, TypeScript y pruebas en verde. Mantenibilidad deficiente por el formato del JSX y la duplicación. **Mixta.** |
| Seguridad | El cliente es cuidadoso: caché particionada por sesión, nada clínico persistido y manejo de 401 y 403. Las debilidades están en el servidor y el despliegue. **Insuficiente para datos de salud.** |
| UX/UI | Identidad visual coherente y cuidada, pero decorativa, poco densa y con inconsistencias de patrón entre módulos. **Buena base, por modernizar.** |
| Dominio clínico | Cubre el núcleo: agenda, expediente, odontograma, evidencias, caja y reportes. Faltan capacidades estándar de mercado (§10). **Incompleto.** |

---

## 2. Metodología y entorno de pruebas

| Elemento | Detalle |
|---|---|
| Backend | `origin/backend@7ea26c5` extraído con `git archive` a un directorio temporal fuera del repo, con `composer install` en esa copia. |
| Base de datos | Clúster **PostgreSQL 17 desechable** (`initdb`, 127.0.0.1:55432): `clinica_qa` para la aplicación y `clinica_test` para las pruebas de PHPUnit exclusivas de PostgreSQL. Migraciones oficiales completas. |
| Archivos y correo | Disco `ftp` redirigido a un disco local (solo en la copia); Brevo deshabilitado. |
| PHP | Extensiones `pdo_pgsql`, `pgsql` y `gd` activadas **solo por línea de comandos** (`php -d extension=…`), sin editar `php.ini`. |
| Frontend | Servidor de desarrollo `vite` (127.0.0.1:5180) con `VITE_API_BASE_URL` inyectado por variable de entorno. `.env.local` (apunta a Render) **no se usó ni se modificó**. El build de verificación se generó en un directorio temporal, no en `dist/`. |
| Datos | 100 % ficticios, creados por la API (ver el registro de siembra) y por la UI durante las pruebas. |
| Herramientas | Chrome (extensión: navegación, interacción, JS, consola y red), Playwright 1.65 + axe-core, Vitest, oxlint, tsc, npm audit y outdated, PHPUnit 11. |

---

## 3. Resultados de las pruebas

### 3.1 Automatizadas y estáticas

| Prueba | Resultado | Evidencia |
|---|---|---|
| oxlint | ✅ 0 avisos | `evidencias/salida-lint.txt` |
| `tsc -b` | ✅ 0 errores | `evidencias/salida-tsc.txt` |
| Vitest | ✅ **458/458** (46 archivos) | `evidencias/salida-test.txt` |
| Build de producción | ✅ · ⚠️ chunk inicial de 598 kB (186 kB gzip) | `evidencias/salida-build.txt` |
| npm audit (producción) | ❌ 2 altas: `follow-redirects`, `zod` < 4.6.6 | `evidencias/salida-audit.txt` |
| npm outdated | 21 paquetes desactualizados (ninguno crítico salvo los de audit) | `evidencias/salida-outdated.txt` |
| PHPUnit, suite estándar (SQLite en memoria) | ✅ **177 pruebas, 1148 aserciones, 23 omitidas** | `evidencias/salida-phpunit.txt` |
| PHPUnit, las 23 exclusivas de PostgreSQL | ⚠️ **22 ✅ / 1 ❌** (desfase del *fixture*; ver la §13.2) | `evidencias/salida-phpunit-postgres-23.txt` |
| E2E en el repositorio | ❌ No existen | — |
| CI | ❌ No hay `.github/workflows` | — |

### 3.2 Pruebas reales de usuario (22 casos)

| # | Flujo | Resultado | Observación |
|---|---|---|---|
| 1 | Login con credenciales incorrectas | ✅ | Mensaje claro. ⚠️ El foco se pierde (`activeElement = BODY`). |
| 2 | Login doctora y asistente | ✅ | La sesión sobrevive a la recarga. |
| 3 | Rate limit del login | ✅ | 429 tras 5 intentos por minuto y usuario. |
| 4 | Búsqueda de pacientes | ✅ | En el servidor (`?buscar=`) con debounce. ⚠️ "1 pacientes encontrados". |
| 5 | Alta de paciente vacía | ✅ | `aria-invalid` y foco en el primer error. |
| 6 | Cédula duplicada | ✅ / ⚠️ | Error del servidor visible y valores conservados; el campo no queda marcado. |
| 7 | Alta válida | ✅ | Confirmación con `role=status`. |
| 8 | Cita con hora final < inicial | ✅ | Validación en el cliente. |
| 9 | Cita válida (combobox con teclado) | ✅ | POST 201. |
| 10 | Cita superpuesta | ✅ | 409 "Ese horario ya se encuentra ocupado." (sin sugerir alternativa). |
| 11 | Completar sin diagnóstico (API) | ✅ | 409, la regla se respeta. |
| 12 | Registrar diagnóstico y tratamiento | ✅ | PUT 200. |
| 13 | Precio negativo | ✅ | Validación. |
| 14 | Completar cita | ✅ | PUT 200, estado "Completada". |
| 15 | Coherencia Caja y Dashboard | ✅ | Ingresos y saldos consistentes. |
| 16 | Egreso vacío y válido | ✅ | Recalcula el saldo al instante. |
| 17 | Sesión revocada (401) | ⚠️ | Limpieza segura, pero redirige a `/inicio` sin el mensaje ni la ruta de retorno. |
| 18 | Restricciones por rol | ✅ | La asistente ve "Acceso no autorizado" en 7 áreas. |
| 19 | Consola | ✅ | 0 errores de JS. |
| 20 | Red | ✅ | 20 endpoints, todos 200; sin hosts externos. |
| 21 | Responsive 390 y 820 px | ✅ | Sin desbordamiento horizontal de página. |
| 22 | Odontograma 1280/1440/1920 px | ❌ | 14 y 6 piezas ocultas en 1280 y 1440 px; correcto en 1920 px. |

### 3.3 Accesibilidad automatizada (axe-core en 14 rutas)
Los problemas sistémicos son `label-content-name-mismatch` (botón de perfil, todas las pantallas) y `color-contrast` (migas de pan, pestañas del expediente, metadatos y Reportes). El detalle está en la §7.16.

---

## 4. Calificaciones

### 4.1 Por módulo

| Módulo | Nota | Fundamento |
|---|---|---|
| Autenticación y sesión | 7,5 | Robusta en el cliente; falla la experiencia de sesión expirada y la expiración en el servidor. |
| Dashboard | 7,0 | KPIs reales; decorativo, sin tendencias, versión de asistente pobre. |
| Agenda | 7,5 | Conflictos y teclado bien resueltos; sin vista por franjas y sin acceso de la asistente. |
| Citas médicas | 7,0 | Flujo clínico completo; baja densidad y código muy complejo. |
| Actividades | 7,0 | Integrada; filtro por código en vez de por nombre, sin vínculo al catálogo. |
| Caja | 7,0 | Totales correctos; sin métodos de pago, comprobantes, cierre ni exportación. |
| Pacientes y expediente | 7,0 | Sólido; sin validación de cédula ni campos clínicos críticos. |
| Odontograma | 6,0 | Persistente; piezas ocultas y sin superficies dentales. |
| Evidencias clínicas | 6,5* | Carga correcta; escritura no verificada. |
| Reportes | 6,0 | Datos reales; sin gráficos, rangos ni exportación. |
| Mis servicios | 6,0 | CRUD integrado; sin precio ni duración. |
| Usuarios | 7,0* | Carga correcta; acciones de escritura no verificadas. |
| Configuración | 6,0* | En realidad es solo auditoría; no hay configuración de la clínica. |

\* Puntuación provisional: escritura o flujos no verificados.

### 4.2 Por área técnica

| Área | Nota | Área | Nota |
|---|---|---|---|
| Arquitectura | 8,0 | Seguridad | 6,0 |
| Integración con el backend | 8,5 | Rendimiento | 7,0 |
| Mantenibilidad | 6,0 | Accesibilidad | 7,0 |
| Pruebas | 7,5 | UX/UI | 7,0 |
| Responsive | 7,5 | DevOps y repositorio | 6,0 |

---

## 5. Fortalezas actuales

1. **Integración honesta**: sin simulaciones; las cifras vienen siempre del servidor.
2. **Privacidad en el cliente**: el token solo se guarda en `sessionStorage`; los datos clínicos solo en memoria; la caché se particiona por generación y usuario (`src/services/clinicalQuery.ts`); nunca se muestran datos tras 401 o 403.
3. **Protección de borradores** frente a navegación, recarga y cierre de sesión (`src/services/UnsavedNavigationGuard.tsx`).
4. **Contratos tipados**: Zod en formularios y respuestas.
5. **Accesibilidad de base**: enlace para saltar al contenido, `AccessibleDialog` con atrapado de foco (usado en 14 pantallas), combobox con teclado, `role=status` y `role=alert`, objetivos de 44 px y `prefers-reduced-motion` completo.
6. **Estados compartidos**: `LoadingState`, `ErrorState` (con "Reintentar") y `EmptyState` se reutilizan en más de 9 pantallas, y el Dashboard usa *skeletons*.
7. **Responsive sin desbordamientos** y patrón de menú lateral en cajón para móvil.
8. **Backend con pruebas serias** de concurrencia y trazabilidad (22/23 en PostgreSQL real).

---

## 6. Matriz consolidada de hallazgos

**Escalas:**
- Prioridad: Crítica / Alta / Media / Baja.
- Impacto (para el usuario o el negocio): Alto / Medio / Bajo.
- Dificultad: S (< 1 día) / M (1–3 días) / L (1–2 semanas) / XL (> 2 semanas).
- Capa: **FE** = frontend · **BE** = backend · **BD** = base de datos · **INF** = despliegue o repositorio.

La versión filtrable está en [`matriz-hallazgos.csv`](matriz-hallazgos.csv) (separador `;`, UTF-8). **Total: 49 hallazgos**, de los cuales 1 es crítico, 10 de prioridad alta, 26 de prioridad media y 12 de prioridad baja. Por capa: 37 son solo o principalmente de frontend, y 12 requieren backend, base de datos o infraestructura.

### 6.1 Seguridad

| ID | Hallazgo | Evidencia / ruta | Prior. | Impacto | Dif. | Capa |
|---|---|---|---|---|---|---|
| SEG-01 | Tokens Sanctum **sin expiración** (`expiration => null`) y sin limpieza: se acumularon 12 tokens en la sesión de pruebas. Un token robado da acceso indefinido a datos de salud. | `backend-api/config/sanctum.php:53` | **Crítica** | Alto | S | BE |
| SEG-02 | 2 vulnerabilidades altas en dependencias de producción. | `salida-audit.txt`, `package.json` | **Alta** | Alto | S | FE |
| SEG-03 | CORS `['*']` por defecto si `CORS_ALLOWED_ORIGINS` está vacío. | `backend-api/config/cors.php:29` | Media | Medio | S | BE / INF |
| SEG-04 | Sin CSP, HSTS ni `frame-ancestors`/`X-Frame-Options`. | `frontend-web/vercel.json` | Media | Medio | S | INF |
| SEG-05 | Axios sin `timeout`. | `src/services/apiClient.ts:8` | Media | Medio | S | FE |
| SEG-06 | Sin cierre de sesión por inactividad en un equipo de recepción compartido. | `src/features/auth/AuthProvider.tsx` | Media | Medio | S | FE |
| SEG-07 | Token Bearer en `sessionStorage` (decisión consciente). A medio plazo convendría una cookie `HttpOnly` (Sanctum SPA). | `src/features/auth/authStorage.ts` | Baja | Medio | M | FE + BE |
| SEG-08 | IP interna de Tailscale publicada en `.env.example`. | `frontend-web/.env.example` | Baja | Bajo | S | INF |

### 6.2 Funcional e integración

| ID | Hallazgo | Evidencia / ruta | Prior. | Impacto | Dif. | Capa |
|---|---|---|---|---|---|---|
| FUN-01 | **Odontograma con piezas ocultas** tras un scroll interno (6 piezas a 1440 px y 14 a 1280 px). | `evidencias/hallazgo-odontograma-1440.png`, `src/features/patients/OdontogramPreview.tsx` | **Alta** | Alto | S | FE |
| FUN-02 | El seeder crea a la doctora **sin email verificado**: una instalación nueva no puede iniciar sesión sin Brevo. | `database/seeders/UserSeeder.php`, `app/Services/AuthService.php:42` | **Alta** | Alto | S | BE |
| FUN-03 | `backend-api/` de la rama **desactualizado** frente a `origin/backend` (44 archivos; ver la §13.3). | `evidencias/backend-local-vs-origin.txt` | **Alta** | Alto | S | INF |
| FUN-04 | Tras un 401 se redirige a `/inicio`: no se ve "Tu sesión expiró" ni se vuelve a la ruta. | `src/app/AppRouter.tsx:52`, `src/features/auth/LoginPage.tsx:92` | Media | Medio | S | FE |
| FUN-05 | Errores 422 del servidor no asociados al campo (`aria-invalid` y foco). | `src/features/patients/PatientCreateForm.tsx` | Media | Medio | S | FE |
| FUN-06 | Sin validación de la cédula ecuatoriana (dígito verificador) ni del teléfono. | `src/features/patients/createPatientSchema.ts:10` | Media | Medio | S | FE (+BE) |
| FUN-07 | La asistente no puede gestionar la agenda (backend con `role:doctora`). | `routes/api.php`, `src/features/auth/roleAccess.ts:8` | Media | Alto | M | BE + FE |
| FUN-08 | Actividades: el filtro por paciente exige su **código**, no su nombre. | `src/features/activities/ActivitiesPage.tsx`, `doctora-1440-actividades.png` | Media | Medio | S | FE |
| FUN-09 | La API acepta actividades con fecha futura. | `ActividadController@store` | Baja | Bajo | S | BE |
| FUN-10 | "1 pacientes encontrados" (pluralización). | `src/features/patients/PatientsPage.tsx` | Baja | Bajo | S | FE |
| FUN-11 | Foco perdido tras un login fallido. | `src/features/auth/LoginPage.tsx` | Baja | Medio | S | FE |
| FUN-12 | Prueba `AgendaConcurrenciaTest` (conjunto de datos `crearCitaMedica`) falla por un *fixture* desactualizado: no aplica la migración `add_nombre_reserva`. | `evidencias/salida-phpunit-postgres-23.txt`, `tests/Feature/AgendaConcurrenciaTest.php:131-137` | Media | Bajo | S | BE |

### 6.3 Mantenibilidad

| ID | Hallazgo | Evidencia / ruta | Prior. | Impacto | Dif. | Capa |
|---|---|---|---|---|---|---|
| MAN-01 | **215 líneas JSX de más de 300 caracteres (25 de más de 1000)**. Peores casos: `MedicalAppointmentsPage.tsx` (33), `ActivitiesPage.tsx` (26), `AgendaPage.tsx` (22), `AppLayout.tsx` (13), `OdontogramPreview.tsx` (12). | `src/features/**` | **Alta** | Medio | L | FE |
| MAN-02 | 12 manejadores de error locales duplicados aunque existe `src/utils/requestError.ts`. | `ActivitiesPage.tsx:32`, `AgendaPage.tsx:22`, `CashPage.tsx:47`, `CatalogPage.tsx:16`, `DashboardPage.tsx:28`, `MedicalAppointmentsPage.tsx:43`, `PatientEvidenceSection.tsx:28`, `ProfilePhotoControl.tsx:10`, `UsersPage.tsx:18`, `AppointmentSummary.tsx:15`, `ClinicalHistorySection.tsx:15`, `ForgotPasswordPage.tsx:20` | Media | Medio | M | FE |
| MAN-03 | `FormField.tsx` sin uso (código muerto) y `Button.tsx` infrautilizado (solo lo usa `ErrorState`); las pantallas repiten las clases de botón e input. | `src/components/ui/` | Media | Medio | M | FE |
| MAN-04 | 155 colores hex arbitrarios en TSX y 7 radios arbitrarios distintos, a pesar de los tokens en `index.css`. | `src/**/*.tsx`, `src/index.css:24-50` | Media | Medio | M | FE |
| MAN-05 | `statusLabels`/`statusClasses` duplicados. | `DashboardPage.tsx:20`, `MedicalAppointmentsPage.tsx` | Baja | Bajo | S | FE |
| MAN-06 | Carpeta huérfana `features/modules/` con un solo componente. | `src/features/modules/AssistantCreateForm.tsx` | Baja | Bajo | S | FE |
| MAN-07 | Fuente `Inter` declarada pero no cargada. | `src/index.css:11`, `index.html` | Baja | Medio | S | FE |
| MAN-08 | Sin E2E versionadas ni CI. | — | **Alta** | Alto | M | INF |

### 6.4 Rendimiento

| ID | Hallazgo | Evidencia / ruta | Prior. | Impacto | Dif. | Capa |
|---|---|---|---|---|---|---|
| REN-01 | Imagen del Dashboard en PNG de 1,5 MB (las públicas pesan 1,75 y 1,87 MB). | `public/images/dashboard/dental-hero-equipment.png`, `public/images/public-home/*.png` | Media | Medio | S | FE |
| REN-02 | Chunk inicial de 598 kB (inicio público, login y Zod en el bundle principal). | `salida-build.txt`, `src/app/AppRouter.tsx:7-12` | Media | Medio | S | FE |
| REN-03 | Vitest crea jsdom 46 veces (44 % del tiempo de la suite). | `vite.config.ts` | Baja | Bajo | S | FE |

### 6.5 UX/UI y accesibilidad
Ver el análisis en la §7. Resumen de los ítems clasificados:

| ID | Hallazgo | Prior. | Impacto | Dif. | Capa |
|---|---|---|---|---|---|
| UX-01 | Baja densidad: citas, actividades y usuarios en tarjetas grandes (unas 4 citas por pantalla a 1440 px). | **Alta** | Alto | M | FE |
| UX-02 | Sin vista de agenda diaria o semanal por franjas horarias. | **Alta** | Alto | L | FE |
| UX-03 | Decoración excesiva (brillos, órbita animada, círculos en el sidebar, imagen de 1/3 de pantalla en el Dashboard). | Media | Medio | M | FE |
| UX-04 | 23 "kickers" en mayúsculas redundantes sobre los títulos. | Media | Bajo | S | FE |
| UX-05 | Barra superior inconsistente (55 px frente a 80 px) y miga de pan genérica idéntica en todas las páginas. | Media | Bajo | S | FE |
| UX-06 | Dashboard de la asistente con la mitad vacía y un texto incoherente. | Media | Medio | M | FE |
| UX-07 | Reportes sin gráficos, rangos, comparativas ni exportación. | Media | Alto | M | FE |
| UX-08 | 7 confirmaciones con `window.confirm` nativo. | Media | Medio | S | FE |
| UX-09 | Filtros inconsistentes entre Caja, Actividades y Citas (botones "Aplicar" en unos, aplicación inmediata en otros). | Media | Medio | M | FE |
| UX-10 | En móvil, los filtros de Citas ocupan toda la primera pantalla y la lista empieza fuera de vista. | Media | Medio | S | FE |
| UX-11 | "Configuración" solo contiene auditoría; no hay ajustes de la clínica (horario, duraciones, datos fiscales, logo). | Media | Medio | L | FE + BE + BD |
| UX-12 | Uso semántico erróneo del color: "Egresos $0.00" en rojo de alerta. | Baja | Bajo | S | FE |
| UX-13 | Usuarios: "Eliminar" al mismo nivel que las acciones habituales y sin datos de último acceso. | Baja | Medio | S | FE (+BE) |
| UX-14 | Sin búsqueda global ni Ctrl+K, sin modo oscuro y sin selector de densidad. | Baja | Medio | M | FE |
| A11Y-01 | Label-in-name del botón de perfil (WCAG 2.5.3, nivel A), en todas las pantallas. | **Alta** | Medio | S | FE |
| A11Y-02 | Contraste insuficiente en grises secundarios (WCAG 1.4.3, AA). | **Alta** | Medio | S | FE |
| A11Y-03 | Opción del combobox sin nombre accesible computado (4.1.2). | Media | Medio | S | FE |
| A11Y-04 | Foco del login y de la página pública con *outline* al 22–25 % de opacidad: indicador débil (2.4.7, AA, y 2.4.13 del nivel AAA). | Media | Medio | S | FE |

---

## 7. Auditoría UX/UI detallada

Basada en 50 capturas (escritorio, tablet y móvil), la interacción real en Chrome y la revisión del código CSS y TSX.

### 7.1 Dashboard e indicadores
- ✅ Cuatro KPIs reales (citas de hoy, pacientes, saldo del mes, actividades) con etiquetas de periodo ("Hoy", "Total", "Este mes"), animación numérica que respeta reduced-motion, *skeletons* y accesos rápidos útiles.
- ❌ La imagen del sillón dental ocupa aproximadamente el 33 % de la primera pantalla sin aportar información (`doctora-1440-dashboard.png`), y pesa 1,5 MB.
- ❌ No hay tendencias (frente al mes anterior), ni ocupación de la agenda, ni "próximo paciente", ni cobros pendientes.
- ❌ Asistente: dos KPIs y un acceso rápido, el 50 % de la pantalla vacío, y un texto ("Consulta las citas de hoy") que contradice sus permisos (`asistente-1440-dashboard.png`).
- **Propuesta**: una franja "Hoy" con línea de tiempo del día (en espera, en consulta, completadas), KPIs con *sparkline* y variación porcentual, una tarjeta de "pendientes de acción" (solicitudes, datos clínicos sin registrar, citas sin cerrar) y un Dashboard propio para la asistente centrado en recepción.

### 7.2 Menú lateral y navegación
- ✅ Estado activo claro (`aria-current`), sidebar contraíble, cajón móvil accesible y 10 entradas filtradas por rol.
- ❌ Fondo con gradientes radiales, círculos concéntricos, ola inferior, *glow* y *shimmer* en los íconos y una órbita animada en el logo (`src/index.css:52-75`): exceso decorativo y "aspecto de plantilla".
- ❌ No hay agrupación semántica: Operación (Agenda, Citas, Pacientes), Finanzas (Actividades, Caja, Reportes) y Administración (Servicios, Usuarios, Configuración).
- ❌ La miga de pan es fija ("Clínica Dental / Portal clínico") y no refleja la jerarquía real (p. ej. Pacientes › Andrés › Odontograma).
- **Propuesta**: sidebar neutro (claro o grafito) con grupos y separadores, ítem activo con barra de acento de 3 px, íconos monocromos de 20 px sin efectos, migas de pan dinámicas y atajos de teclado visibles.

### 7.3 Tipografía
- ✅ Jerarquía clara y títulos con peso fuerte.
- ❌ Se declara `Inter`, pero nunca se carga: en Windows se muestra Segoe UI y en macOS SF, con métricas distintas.
- ❌ Títulos H1 extra-negros (aprox. 36 px, 800–900) junto a *kickers* en mayúsculas con espaciado de 0,17–0,18 em: compiten visualmente.
- ❌ Los importes y las horas no usan cifras tabulares, así que las columnas de montos no alinean bien.
- **Propuesta**: Inter Variable autoalojada (`font-display: swap`); escala de 12/14/16/20/28 px; pesos de 400 a 600 (700 solo en KPIs); `tabular-nums` en importes y horas; eliminar los *kickers* o reducirlos a migas de pan.

### 7.4 Color
- ✅ Paleta azul clínica coherente y estados semánticos (verde para ingreso, rojo para egreso).
- ❌ 155 hex arbitrarios en TSX en lugar de tokens; grises secundarios por debajo de 4,5:1 (`#647f9f`, `#627b98`, `#647b98`).
- ❌ Color semántico mal aplicado: un egreso de $0.00 se muestra en rojo de alerta.
- ❌ Sin modo oscuro (útil en consultorios con poca luz para imágenes radiográficas).
- **Propuesta**: tokens de dos niveles, primitivos (`blue-600`…) y semánticos (`--fg-muted`, `--bg-subtle`, `--border`, `--success`, `--danger`), declarados en `@theme` de Tailwind; validar el contraste de todos los pares de primer plano y fondo; modo oscuro en una fase posterior.

### 7.5 Iconografía
- ✅ Lucide de forma consistente y un ícono dental propio coherente con el trazo.
- ❌ Íconos dentro de cápsulas de color con brillo; el mismo ícono para "Actividad del sistema" y "Historial de cambios" (`doctora-1440-configuracion.png`); íconos decorativos repetidos en cada fila de Actividades.
- **Propuesta**: íconos de 16–20 px con trazo de 1,75, sin cápsula salvo en los KPIs, y un ícono único por concepto.

### 7.6 Espaciado y retícula
- ✅ Márgenes generosos y consistentes dentro de cada pantalla; radios grandes coherentes.
- ❌ 7 radios arbitrarios (10, 12, 14, 16, 18, 20 y 22 px); paddings de tarjeta muy amplios que reducen la densidad; altura de la barra superior variable.
- **Propuesta**: escala de espaciado de 4 px; 3 radios (6, 10 y 16 px); contenedor máximo de 1440 px con retícula de 12 columnas; modo compacto opcional.

### 7.7 Formularios
- ✅ Etiquetas visibles, marcas de obligatorio, validación Zod con mensajes en español, conservación de valores tras un error y protección de cambios sin guardar.
- ❌ Errores del servidor no asociados al campo (FUN-05); sin máscaras ni validación de cédula y teléfono (FUN-06).
- ❌ "Actividad realizada" es texto libre aunque existe un catálogo de servicios.
- ❌ El combobox de pacientes funciona bien con teclado, pero la opción carece de nombre accesible (A11Y-03).
- **Propuesta**: componente `Field` único (etiqueta, ayuda y error con `aria-describedby`); mapeo genérico de errores 422 a campos; autocompletar desde el catálogo; máscaras de cédula y teléfono.

### 7.8 Tablas y listas
- ✅ Caja y Reportes usan rejillas con cabecera clara; la paginación incremental está reutilizada.
- ❌ Citas, Actividades y Usuarios usan **tarjetas grandes** donde una tabla es más eficiente (UX-01).
- ❌ Sin ordenación por columna, columnas configurables, selección múltiple ni cabecera fija en listas largas.
- **Propuesta**: componente `DataTable` (ordenación, cabecera fija, acciones en línea, densidad, estados de vacío y carga integrados) y tarjetas solo por debajo de 768 px.

### 7.9 Modales y diálogos
- ✅ `AccessibleDialog` en 14 pantallas: atrapado de foco, Escape, devolución del foco y animación respetuosa.
- ❌ Convive con 7 `window.confirm` nativos (UX-08), que no se pueden estilizar y bloquean el hilo.
- ❌ Los formularios extensos (historial clínico) se beneficiarían de un panel lateral (*drawer*) en lugar de un modal centrado.
- **Propuesta**: `ConfirmDialog` reutilizable (con variante destructiva y texto de consecuencia) y `SidePanel` para formularios largos y para el detalle de la cita.

### 7.10 Animaciones y transiciones
- ✅ Duraciones de 0,2–0,24 s y **reduced-motion completo**.
- ❌ Animaciones infinitas decorativas (órbita y flotación del logo) y *shimmer* en el *hover* de los íconos: distraen en un uso prolongado.
- **Propuesta**: limitar el movimiento a la retroalimentación (entrada de diálogos y *toasts*, cambios de estado) y eliminar los bucles infinitos.

### 7.11 Estados de carga
- ✅ *Skeletons* en el Dashboard; `LoadingState` con `role=status`.
- ❌ `LoadingState` es solo un texto ("Cargando información…"), lo que provoca un salto de diseño cuando llega el contenido.
- **Propuesta**: *skeletons* con la forma final (filas de tabla y tarjetas) y una barra de progreso fina en la cabecera para las navegaciones.

### 7.12 Mensajes de error
- ✅ `ErrorState` con "Reintentar"; mensajes del servidor mostrados de forma segura; textos claros en español.
- ❌ La lógica de mensajes está duplicada en 12 lugares (MAN-02), con riesgo de textos inconsistentes; la sesión expirada no se comunica (FUN-04).
- **Propuesta**: un catálogo central de errores por código (401, 403, 404, 409, 422, 429, 5xx y red) con microtextos consistentes y una acción sugerida.

### 7.13 Notificaciones
- ✅ Mensajes de éxito con `role=status` ("Paciente registrado correctamente.").
- ❌ Son textos dentro de la página (no *toasts*): pueden quedar fuera de vista y no se autodescartan; no existe un centro de notificaciones (solicitudes nuevas de la app móvil).
- **Propuesta**: sistema de *toasts* accesible (`aria-live=polite`, 5 s, pausa al pasar el cursor, acción "Deshacer") y un indicador de notificaciones en la cabecera (N-19).

### 7.14 Confirmaciones
- ✅ Las eliminaciones usan diálogos propios.
- ❌ Los descartes usan `window.confirm`; "Eliminar" se muestra al mismo nivel que las acciones habituales (Usuarios).
- **Propuesta**: acciones destructivas dentro de un menú "Más", con confirmación que explique la consecuencia y, cuando el backend lo permita, borrado lógico con "Deshacer".

### 7.15 Responsive
- ✅ Sin desbordamiento horizontal a 390 y 820 px; cajón móvil; formularios a una columna.
- ❌ Odontograma con scroll interno incluso en escritorio (FUN-01); filtros que ocupan toda la primera pantalla en móvil (UX-10); el Dashboard en móvil apila los KPIs en tarjetas muy altas (`doctora-390-dashboard.png`).
- **Propuesta**: filtros plegables ("Filtros (2)") en móvil, KPIs en rejilla 2×2, odontograma adaptable por cuadrantes y barra de acciones fija en la parte inferior en móvil.

### 7.16 Accesibilidad (WCAG 2.2 AA)

| Criterio | Estado | Detalle |
|---|---|---|
| 1.3.1 Información y relaciones | ✅ | Etiquetas, regiones y encabezados correctos. |
| 1.4.3 Contraste mínimo | ❌ | A11Y-02 (grises secundarios) y página pública. |
| 1.4.11 Contraste no textual | ⚠️ | Bordes de input `#dbe6f2` sobre blanco por debajo de 3:1 (estimado; validar). |
| 2.1.1 Teclado | ✅ | Calendario y combobox operables con teclado. |
| 2.3.3 Animación por interacción | ✅ | `prefers-reduced-motion` completo. |
| 2.4.1 Saltar bloques | ✅ | "Saltar al contenido". |
| 2.4.3 Orden del foco | ⚠️ | Foco perdido tras un error de login (FUN-11). |
| 2.4.7 Foco visible | ⚠️ | Contorno débil en el login y la página pública (A11Y-04); correcto en el área administrativa. |
| 2.4.11 Foco no oculto (nuevo en 2.2) | ✅ (muestra) | No se observaron elementos con foco tapados por la cabecera. |
| 2.5.3 Etiqueta en el nombre | ❌ | A11Y-01, botón de perfil. |
| 2.5.8 Tamaño del objetivo (nuevo en 2.2) | ✅ | Objetivos ≥ 40–44 px. |
| 3.3.1 / 3.3.3 Identificación y sugerencia de errores | ⚠️ | Correcto en el cliente; los errores del servidor no se asocian al campo (FUN-05). |
| 3.3.7 Entrada redundante (nuevo en 2.2) | ✅ | No se piden datos repetidos en un mismo proceso. |
| 3.3.8 Autenticación accesible (nuevo en 2.2) | ✅ | Permite pegar la contraseña y tiene botón "Mostrar contraseña"; sin pruebas cognitivas. |
| 4.1.2 Nombre, función y valor | ⚠️ | Opción del combobox sin nombre computado (A11Y-03). |

No se realizó prueba con lector de pantalla (NVDA o JAWS); ver la §13.

### 7.17 Consistencia visual entre módulos
- ✅ Misma cabecera de página, superficies, botones primarios y secundarios y píldoras de estado.
- ❌ Tres patrones de filtro distintos: Caja (pestañas de periodo + fecha + "Aplicar"), Actividades (pestañas + mes y año + código + "Aplicar filtros" + "Limpiar") y Citas (filtros inmediatos + "Limpiar"). El botón "Crear" cambia de posición vertical entre Caja, Actividades y Usuarios.
- **Propuesta**: componente `FilterBar` único con aplicación inmediata y "Limpiar", y acción primaria siempre en la misma posición de la cabecera.

### 7.18 Facilidad de uso para el personal
- **Doctora**: el flujo de cita es completo, pero requiere ir a Citas médicas → "Ver detalles" → "Registrar datos clínicos" → "Completar" → escribir la actividad y el precio a mano. Con el catálogo con precios (N-07) y un panel de atención (N-23) se reducirían unos 4 pasos por paciente.
- **Asistente**: en la práctica no puede hacer recepción (sin agenda ni caja). Su valor actual se limita a dar de alta pacientes y consultar actividades.
- **Ambos**: no hay forma rápida de encontrar a un paciente desde cualquier pantalla (N-03), ni vista de "mi día".

---

## 8. Recomendaciones técnicas

1. **Seguridad**: expiración y limpieza de tokens (SEG-01); actualización de dependencias y Renovate o Dependabot (SEG-02); CORS restringido (SEG-03); CSP, HSTS y `frame-ancestors` (SEG-04); *timeout* y reintento acotado en Axios (SEG-05); cierre por inactividad (SEG-06).
2. **Calidad**: formateador obligatorio (Prettier u oxfmt) con un límite de ancho de línea; extraer subcomponentes de las 5 páginas más largas; centralizar `requestError`, los estados de cita y los componentes `Button`, `Field`, `ConfirmDialog`, `DataTable` y `FilterBar`.
3. **Sistema de diseño**: tokens semánticos en `@theme`; eliminar los hex arbitrarios con una regla de lint (prohibir `[#` en `className`).
4. **Pruebas y CI**: GitHub Actions con lint, tsc, Vitest, build y audit; E2E de Playwright para los 22 flujos de la §3.2 contra un backend en contenedor; job de PHPUnit con `AGENDA_TEST_PGSQL_URL` y `CLINICA_TEST_PGSQL_URL` para que las 23 pruebas de PostgreSQL dejen de omitirse.
5. **Rendimiento**: imágenes en AVIF o WebP; carga *lazy* de la página pública y del login; *preload* de la fuente.
6. **Repositorio**: sincronizar o retirar `backend-api/` de la rama frontend; documentar `.env` de QA y un `docker compose` reproducible.

---

## 9. Modernización visual 2026: dirección propuesta

**Concepto: "calma clínica".** Una interfaz que desaparece para dejar ver la información del paciente: neutra, densa sin ser abrumadora, con color reservado al significado.

| Principio | Aplicación concreta |
|---|---|
| Contenido sobre decoración | Sin imágenes de stock en el área administrativa; sin brillos, órbitas ni gradientes de fondo. Superficies blancas sobre gris muy claro, bordes de 1 px y sombras mínimas. |
| Color con significado | Neutros para la estructura; azul solo para lo interactivo y el estado activo; verde, ámbar y rojo solo para el estado clínico o financiero. |
| Densidad adaptable | Tablas compactas por defecto en escritorio (filas de 44 px), selector cómodo/compacto, tarjetas solo en móvil. |
| Jerarquía tipográfica sobria | Inter Variable, 5 tamaños, pesos ≤ 600 y cifras tabulares. |
| Paneles laterales | El detalle de la cita, del paciente o del movimiento se abre en un panel lateral sin perder la lista (patrón maestro-detalle). |
| Velocidad percibida | Ctrl+K, atajos (N = nuevo, / = buscar), actualizaciones optimistas con "Deshacer" y *skeletons* con la forma final. |
| Accesibilidad por defecto | Contraste ≥ 4,5:1, foco con 2 px sólidos y desplazamiento, objetivos ≥ 24 px (2.2) y modo oscuro en una fase posterior. |

**Rediseño por pantalla (resumen):**

| Pantalla | De | A |
|---|---|---|
| Dashboard | Imagen de héroe + 4 tarjetas | Franja "Hoy" con línea de tiempo + KPIs con tendencia + pendientes de acción |
| Agenda | Calendario mensual + lista | Vista Día/Semana por franjas (arrastrar para reprogramar) + mes como navegación |
| Citas médicas | Tarjetas grandes | Tabla compacta + panel lateral de atención (datos clínicos → completar → cobrar) |
| Paciente | Héroe oscuro + pestañas | Cabecera compacta con **alertas clínicas** (alergias), pestañas pegajosas y resumen de la última visita |
| Odontograma | Rejilla con scroll | Arcadas adaptables por cuadrante, superficies M/D/V/L/O y línea de tiempo de cambios |
| Caja | Tarjetas + rejilla | Tabla con filtros unificados, métodos de pago, cierre diario y exportación |
| Reportes | Tablas | Gráficos (barras mensuales, dona por estado), rango de fechas, comparación y exportación |
| Configuración | Solo auditoría | Ajustes de la clínica (horario, duraciones, datos fiscales) + sección "Seguridad y auditoría" |

---

## 10. Propuestas de nuevas funcionalidades

Capa: **FE** = solo frontend · **BE** = backend · **BD** = base de datos. Madurez: **Inmediata** = implementable con los contratos actuales · **Planificar** = requiere diseño, backend o BD.

| # | Funcionalidad | Valor | Prior. | Impacto | Dif. | Capa | Madurez |
|---|---|---|---|---|---|---|---|
| N-01 | Agenda Día/Semana por franjas + arrastrar para reprogramar (`PUT /agenda/{id}`) | Productividad diaria | Alta | Alto | L | FE | Inmediata |
| N-02 | Sugerir el próximo horario libre ante un 409 | Menos fricción | Media | Medio | M | FE | Inmediata |
| N-03 | Búsqueda global / Ctrl+K | Velocidad | Media | Medio | M | FE | Inmediata |
| N-04 | Exportación CSV/PDF de Caja y Reportes | Contabilidad | Media | Alto | M | FE | Inmediata |
| N-05 | Gráficos en Reportes y Dashboard | Decisión | Media | Medio | M | FE | Inmediata |
| N-06 | Expediente imprimible | Atención | Baja | Medio | M | FE | Inmediata |
| N-20 | Cierre por inactividad con aviso | Privacidad | Alta | Medio | S | FE | Inmediata |
| N-23 | **Panel de atención** de la cita (datos clínicos → completar → cobro en un solo panel) | Ahorra unos 4 pasos por paciente | Alta | Alto | M | FE | Inmediata |
| N-07 | Catálogo con precio y duración → autocompletado al completar o agendar | Cobros coherentes | Alta | Alto | M | BE + BD | Planificar |
| N-08 | Agenda para la asistente (sin la parte clínica) | Recepción real | Alta | Alto | M | BE | Planificar |
| N-15 | Alergias, alertas médicas, contacto de emergencia y correo del paciente | Seguridad del paciente | Alta | Alto | M | BE + BD | Planificar |
| N-10 | Pagos parciales, método de pago, saldo por paciente, comprobante y cierre de caja | Finanzas reales | Alta | Alto | L | BE + BD | Planificar |
| N-09 | Recordatorios automáticos (WhatsApp, SMS o correo) y confirmación | Menos inasistencias | Alta | Alto | L | BE + BD + cola | Planificar |
| N-21 | Trazabilidad de **accesos** al expediente (lecturas) | Cumplimiento (LOPDP Ecuador) | Media | Alto | M | BE + BD | Planificar |
| N-24 | Configuración de la clínica (horario laboral, duraciones por defecto, datos fiscales) | Base para N-01, N-07 y N-11 | Media | Medio | M | BE + BD | Planificar |
| N-12 | Diagnósticos CIE-10/CIE-11 y plantillas de tratamiento | Calidad clínica | Media | Medio | L | BE + BD | Planificar |
| N-13 | Odontograma por superficies, dentición temporal e histórico versionado | Precisión clínica | Media | Alto | L | FE + BE + BD | Planificar |
| N-14 | Plan de tratamiento por fases con presupuesto | Conversión | Media | Alto | L | BE + BD | Planificar |
| N-16 | Consentimientos informados con firma | Legal | Media | Medio | L | BE + BD | Planificar |
| N-19 | Notificaciones en la app (solicitudes de la app móvil) | Reactividad | Media | Medio | M | FE + BE | Planificar |
| N-22 | 2FA (TOTP) para la doctora | Seguridad | Media | Medio | M | FE + BE + BD | Planificar |
| N-11 | Facturación electrónica SRI | Cumplimiento | Media | Alto | XL | BE + BD + integración | Planificar |
| N-17 | Lista de espera y reasignación de huecos | Ocupación | Baja | Medio | M | BE + BD | Planificar |
| N-18 | Inventario de insumos con alertas | Operación | Baja | Medio | L | BE + BD | Planificar |

Ninguna duplica funciones existentes. Se descartaron a propósito las recetas y plantillas (retiradas por el backend oficial) y los WebSockets (eliminados en `origin/backend`; N-19 puede empezar con sondeo periódico).

---

## 11. Plan de implementación por etapas

| Etapa | Objetivo | Contenido | Depende de | Esfuerzo | Criterio de salida |
|---|---|---|---|---|---|
| **0. Estabilizar y asegurar** | Cerrar riesgos | SEG-01, 02, 03, 04, 05 · FUN-01, 02, 03, 04, 11 · A11Y-01, 02 · MAN-08 (CI mínima) · FUN-12 | Coordinación con el equipo backend para SEG-01, SEG-03 y FUN-02 | 5–7 días | `npm audit` sin altas; CI verde; las 32 piezas visibles a 1280 px; axe sin violaciones serias; tokens con expiración |
| **1. Fundaciones** | Mantenibilidad | MAN-01 a 07 · tokens de diseño · `Button`, `Field`, `ConfirmDialog`, `DataTable`, `FilterBar` · UX-08 · E2E de los 22 flujos · REN-01, 02 | Etapa 0 (CI) | 2–3 semanas | 0 líneas de más de 200 caracteres; 0 hex arbitrarios; 0 `window.confirm`; E2E en la CI |
| **2. Modernización UX** | Eficiencia diaria | UX-01 a 07, 09, 10, 12–14 · N-01, 02, 03, 04, 05, 20, 23 · A11Y-03, 04 | Etapa 1 (componentes) | 3–4 semanas | Prueba con usuarias reales (doctora y asistente): tiempo por cita reducido ≥ 30 % |
| **3. Dominio clínico y financiero** | Producto competitivo | N-07, 08, 15, 10, 09, 21, 24 · FUN-06, 07 · UX-11 | Backend + BD (migraciones), Etapa 2 | 1–2 meses | Flujo recepción → atención → cobro → comprobante completo |
| **4. Diferenciación** | Mercado | N-11, 12, 13, 14, 16, 19, 22, 17, 18 · SEG-07 | Etapa 3, decisiones de producto y legales | 2–4 meses | Hoja de ruta validada con la clínica |

---

## 12. Mejoras rápidas de alto impacto (< 1 día cada una)

| # | Mejora | IDs | Capa |
|---|---|---|---|
| 1 | Expiración de tokens + `sanctum:prune-expired` | SEG-01 | BE |
| 2 | `npm audit fix` (zod, follow-redirects) | SEG-02 | FE |
| 3 | Odontograma sin scroll (arcadas adaptables) | FUN-01 | FE |
| 4 | Sesión expirada → `/acceso` con mensaje y ruta de retorno | FUN-04 | FE |
| 5 | `aria-label` del perfil con el nombre visible + grises con contraste ≥ 4,5:1 | A11Y-01, 02 | FE |
| 6 | `timeout` en Axios + cierre por inactividad | SEG-05, 06 | FE |
| 7 | CSP, HSTS y `frame-ancestors` en `vercel.json` | SEG-04 | INF |
| 8 | Seeder con `email_verified_at` | FUN-02 | BE |
| 9 | Imagen del Dashboard a AVIF (o quitarla) | REN-01 | FE |
| 10 | Pluralización, foco del login y errores 422 en el campo | FUN-10, 11, 05 | FE |

---

## 13. Limitaciones de las pruebas

### 13.1 Limitaciones generales
1. **Capturas por la extensión de Chrome**: fallaron siempre con *timeout* de CDP (`Page.captureScreenshot`). Navegación, interacción, JS, consola y red sí funcionaron. Las capturas se hicieron con Playwright sobre el Chrome instalado (mismo motor).
2. **Funciones no verificadas en escritura**: CRUD de usuarios, subida y descarga de evidencias, guardado del odontograma, edición del historial, recuperación de contraseña (el correo estaba deshabilitado), foto de perfil, reprogramar, cancelar y eliminar. Sus notas son provisionales y **no se declaran aprobadas**.
3. **Servicios externos sustituidos**: el FTP se reemplazó por un disco local y Brevo se desactivó. No se probó la conectividad real con el servidor FTP de la clínica ni el envío de correo.
4. **Tiempos medidos en modo desarrollo** (Vite dev, 1–4 s por ruta): **no representan producción**. No se ejecutó Lighthouse sobre un build de producción, porque el build local incrusta la URL de Render desde `.env.local` y se decidió no tocar ese backend.
5. **Un solo motor de navegador** (Chromium). No se probaron Firefox ni Safari, ni dispositivos táctiles reales.
6. **Accesibilidad**: solo axe automatizado e inspección del DOM, sin lector de pantalla. Axe detecta aproximadamente entre el 30 y el 40 % de los problemas WCAG.
7. **Sin pruebas de carga ni de concurrencia en la UI**. La concurrencia del backend sí se probó (§13.2).
8. **Fechas de los datos sembrados**: mi script calculó "hoy" en UTC (las citas sembradas quedaron el 25/11). No afecta las conclusiones; la cita de "hoy" se creó desde la UI.
9. **Rate limit**: el primer recorrido de la doctora recibió un 429 por mis inicios de sesión repetidos (esperado); se repitió tras la ventana de 60 s.
10. **Base QA nueva**: los resultados no reflejan el volumen ni la calidad de los datos de producción (paginación con miles de pacientes, datos heredados del odontograma, etc.).

### 13.2 Las 23 pruebas omitidas del backend
- **Qué son**: pruebas de integración **opcionales que solo corren en PostgreSQL**. Se omiten a propósito cuando no se definen variables de entorno, porque la suite estándar usa SQLite en memoria (`phpunit.xml`).
  - 19 en `tests/Feature/AgendaConcurrenciaTest.php`: carreras de disponibilidad, restricción `EXCLUDE` contra solapamientos, transacciones concurrentes y solicitudes pendientes duplicadas. Requieren `AGENDA_TEST_PGSQL_URL` y, cuatro de ellas, la extensión `pgsql`.
  - 4 en `tests/Feature/EsquemasTrazabilidadTest.php`: organización por esquemas, trazabilidad con usuario, IP y valores anteriores, ausencia de contraseñas en el historial e inmutabilidad del historial. Requieren `CLINICA_TEST_PGSQL_URL` apuntando a una BD cuyo nombre termine en `_test`.
- **Qué hice**: las ejecuté en una base desechable `clinica_test` del clúster temporal. **Resultado: 22 ✅ / 1 ❌** (`evidencias/salida-phpunit-postgres-23.txt`).
- **La falla**: `test_race_after_availability_check_returns_409_without_partial_changes`, conjunto de datos `crearCitaMedica`, con `SQLSTATE[42703] column "nombre_reserva" does not exist`. La prueba crea su propio esquema aplicando una **lista fija de migraciones** que no incluye `2026_11_10_202239_add_nombre_reserva_to_agenda_table.php`. **Es un desfase del *fixture* de la prueba, no un defecto de producción**: con todas las migraciones, crear citas funcionó en la UI y en la API (casos 9 y 10 de la §3.2).
- **Implicación**: en el flujo normal del equipo, estas 23 pruebas no se ejecutan nunca, y por eso el desfase pasó inadvertido. Recomendación: un job de CI con PostgreSQL (MAN-08) y actualizar la lista de migraciones del *fixture* (FUN-12).

### 13.3 Backend local (`backend-api/` en la rama `frontend-web`) frente a `origin/backend`
- Divergen desde el *merge-base* `efe82f3`: **44 archivos, +1933 / −2698 líneas** (`evidencias/backend-local-vs-origin.txt`).
- **Solo en la copia local (obsoleto)**: recetas y plantillas (`RecetaController`, `PlantillaRecetaController`, `RecetaService`, modelos y rutas `/recetas`, `/plantillas-receta` y `/paciente/mis-recetas`), WebSockets con Reverb (`config/reverb.php`, `broadcasting.php`, `routes/channels.php`, `echo.js`) y `RecetasTest`.
- **Solo en `origin/backend` (lo que espera el frontend)**:
  - 3 migraciones: `add_nombre_reserva_to_agenda` (reservas sin ficha), `make_paciente_id_nullable_in_actividades` y `drop_recetas_tables`;
  - `AgendaObserver` y los eventos de cita (`CitaCambioEstado`, `RegistrarEventoDeCita`, `EventosCitaTest`);
  - una refactorización profunda de `AgendaService` (unas 1100 líneas cambiadas), `ActividadService` y `PacienteService`.
- **Consecuencia práctica**: con el `backend-api/` local, funciones del frontend como "Nueva reserva sin registro" y las actividades sin paciente fallarían. Por eso **todas las pruebas se hicieron contra `origin/backend`**, y por eso FUN-03 es de prioridad alta.

---

## 14. Verificación de integridad (sin modificaciones al código)

Evidencia: `evidencias/verificacion-integridad.txt`.

| Comprobación | Resultado |
|---|---|
| Rama | `frontend-web` (sin cambios de rama) |
| HEAD | `a1e1d12` (sin commits nuevos; sin push) |
| `git status --short` | Solo `?? frontend-web/docs/auditoria-2026/` (carpeta nueva de este informe) |
| `git diff --stat HEAD` | **Vacío**: ningún archivo versionado modificado |
| `git stash list` | 0 entradas |
| `.env.local` | Última modificación 23/11/2026 23:14, anterior a la sesión: no se tocó |
| `dist/` | Última modificación 23/11/2026 23:02: el build se generó en un directorio temporal |
| Archivos de `frontend-web/` y `backend-api/` modificados durante la sesión (sin contar `node_modules` ni este informe) | Ninguno |
| Dependencias | Sin instalaciones ni actualizaciones en el proyecto; Playwright y Composer se instalaron solo en directorios temporales |

**Únicos efectos colaterales, todos fuera del código fuente:**
- `tsc -b` actualizó su caché incremental en `frontend-web/node_modules/.tmp/*.tsbuildinfo` (ignorado por git, regenerable).
- `git fetch origin` actualizó las referencias remotas `origin/*` para comparar con `origin/backend`, sin alterar ramas locales ni el árbol de trabajo.
- El entorno temporal (clúster PostgreSQL, copia del backend, servidores) vive fuera del repositorio y está detenido.

---

## 15. Recomendación: qué implementar primero

**Prioridad inmediata (Etapa 0, unos 5–7 días, en este orden):**

1. **SEG-01 (backend): expiración y limpieza de tokens.** Es el mayor riesgo real: datos de salud accesibles indefinidamente con un token filtrado. Cambio pequeño y de alto impacto.
2. **SEG-02: actualizar `zod` y `follow-redirects`.** Cierra dos vulnerabilidades altas con riesgo mínimo de regresión (las 458 pruebas lo validarán).
3. **FUN-01: odontograma sin piezas ocultas.** Es el único defecto con consecuencia clínica directa observado en la UI.
4. **FUN-03 + FUN-02: alinear `backend-api/` con `origin/backend` y corregir el seeder.** Evita que cualquier instalación o desarrollo se haga contra un contrato equivocado o quede sin acceso.
5. **FUN-04 + FUN-11 + A11Y-01/02: sesión expirada, foco y accesibilidad sistémica.** Cambios pequeños con efecto en todas las pantallas.
6. **MAN-08: CI mínima** (lint, tsc, test, build y audit, y PHPUnit con PostgreSQL) **antes** del refactor de la Etapa 1, para que este se haga con red de seguridad.

**Después:** la Etapa 1 (fundaciones y sistema de diseño) antes que cualquier rediseño visual. Rediseñar sobre páginas con líneas de más de 1000 caracteres y 155 colores sueltos multiplicaría el coste y el riesgo. Entre las funciones nuevas, las de mejor relación valor/esfuerzo sin tocar el backend son **N-23 (panel de atención)**, **N-01 (agenda por franjas)** y **N-20 (inactividad)**. Con el backend, las primeras deberían ser **N-07 (catálogo con precios)**, **N-08 (agenda para la asistente)** y **N-15 (alertas clínicas)**.

---

## 16. Valoración del nivel alcanzable

| Escenario | Nota | Nivel |
|---|---|---|
| Actual | **7,0** | Funcional e integrado, con riesgos de seguridad y deuda de mantenimiento |
| Tras las etapas 0–1 | **8,0** | Robusto, seguro y mantenible; apto para operar en una clínica real |
| Tras la etapa 2 | **8,5** | Moderno, eficiente y comparable a soluciones SaaS dentales regionales |
| Tras las etapas 3–4 | **9,0–9,5** | Competitivo en 2026: finanzas, recordatorios, codificación clínica y trazabilidad completa |

---

## 17. Anexos

### 17.1 Índice de evidencias (`evidencias/`)

| Archivo(s) | Contenido |
|---|---|
| `doctora-1440-*.png` (17) | Recorrido de la doctora en escritorio |
| `asistente-1440-*.png` (15) | Recorrido de la asistente y restricciones por rol |
| `doctora-390-*.png` (10) / `doctora-820-*.png` (7) | Móvil y tablet |
| `hallazgo-odontograma-1440.png` | FUN-01 |
| `walk-report-doctora-escritorio-axe.json` | Rutas, tiempos, H1, alertas, desbordamiento, axe y API (doctora) |
| `walk-report-asistente-movil-tablet.json` | Igual para asistente, móvil y tablet (incluye el 429) |
| `salida-lint/tsc/test/build/audit/outdated.txt` | Herramientas del frontend |
| `salida-phpunit.txt` | Suite estándar del backend (177 pruebas) |
| `salida-phpunit-postgres-23.txt` | Las 23 pruebas exclusivas de PostgreSQL (22 ✅ / 1 ❌) |
| `backend-local-vs-origin.txt` | Diferencias entre `backend-api/` y `origin/backend` |
| `verificacion-integridad.txt` | Prueba de que no se modificó el código |
| `seed-log-datos-ficticios.txt` | Siembra de datos ficticios |

Total: 63 archivos, unos 19 MB. Antes de versionar las capturas conviene comprimirlas o guardarlas como artefactos de CI.

### 17.2 Correcciones respecto a la versión v1 de este informe
- **`Button.tsx` no es código muerto**: lo usa `ErrorState` mediante la importación relativa `../ui/Button`, que mi búsqueda inicial no detectó. Solo `FormField.tsx` carece de uso. MAN-03 se reformuló.
- **SEG-01 se elevó de Alta a Crítica**: es un sistema con datos de salud y la expiración indefinida no tiene mitigación compensatoria.
- **Las 23 pruebas omitidas ya se ejecutaron** (22/23) y se añadió FUN-12.
- Se añadieron el impacto y la capa a todos los hallazgos, la auditoría UX/UI por aspecto (§7), la dirección visual 2026 (§9), N-23 y N-24, y las secciones de limitaciones (§13) e integridad (§14).
