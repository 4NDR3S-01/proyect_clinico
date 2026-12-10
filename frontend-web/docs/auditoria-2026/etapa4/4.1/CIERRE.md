# Cierre de la Etapa 4.1: Agenda y Citas médicas (informe definitivo)

| Dato | Valor |
|---|---|
| Fecha | 25 y 26 de noviembre de 2026 (dos sesiones: implementación y revisión final) |
| Rama | `frontend-web` (sin commits, push ni cambios de rama) |
| Alcance | Solo `frontend-web`. `git status`: **0 cambios fuera de `frontend-web/`**. Del backend solo se leyeron las rutas y `ReporteService` |
| Línea base | Cierre de la Etapa 3: **549/549** pruebas |
| Respaldo de la línea base | `respaldo-linea-base/linea-base-etapa3.tar.gz` (5 MB, tomado antes de modificar archivos: `src/`, `public/`, configuración y `package*.json`). Una copia expandida sirvió como versión «antes» (puerto 5181) |
| Base de diseño | Sistema de diseño de las Etapas 2 y 3 (`tokens.css`, `components.css`, `Button`/`buttonClassName`, `StatusBadge`, `AccessibleDialog`, `EmptyState`, `ErrorState`, `LoadingState`) |

## Resumen ejecutivo

**La Etapa 4.1 está completada.** Agenda y Citas médicas se modernizaron sin cambiar endpoints, contratos, permisos, reglas de negocio, validaciones ni claves de consulta, y se conservan todas las funciones y animaciones.

| Validación (código definitivo) | Resultado real |
|---|---|
| oxlint | ✅ 0 errores. **0 avisos en el código de la etapa.** Queda 1 aviso preexistente en `docs/auditoria-2026/etapa3/resultados/reg3.cjs` (no tocado) |
| TypeScript (`tsc -b`) | ✅ 0 errores |
| Vitest | ✅ **573/573** en 58 archivos: las **549 de la línea base sin cambios** (ningún archivo de prueba existente modificado) + **24 nuevas** (ver la nota) |
| Build (directorio temporal, sin tocar `dist/`) | ✅ JS principal 606,63 kB (gzip 189,95); CSS 107,23 kB (gzip 22,24). `AgendaPage` 35,26 kB y `MedicalAppointmentsPage` 41,46 kB, cargados bajo demanda |
| Axe (WCAG 2.0/2.1/2.2 A/AA), 63 vistas | ✅ Antes: **22 vistas y 109 nodos** (`color-contrast` 22, `definition-list` 12, `dlitem` 12). Después: **0** |
| Anchos 375 · 768 · 1024 · 1280 · 1440 · 1920 | ✅ Sin desbordamiento horizontal en las 63 capturas de cada versión |
| Flujos reales contra el backend aislado | ✅ **29/29** principales + **27/27** complementarios |
| Claude in Chrome | ✅ Verificación por DOM y estilos calculados (§3.3) |
| Errores JS y respuestas 5xx reales | ✅ 0 (los 500 de §3.2 se simularon en el navegador y se excluyen) |
| Texto < 12 px (63 vistas) | 112 → 112. No se añadió ninguno |

> **Nota sobre Vitest:** en la penúltima ejecución completa falló 1 prueba de `ActivitiesPage.test.tsx` («closes Editar actividad with a local exit transition…»), un módulo **idéntico a la línea base** (`diff` vacío). Aislada pasó 5 de 5 veces y la suite completa repetida dio 573/573. Es la misma intermitencia por tiempos que documentó la Etapa 3 (máquina con Vite ×2, PHP y PostgreSQL). Se conservan `resultados/vitest-intento1-fallo-intermitente.txt` y `resultados/vitest.txt`.

---

## 1. Revisión solicitada en la segunda sesión

| Punto | Resultado |
|---|---|
| **Residuo `import_placeholder`** en `AgendaPage.tsx` | No existía: la línea se había sustituido por un alias válido (`const range = timeRange`), que se eliminó. `timeRange` vive ahora en `agendaDisplay.ts` (para cumplir la regla *fast refresh*) y `AgendaScheduleHints.tsx` solo exporta componentes. `grep import_placeholder` devuelve 0 resultados |
| TypeScript y pruebas de Agenda tras la refactorización | ✅ `tsc -b` 0 errores; `src/features/agenda` 64/64 |
| **Avisos de horarios ocupados con información válida**, también al reprogramar a otro mes | **Corregido.** Antes, el aviso usaba solo el mes cargado y, sin datos (carga, error u otro mes), habría mostrado «todo el horario está libre». Nuevo hook `useDaySchedule(date, ignoreId)`: lee el mes **de la fecha elegida** con la caché existente (misma clave `['agenda', mes, año]`, mismo `GET /agenda?mes&anio`) y devuelve `ready`, `loading`, `not-loaded` o `unavailable`. Solo `ready` muestra horarios o «libre». En los demás casos se indica «Los horarios de ese mes aún no están cargados» / «No fue posible consultar…», con el botón **«Consultar horarios de este día»** o **«Reintentar consulta»**, y el aviso de duración añade «Disponibilidad sin comprobar en pantalla». Se aplica en Agendar, Editar (Agenda), Reprogramar y Programar solicitud (Citas) |
| Por qué la consulta de otro mes es bajo demanda | Dos pruebas de la línea base (`programs a real pending request…` y `shows backend 422 from programming…`) fijan que programar una solicitud **no** hace lecturas adicionales de la agenda. Una consulta automática las rompía, y no se modificaron. El mes visible se muestra al instante desde la caché |
| **Aislamiento de selectores CSS** | El atributo genérico `data-tone` (que también usa el Dashboard en `.dashboard-metric`) se renombró a **`data-agenda-tone`**, y las variables a `--agenda-tone*`, con alcance limitado a `.agenda-tones`. Todas las reglas de `agenda.css` y `medical-appointments.css` empiezan por `.agenda-`, `.medical-` o `.admin-dialog-panel` limitado a sus propios diálogos (`:has(.medical-…)` o `[aria-labelledby="agenda-…"]`). Una prueba automática lo verifica. En Chrome, la métrica del Dashboard conserva `--metric-accent: #2775e8` y no hereda variables de Agenda |
| **Animaciones** (en especial Año → Mes → Días) | ✅ `agenda-view-in` 0,3 s, `agenda-choice-in`, `agenda-day-in` 0,2 s, `agenda-dialog-in` 0,25 s, `medical-panel-enter/exit` 0,29 s, `medical-tab-enter` 0,225 s y `medical-dialog-enter`. Con `prefers-reduced-motion` se desactivan (verificado en Playwright y en Chrome) |
| **Scroll vertical independiente** del registro mensual, sin scroll horizontal | ✅ A 1280, 1440 y 1920 px: `overflow-y: auto`, contenido desplazable, `scrollTop` 400 sin mover la página y `scrollWidth ≤ innerWidth`. Por debajo de 1280 px el registro fluye con la página, como en la línea base |
| Contraste y semántica (axe) | ✅ 0 violaciones en las 63 vistas (§4) |

Defectos adicionales detectados y corregidos en esta revisión:
- **El panel de detalle se reabría solo** (comportamiento heredado de la línea base): tras reprogramar una cita a otro mes, el identificador seleccionado quedaba guardado y el panel aparecía al cambiar a ese mes. Ahora la selección se olvida cuando la cita sale de la vista.
- **Mayúsculas iniciales en la fecha** de la ficha «horario actual» («26 De Noviembre De 2026»): `capitalize` se limita al día de la semana.

## 2. Decisiones de diseño

### 2.1 Agenda (`AgendaPage.tsx`, `agenda.css`)
- **Columna lateral con calendario + «Resumen del mes»** (Programadas, Completadas, Canceladas, Actividades personales y «Hoy: N registros · próxima cita»). Entre 768 y 1279 px se colocan lado a lado, lo que elimina el espacio vacío de la línea base. Desde 1280 px se apilan y el registro queda a la derecha con altura sincronizada.
- **Indicadores por día:** hasta 3 puntos según el tipo y el estado, y «+» si hay más. «Hoy» con contorno y el día seleccionado con relleno. El nombre accesible del día no cambia.
- **Registro mensual como línea de tiempo:** inicio y fin, carril de color, tipo con icono y **duración**, título, paciente con código, `StatusBadge` y canceladas tachadas. Cabeceras de día fijas dentro del scroll, con la etiqueta «Hoy». Menú «⋯» con iconos que se cierra con Escape o con un clic fuera.
- **Botón «Programar cita»** en la cabecera (solo para la doctora). Abre **el mismo diálogo** para el día seleccionado, hoy o el día 1 del mes visible.
- **Formulario de programación:**
  - El tipo de registro y el origen del paciente pasan a un control segmentado **con estado activo visible**. Antes, `admin-secondary` ocultaba `aria-pressed` y no se sabía qué opción estaba elegida.
  - Ficha de fecha con los **horarios ocupados**, calculados con los registros que bloquean agenda (personales, programadas y completadas: el criterio de la restricción `EXCLUDE`).
  - Duración y **aviso preventivo de cruce, que no bloquea el guardado**: el backend decide y se verificaron 409 reales.
- **Editar y eliminar:** ficha «tipo · horario actual», horarios ocupados de la nueva fecha (también de otro mes), confirmación compacta con aviso destructivo y botón `danger`.
- **Estados:** skeleton accesible al cargar, `ErrorState` con «Reintentar», estado vacío con indicación y éxito con icono.

### 2.2 Citas médicas (`MedicalAppointmentsPage.tsx`, `medical-appointments.css`)
- **Densidad:**
  - Desde 1280 px, **filas de tabla** (Horario · Paciente · Motivo · Estado · Acciones) con cabecera alineada (desfase de ±1 px medido en Chrome). Entre 640 y 1279 px, tarjetas de 2 columnas; en móvil, apiladas.
  - Se eliminó el scroll anidado de unos 330 px: en el mismo espacio se ven unas 12 citas en lugar de 3.
- **Información clínica en la fila:** motivo, avatar con iniciales, código, chip «Reserva sin registro» y etiqueta «Hoy».
- **Accesos por estado** en la cabecera (Todas, Programadas, Completadas y Canceladas, con contador y `aria-pressed`). Filtran en local, sincronizados con el `select` y sin consultas nuevas.
- **Filtros en móvil:** quedan visibles el buscador y el botón «Mostrar filtros» (`aria-expanded`, `aria-controls` y contador de filtros activos). Desde 768 px todos los filtros están siempre visibles.
- **Pestañas segmentadas:** el contador activo pasa a azul sobre blanco (corrige `color-contrast`) y las solicitudes pendientes se resaltan.
- **Panel de detalle:**
  - `dl > div > (dt, dd)` válido, que corrige `definition-list` y `dlitem`.
  - Ficha del paciente con estado, fecha con día de la semana y horario con duración.
  - Pie jerarquizado: acción principal, «Editar datos clínicos», **«Reprogramar cita»** y «Cancelar cita» en `danger-outline`.
- **Diálogos:**
  - Cancelar y eliminar son compactos, con la ficha de la cita y su efecto: «su horario se liberará» / «no se puede deshacer».
  - Reprogramar y Programar solicitud muestran los horarios ocupados de la fecha elegida.
  - Completar muestra un aviso informativo y el prefijo «$» fuera de la etiqueta.
- **Estado vacío** con «Quitar filtros», que conserva el mes.

### 2.3 Código compartido (sin lógica de negocio)
- `agendaDisplay.ts`: `entryTone`, `durationMinutes`, `formatDuration`, `initialsOf`, `weekdayOf` (UTC), `summarizeEntries`, `blocksSchedule` y `timeRange`.
- `useDaySchedule.ts`: horarios ocupados de una fecha con la caché del mes y lectura bajo demanda.
- `AgendaScheduleHints.tsx`: `ScheduleHint` y `BusySlots`.

## 3. Verificación funcional

Entorno: copia del backend de las etapas anteriores, sin cambios. **PostgreSQL 17 desechable** (127.0.0.1:55432) y Vite en 5180 (después) y 5181 (antes). Datos **100 % ficticios**:
- `resultados/seed41.php`: 6 pacientes, 13 citas en varios estados, actividades y personales.
- 4 solicitudes pendientes insertadas por SQL en la base desechable, en dos tandas de 2.
- `resultados/cleanup.php`: elimina por API los restos de los flujos.

### 3.1 Flujos principales (`resultados/flows41.cjs`, 29/29, `capturas/flujos/`)
Se probó:
- **Programar** desde «Programar cita» (`POST /agenda/cita-medica → 201`).
- **Conflicto** con aviso preventivo y rechazo real (`POST → 409`, «Ese horario ya se encuentra ocupado.»).
- **Dashboard** «Citas programadas» +1.
- **Reprogramar** desde la Agenda (`PUT /agenda/{id} → 200`).
- **Consulta** y **reprogramación desde el detalle** (`PUT → 200`).
- **Cancelar** (`PUT /agenda/{id}/cancelar → 200`): estado «Cancelada», sin más acciones y Dashboard −1.
- **Programar solicitud** (`PUT /agenda/solicitud/{id}/programar → 200`): pendientes −1.
- Las 5 animaciones y el movimiento reducido.
- **Asistente**: sin Agenda ni Citas en el menú, acceso por URL denegado y 0 peticiones a `/api/agenda`.

### 3.2 Flujos complementarios (`resultados/flows41b.cjs`, 27/27, `capturas/flujos-complementarios/`)
| Bloque | Comprobado |
|---|---|
| Scroll | Registro mensual con scroll propio y sin scroll horizontal a 1280, 1440 y 1920 px |
| **Otro mes (Agenda)** | Al cambiar la fecha a diciembre: «Los horarios de ese mes aún no están cargados» y **nunca «libre»**. «Consultar horarios de este día» muestra el registro real 09:00–09:30, con aviso de cruce. El backend responde **409** y el diálogo conserva el mensaje. Con 10:00, **200**: la cita sale de noviembre y aparece el 2 de diciembre |
| Dashboard | +1 al programar hoy y −1 al mover la cita a otro mes |
| **Eliminar (Agenda)** | `DELETE /agenda/{id} → 200`; el registro desaparece |
| **Otro mes (Citas)** | Reprogramar desde el detalle hacia el 3 de diciembre: sin afirmar disponibilidad hasta consultar, luego el resultado real. La cita sale del mes actual y aparece en diciembre |
| **Eliminar (Citas)** | Desde el menú «⋯ › Eliminar › Confirmar» (`DELETE → 200`) |
| **Error 500 en escritura** (simulado en el navegador) | Cancelar: mensaje «No fue posible completar la operación…», el diálogo sigue abierto y el estado no cambia |
| **Carga y error 500 de lectura** (simulados) | En Agenda y Citas: skeleton accesible («Cargando agenda…», «Cargando citas médicas…»), estado de error con «Reintentar», y «Reintentar» recupera los datos |
| Tablet y móvil | 768 y 375 px: detalle de cita y diálogo de programación sin scroll horizontal |

### 3.3 Claude in Chrome (`capturas/claude-in-chrome.json`)
Chrome del equipo a 1707 px, versión después, con la sesión ficticia de la doctora:
- **Agenda:** botón «Programar cita», resumen del mes con datos reales, 9 grupos y 17 filas, tonos `completed/personal/cancelled/scheduled` y **0 elementos con `data-tone` sin prefijo**. La lista tiene `overflow-y: auto` con scroll propio, sin scroll horizontal, y la animación `agenda-view-in` está activa.
- **Citas médicas:** 15 filas, columnas de fila y cabecera alineadas, atajos «Todas 15 · Programadas 11 · Completadas 2 · Canceladas 2», el botón de filtros oculto en escritorio y sin scroll horizontal.
- **Dashboard:** sin interferencias de estilos.
- La captura de pantalla de la extensión funcionó. Las capturas de evidencia son de Playwright con el canal Chrome.

## 4. Evidencias visuales

| Carpeta | Contenido |
|---|---|
| `capturas/antes/`, `capturas/despues/` | 63 capturas por versión **con los mismos datos y el reloj fijo** (25-11-2026 10:30). Las dos páginas en 6 anchos (página completa). En 375, 768 y 1440: selector de años y meses, agendar (vacío y con validación), menú, editar, eliminar, detalle (completada y programada), cancelar, datos clínicos, reprogramar, solicitudes y programar solicitud. A 1440: vacío, cargando y error. Asistente a 375/1440. `reporte.json` con axe, desbordamiento, alturas y texto < 12 px |
| `capturas/comparativas/` | **25** composiciones «antes · después» al 50 %: las dos páginas en los 6 anchos, agendar (1440/375), editar, eliminar, detalle (1440/375), cancelar, reprogramar, programar solicitud, solicitudes, vacío, cargando y error |
| `capturas/flujos/`, `capturas/flujos-complementarios/` | Pasos de los flujos (incluidos el aviso «no cargado» de otro mes, el cruce, el 409 y el error 500), `flujos.json` y `flujos-complementarios.json` |
| `resultados/` | lint, tsc, vitest (más el intento con el fallo intermitente) y build, y los scripts `cap41.cjs`, `flows41.cjs`, `flows41b.cjs`, `sbs.cjs`, `seed41.php` y `cleanup.php`. La contraseña ficticia se lee de `QA_PASSWORD` |

**Axe antes → después** (mismas 63 vistas): `color-contrast` en el contador de la pestaña activa (22 → 0); `definition-list` y `dlitem` en el panel de detalle (12 → 0). La Etapa 3 informó 0 porque solo midió la vista inicial de Citas a 1440 px.

## 5. Pruebas nuevas (24)

| Archivo | Pruebas | Cobertura |
|---|---|---|
| `src/features/agenda/stage41Agenda.test.tsx` | 12 | Utilidades; resumen del mes y puntos por tono; fila con rango, duración y estado; «Programar cita» abre el flujo existente; oculto para la asistente; horarios ocupados, control segmentado y aviso de cruce **sin bloquear el `POST`**; menú que se cierra con Escape y con un clic fuera; eliminación con el horario y el mismo endpoint; **otro mes: «no cargados», nunca «libre», 0 lecturas automáticas, consulta bajo demanda `(12, 2026)` y cruce real**; **fallo de la consulta con «Reintentar consulta»**; **aislamiento CSS** de los dos archivos (2) |
| `src/features/medical-appointments/stage41MedicalAppointments.test.tsx` | 12 | Accesos por estado sincronizados y sin consultas; filtros plegables; filas con tono; `dl` válido y «Reprogramar cita»; sin acciones para completadas; aviso de cruce al reprogramar con el mismo `PUT`; confirmación de cancelación; «Quitar filtros» conserva el mes; solicitudes resaltadas; **programar solicitud sin lectura automática y con consulta explícita**; **horarios del mes en caché excluyendo la propia cita, sin consultas**; **la selección se olvida cuando la cita sale de la vista** |

## 6. Archivos modificados

| Tipo | Archivos |
|---|---|
| Producción, modificados (4) | `src/features/agenda/AgendaPage.tsx`, `src/features/agenda/agenda.css`, `src/features/medical-appointments/MedicalAppointmentsPage.tsx`, `src/features/medical-appointments/medical-appointments.css` |
| Producción, nuevos (3) | `src/features/agenda/agendaDisplay.ts`, `src/features/agenda/useDaySchedule.ts`, `src/features/agenda/AgendaScheduleHints.tsx` |
| Pruebas nuevas (2) | `src/features/agenda/stage41Agenda.test.tsx`, `src/features/medical-appointments/stage41MedicalAppointments.test.tsx` |
| Documentación | `docs/auditoria-2026/etapa4/4.1/` y una entrada en `docs/auditoria-2026/AVANCE.md` |

Comparado con la línea base (`diff -rq`), ningún otro archivo de `src/` cambió, y `package.json` y `package-lock.json` son idénticos. Sin cambios en `agendaService.ts`, esquemas Zod, endpoints, rutas, permisos (`roleAccess.ts`), componentes compartidos ni estilos globales. El CSS principal sube 0,92 kB (de 106,31 a 107,23 kB) por las utilidades de Tailwind nuevas.

## 7. Limitaciones y aspectos no verificados

1. **Otro mes bajo demanda:** sus horarios ocupados requieren pulsar «Consultar horarios de este día». Es una decisión deliberada para respetar las pruebas de la línea base, que prohíben lecturas extra al programar (§1). El aviso de cruce es informativo: la disponibilidad la decide siempre el backend (409 verificado).
2. **Errores del servidor simulados:** los 500 se simularon interceptando las peticiones en el navegador, porque el backend original no se modificó para provocarlos. Los 409 sí son reales.
3. **Datos auxiliares del entorno aislado:** las solicitudes pendientes se insertaron por SQL (crearlas por API exige una cuenta de paciente de la app móvil) y las cuentas ficticias se marcaron como verificadas por SQL (FUN-02).
4. **Reloj:** las capturas usan un reloj fijo (10:30). Los flujos se ejecutaron con el reloj real alrededor de la medianoche del 25 al 26 de noviembre, con horarios de 21:00 a 23:59 y el mes siguiente. «Hoy» y la «próxima cita» dependen del reloj del equipo.
5. **Orden de las verificaciones:** los flujos principales (29/29) se ejecutaron antes de los dos últimos ajustes: la forma de olvidar la selección y el alcance de `capitalize`. Los complementarios (27/27), las capturas, axe y la suite completa se repitieron sobre el código definitivo, y los complementarios cubren el caso de la selección.
6. **Lista de Citas sin scroll anidado:** los filtros dejan de verse al bajar. No hay paginación ni virtualización: con cientos de citas en un mes, la página será larga. La Agenda mantiene su scroll propio desde 1280 px; por debajo fluye con la página, como en la línea base.
7. **Comportamientos nuevos menores**, todos sobre flujos y llamadas existentes: «Programar cita» en la cabecera, «Reprogramar cita» en el detalle, accesos por estado, cierre de menús con Escape o un clic fuera, y la consulta bajo demanda. No se implementó nada de la Etapa 5 ni de N-01, N-08 o N-23.
8. **No verificado:**
   - Firefox, Safari y dispositivos táctiles reales; tampoco con un lector de pantalla (axe detecta solo una parte de WCAG).
   - El resumen académico (`VITE_ENABLE_ACADEMIC_ORCHESTRATION`), que solo se comprobó en las pruebas porque el backend oficial no publica `/resumen-cita`.
   - Completar una cita y registrar datos clínicos en el entorno real: los cubren las pruebas existentes y nuevas, pero no se recorrieron en el navegador en esta etapa.
9. **Lint:** persiste 1 aviso preexistente en un script de la Etapa 3.
10. **Bundle:** persiste el aviso de Vite (> 500 kB en el chunk principal), igual que en la Etapa 3.
11. **Restaurar la línea base:** `tar -xzf respaldo-linea-base/linea-base-etapa3.tar.gz -C <frontend-web>`.

---

**Etapa 4.1 cerrada. No se ha iniciado la Etapa 4.2.**
