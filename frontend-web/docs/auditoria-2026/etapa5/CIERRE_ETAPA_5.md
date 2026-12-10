# Cierre — Etapa 5: Funcionalidades avanzadas y productividad clínica

Fecha: 01-12-2026 · Rama `frontend-web` · HEAD `f6987fa` · Sin commits ni push · Autorizada tras aprobar el cierre de la Etapa 4

## Resumen ejecutivo

La Etapa 5 añade cinco capacidades reales, todas construidas con los endpoints existentes y sin dependencias nuevas:

1. **Agenda por franjas horarias** (día y semana) junto a la vista mensual original.
2. **Buscador global** con Ctrl + K.
3. **Resumen del paciente**, con línea de tiempo clínica.
4. **Accesos directos al expediente** desde citas, actividades y Dashboard, y programación de citas desde el expediente.
5. **Expediente imprimible en A4** con selección de secciones.

Se probó con los dos roles en el entorno aislado, con datos ficticios, mediante Playwright sobre Google Chrome. Claude in Chrome no estuvo disponible: «Browser extension is not connected».

Las pruebas reales encontraron **tres defectos propios**, corregidos antes del cierre y cubiertos con pruebas de regresión:

- **Semana entre dos meses:** tras guardar, la vista semanal no refrescaba el segundo mes.
- **Días sin consultar:** con días fallidos y sin registros en los consultados, la rejilla mostraba una espera infinita.
- **Grupos de la paleta:** los id con espacios dejaban los grupos sin nombre accesible.

También se respetó una garantía de la línea base. El expediente mantiene **exactamente tres secciones**, así que el Resumen y la impresión se ofrecen como acciones del encabezado y no como pestañas.

| Validación (código definitivo) | Resultado |
|---|---|
| oxlint · `tsc -b` | 0 avisos · 0 errores (`resultados/lint.txt`, `tsc.txt`) |
| Vitest | **676/676** en 71 archivos, en dos ejecuciones limpias (`resultados/vitest-1.txt`, `vitest-2.txt`): las **642 de la línea base intactas** más **34 nuevas**. Ninguna prueba eliminada ni debilitada |
| Build | OK (`resultados/build.txt`). Detalle en §6 |
| E2E definitivos | Clínico 34/34, Actividades 23/23, Pacientes 43/43, Caja y Reportes 51/51, Administración 50/50, Regresión 36/36 y **Etapa 5 50/50 ×2** (§5) |
| Axe y desbordamiento | 0 violaciones y sin scroll horizontal en 375, 768, 1024, 1280, 1440 y 1920 px (semana, día, resumen, impresión y paleta) |

**Nota de transparencia (Vitest):** las dos primeras ejecuciones completas sobre el código definitivo tuvieron fallos **intermitentes por tiempo de espera** en pruebas de la línea base: AuthContext y Catalog en la primera, ChangeHistory en la segunda. Las salidas se conservan en `resultados/vitest-intermitente-*.txt`.

- **Causa:** carga externa del equipo durante la sesión. Había más de 30 procesos `node` ajenos: servidores MCP de otra herramienta, otro Vite de `frontend-web` en `0.0.0.0` y otro Vite de un proyecto distinto.
- **Evidencia:**
  - el mismo archivo tardaba entre 16,7 y 22,6 s según la ejecución;
  - aisladas, esas pruebas pasan 3 de 3;
  - las cuatro ejecuciones completas siguientes pasaron 676/676: dos con informe JSON y las dos guardadas.
- **Acción:** no se modificó ninguna prueba ni ningún tiempo de espera. No se detuvo ningún proceso ajeno.

## 1. Respaldo previo (bloque previo)

- `respaldos-frontend-web/2026-12-01-pre-etapa5/`, fuera del repositorio. Incluye el estado final de las etapas 4.5, 4.6 y 4.7 con la ronda final.
- **Integridad:** `sha256sum -c SHA256SUMS` dio OK en los cuatro archivos (código, evidencias, parche y manifiesto).
- **Sin credenciales:**
  - `docs/auditoria-2026/etapa2/resultados/verify.cjs`, ya versionado en `HEAD`, contenía la **contraseña literal de la cuenta QA aislada**. Se sustituyó por `process.env.QA_PASSWORD`.
  - Ese archivo se excluyó del parche, porque mostraría la línea eliminada. Su versión saneada está en el tar de evidencias.
  - Se verificó que la contraseña no aparece en ningún archivo respaldado.
  - **Pendiente para el equipo:** el valor sigue en el historial de Git (`f6987fa`). Conviene rotar esa contraseña de QA (relacionado con C-1).
- Git: rama `frontend-web` sin cambios, sin commits ni push, y todos los cambios existentes conservados.

## 2. Funcionalidades incorporadas

### 5.1 Agenda avanzada
- **Selector Día / Semana / Mes.** La vista mensual original (calendario, resumen del mes y registros) queda intacta, con sus animaciones.
- **Semana y día por franjas horarias:**
  - columnas por día y eje de horas;
  - los registros que se solapan van en carriles, lado a lado;
  - indicador de **hora actual**, actualizado cada minuto, solo en la columna de hoy;
  - navegación anterior y siguiente, y «Esta semana» o «Hoy»;
  - rótulo del período («28 dic 2026 – 3 ene 2027»).
- **Estados identificables sin depender del color:**
  - tono, icono con forma distinta por estado y texto;
  - las canceladas van tachadas con borde discontinuo;
  - los bloqueos personales llevan trama;
  - hay leyenda visible.
- **Datos:** solo `GET /agenda?mes&anio`. Una semana entre dos meses, o dos años, consulta **ambos meses una sola vez**, con la misma clave de caché que la vista mensual, elimina duplicados por id y refresca los dos meses tras cada escritura.
- **Nunca se presenta un horario como libre sin haberlo consultado:**
  - los días cuyo mes falló se marcan «Sin consultar» o «No consultado», con trama y aviso «Esos horarios no se muestran como libres», y con «Reintentar»;
  - los registros con horario incompleto se listan aparte, en «Sin horario».
- **Sin horarios inventados:**
  - la franja visible se deriva de los registros consultados (y de la hora actual);
  - no hay horario laboral, disponibilidad ni duraciones supuestas;
  - **no se implementó arrastrar y soltar** (ver `PROPUESTAS_5.6.md`).
- **Detalle de cada registro:**
  - abre con clic o teclado;
  - incluye fecha, horario, duración, paciente y descripción;
  - ofrece «Abrir expediente» y, para la doctora, «Editar» y «Eliminar», que reutilizan los diálogos existentes;
  - al cerrar, el foco vuelve al bloque.
- **Programación rápida:** «+» en cada día abre el formulario existente con esa fecha. El botón «Programar cita» se conserva.
- **Período conservado al navegar:** vista, mes y día se guardan solo en memoria (`clinicalViewState`).
- **Móvil:**
  - la semana se desplaza en horizontal dentro de una región enfocable, sin desbordar la página;
  - en semana y día, la rejilla aparece antes del calendario.

### 5.2 Buscador global y paleta de comandos
- Ctrl + K (⌘ K en macOS) o el botón «Buscar pacientes, módulos…» del encabezado. En móvil es solo un icono.
- **Grupos:**
  - **Acciones rápidas:** programar cita, agenda de hoy y de esta semana, registrar paciente, actividad o egreso;
  - **Módulos:** los mismos del menú, con los mismos permisos;
  - **Pacientes:** con `GET /pacientes?buscar=`, máximo 6 resultados y «Ver los N resultados en Pacientes».
- **Búsqueda:**
  - espera de 250 ms y **cancelación** de la consulta anterior (`AbortController`);
  - mínimo 2 caracteres;
  - sin tildes ni mayúsculas para módulos y acciones;
  - nunca descarga todos los pacientes.
- **Teclado:**
  - patrón combobox con `aria-activedescendant`;
  - ↑ y ↓ cíclicos, Re Pág y Av Pág;
  - Enter abre y Escape cierra;
  - el foco vuelve al control que abrió la paleta;
  - no se abre encima de otro diálogo modal.
- **Permisos:** la asistente no ve Agenda, Citas médicas, Caja, Reportes, Usuarios, Configuración ni las acciones de la doctora. Un rol sin acceso a Pacientes no consulta pacientes.
- **Privacidad:** nada se guarda en `localStorage` ni `sessionStorage`; está verificado en Vitest y en Chrome.
- **Acciones de escritura:** solo abren el formulario existente, con el mismo mecanismo `dashboardAction` del Dashboard. Navegar desde la paleta respeta la protección de cambios sin guardar (`useBlocker`).

### 5.3 Resumen integral del paciente
- **Acceso:** acción «Resumen» del encabezado del expediente (`/pacientes/:id/resumen`, ruta que antes solo redirigía). Abrir el expediente sigue llevando al historial con una sola consulta.
- **Contenido:**
  - **Estado del expediente:**
    - datos personales;
    - historia clínica (N de 5 campos);
    - odontograma (piezas anotadas por estado);
    - evidencias (número por tipo, sin descargar archivos);
  - próximas citas y últimas consultas;
  - diagnósticos y tratamientos (número y último registro);
  - actividades recientes;
  - **línea de tiempo clínica**, con citas, actividades y evidencias en orden cronológico y «Mostrar más».
- **Estados diferenciados:**
  - **no registrado** (por ejemplo, 404 de la historia: «No registrada»);
  - **no disponible para tu rol** (las citas, que son exclusivas de la doctora);
  - **error de consulta**, con «Reintentar»;
  - **consultando**.
- **Consultas:**
  - hasta 5, en **dos fases**: primero historia y citas; después actividades, evidencias y odontograma;
  - caché compartida con Diagnósticos (misma clave para las citas del paciente) y con Evidencias;
  - la lógica de citas se extrajo a `patientAppointments.ts` sin cambiar el contrato.
- **Sin alertas, alergias, diagnósticos ni recomendaciones inventadas:** la vista lo indica de forma explícita.

### 5.4 Productividad y acciones contextuales
- **«Programar cita» desde el resumen:** abre el formulario existente de la Agenda con el paciente ya seleccionado. El paciente viaja **solo en memoria** y se usa una vez (no va en el historial del navegador).
- **«Ver en agenda»** desde las próximas citas: abre la vista diaria en esa fecha.
- **«Abrir expediente»:**
  - desde el detalle de un registro de la Agenda;
  - desde el detalle de una cita médica;
  - desde las filas de Actividades;
  - desde «Agenda de hoy» del Dashboard;
  - con un único componente, `PatientRecordLink`, y nunca en reservas sin paciente registrado.
- **Acciones rápidas desde el buscador global** (5.2).
- **Retorno conservando filtros y posición:** ya existía (`clinicalViewState` en Pacientes y Agenda) y se reutiliza.
- **Indicadores tras operaciones:** se mantienen las invalidaciones existentes; la semana además refresca sus dos meses.

### 5.5 Expediente clínico imprimible
- **Acceso:** acción «Imprimir» del encabezado (`/pacientes/:id/imprimir`), con **vista previa** en una hoja A4.
- **Selección de secciones:**
  - identificación: siempre incluida;
  - datos de contacto: **desmarcados por defecto**;
  - historia clínica;
  - odontograma (tabla de piezas);
  - diagnósticos y tratamientos (doctora);
  - historial de citas (doctora);
  - actividades;
  - listado de evidencias: **solo nombres y fechas, sin imágenes**.
- **Solo se consulta lo que se marca:** no se descarga información adicional sin que el usuario lo pida.
- **Documento:**
  - encabezado con «Fecha de generación» y usuario;
  - tablas con cabecera repetida y sin cortes de filas;
  - información incompleta marcada como «No registrado» o «No se pudo consultar»;
  - pie que aclara que **no incluye firma ni sello profesional** y no sustituye un certificado médico.
- **Patrón de Reportes:**
  - «Imprimir» espera a todas las consultas;
  - si falta alguna sección, el diálogo «Hay secciones incompletas» permite cancelar o «Imprimir igualmente», y entonces el aviso sale **en el papel**.
- **Impresión del navegador:**
  - `@page A4`, sin servicios externos;
  - el título del PDF lleva el código del paciente y la fecha, **sin el nombre**;
  - PDF real verificado con el motor de Chrome (`capturas/5.5-expediente-ficticio.pdf`).

### 5.6 Evaluación de mejoras adicionales
Ver [`PROPUESTAS_5.6.md`](PROPUESTAS_5.6.md): mejoras pequeñas implementadas, mejoras descartadas con su motivo y **8 propuestas que requieren backend**, documentadas aparte y no implementadas.

## 3. Archivos

**Nuevos:**
- **Agenda:** `src/features/agenda/agendaPeriod.ts`, `useAgendaRange.ts`, `AgendaTimeGrid.tsx`, `stage51Agenda.test.tsx`.
- **Paleta de comandos:** `src/features/command-palette/CommandPalette.tsx`, `commandPalette.css`, `stage52CommandPalette.test.tsx`.
- **Pacientes:** `src/features/patients/patientAppointments.ts`, `patientSummary.ts`, `PatientSummarySection.tsx`, `patientSummary.css`, `PatientPrintView.tsx`, `patientPrint.css`, `PatientRecordLink.tsx`, `stage53Summary.test.tsx`.
- **Pruebas de la 5.4:** `src/features/stage54Productivity.test.tsx`, `src/features/dashboard/stage54Dashboard.test.tsx`.
- **E2E:** `e2e/etapa5.e2e.cjs`, con el script `npm run e2e:etapa5`.
- **Documentación:** `docs/auditoria-2026/etapa5/` (este cierre, `PROPUESTAS_5.6.md`, `resultados/` y `capturas/`).

**Modificados:**
- **Agenda:** `src/features/agenda/AgendaPage.tsx` (vistas, detalle, «+», paciente precargado, refresco de los meses visibles) y `agenda.css` (bloque «Etapa 5.1», todo con prefijo `agenda-`).
- **Estructura:** `src/layouts/AppLayout.tsx` (disparador de la paleta) y `src/app/AppRouter.tsx` (rutas `resumen` e `imprimir`).
- **Estado de vista:** `src/services/clinicalViewState.ts` (`setClinicalViewState` con suscripción y `takeClinicalViewState`, siempre en memoria).
- **Expediente:** `src/features/patients/PatientDiagnosisSection.tsx` (usa el servicio compartido de citas, mismo contrato) y `PatientRecordHeader.tsx` (acciones «Resumen» e «Imprimir»; las tres secciones no cambian).
- **Enlaces al expediente:** `src/features/activities/ActivitiesPage.tsx`, `src/features/medical-appointments/MedicalAppointmentsPage.tsx` y `src/features/dashboard/DashboardPage.tsx`.
- **Estilos y scripts:** `src/styles/components.css` (`.patient-record-link`) y `package.json` (script `e2e:etapa5`, sin dependencias nuevas).
- **Credencial retirada:** `docs/auditoria-2026/etapa2/resultados/verify.cjs` (§1).

## 4. Pruebas nuevas (34)

- **`stage51Agenda.test.tsx` (12):**
  - semanas entre meses y años, incluido el bisiesto;
  - carriles, rangos y horarios incompletos;
  - una consulta por mes y sin duplicados;
  - días no consultados con reintento;
  - estado por día sin espera infinita;
  - teclado, foco y edición reutilizada;
  - vista y período conservados y «+»;
  - permisos del detalle;
  - hora actual cada minuto;
  - paciente precargado de un solo uso;
  - refresco de los dos meses tras guardar;
  - aislamiento CSS.
- **`stage52CommandPalette.test.tsx` (10):**
  - Ctrl + K, foco y Escape;
  - no se abre sobre un modal;
  - grupos, flechas y Enter;
  - acciones que solo abren formularios;
  - módulos sin tildes;
  - espera y cancelación (`AbortSignal.aborted`);
  - límite, «ver todos» y error con reintento;
  - permisos de la asistente y de un rol sin Pacientes;
  - **sin almacenamiento persistente**;
  - aislamiento CSS.
- **`stage53Summary.test.tsx` (8):**
  - reglas puras del resumen;
  - carga en dos fases;
  - no registrado, error y no disponible;
  - «Programar cita» solo en memoria;
  - impresión: solo consulta lo marcado y oculta el contacto;
  - incompleto: cancelar o imprimir con aviso, título sin nombre;
  - secciones de la asistente;
  - aislamiento CSS y `@page A4`.
- **`stage54Productivity.test.tsx` (3) y `stage54Dashboard.test.tsx` (1):** enlaces al expediente solo con paciente registrado, para los dos roles.

**Mutaciones comprobadas:** tres pruebas clave fallan si se revierte la corrección que protegen (días fallidos tratados como libres; no refrescar el segundo mes; grupos sin nombre).

## 5. E2E definitivos (código congelado, ejecución secuencial)

Ejecutados uno tras otro sobre el backend aislado, entre las 15:01 y las 15:21, sin cambios en el código de la aplicación (`resultados/e2e-*.json` y `.log`).

| Guion | Resultado |
|---|---|
| Clínico (4.3) | **34/34** |
| Actividades (4.4) | **23/23** |
| Pacientes (4.2) | **43/43** |
| Caja y Reportes (4.5) | **51/51** |
| Administración (4.6) | **50/50** |
| Regresión general (doctora y asistente, 375 y 1440) | **36/36** |
| **Etapa 5** (`npm run e2e:etapa5`) | **50/50** en dos ejecuciones consecutivas |

Todos terminan con código de salida 0. La línea base E2E se conserva entera.

**Qué cubre el guion de la Etapa 5 (50 comprobaciones):**
- **5.1 Agenda:**
  - semana actual con el indicador de hora solo en hoy;
  - semana del 28 dic 2026 al 3 ene 2027: enero se consulta una vez y diciembre no se repite;
  - **alta real** de dos bloqueos ficticios desde «+» en diciembre y en enero: el doble clic deja un solo registro de cada uno, ambos visibles tras guardar y **tras recargar**;
  - detalle con teclado, Axe 0 y foco devuelto;
  - **eliminación real** desde el detalle, comprobada en el servidor;
  - semana del 29 mar al 4 abr 2027 con abril sin poder consultarse (red cortada): 4 días «No consultado», 3 «Sin registros», aviso, y «Reintentar» lo resuelve.
- **5.2 Paleta:**
  - Ctrl + K con el foco en la búsqueda y Axe 0;
  - **escritura rápida = una sola consulta**;
  - Escape devuelve el foco;
  - Enter abre el expediente correcto;
  - almacenamiento sin nombres ni búsquedas;
  - una acción rápida abre el formulario existente.
- **5.3 y 5.4:**
  - estado real del expediente y línea de tiempo;
  - «Programar cita» con el paciente seleccionado;
  - enlaces al expediente desde Actividades y Citas médicas.
- **5.5 Impresión:**
  - sin contacto por defecto;
  - identificación, fecha y nota sin firma;
  - impresión completa sin aviso;
  - **PDF A4 real** con la aplicación oculta;
  - con el odontograma sin poder consultarse: «Cancelar» no imprime y «Imprimir igualmente» imprime con el aviso.
- **Axe y desbordamiento** en 375, 768, 1024, 1280, 1440 y 1920 px para semana, día, resumen, impresión y paleta.
- **Asistente:**
  - la paleta no ofrece módulos ni acciones de la doctora;
  - el resumen marca 3 bloques como «No disponible para tu rol»;
  - la impresión no ofrece secciones de la doctora;
  - **403 real** del backend en `/agenda?tipo=cita_medica`;
  - `/agenda` bloqueada por URL.
- **General:** sin errores JS, sin 5xx y sin diálogos nativos; limpieza verificada en el servidor.

**Nota de transparencia (E2E):** el primer intento del guion de la Etapa 5 en la cadena definitiva dio 48/49 (`resultados/e2e-etapa5-intento1.*`).
- **Causa:** la comprobación de Actividades contaba los enlaces sin esperar a que la lista terminara de cargar (el servidor PHP de desarrollo atiende de una en una y el equipo estaba cargado). Como no había enlaces, tampoco se ejecutó la comprobación siguiente.
- **Datos:** la API confirmaba 3 actividades con paciente en 2026.
- **Corrección:** solo en el guion. Ahora espera a la lista y verifica con la API que existen actividades con paciente. El código de la aplicación no cambió, así que los otros seis guiones de la cadena siguen siendo válidos.

**Correcciones encontradas por las pruebas reales durante la etapa** (antes de la cadena definitiva, cada una con su prueba de regresión):
1. Tras guardar en una semana entre dos meses, solo se refrescaba el mes principal y el registro del otro mes no aparecía.
2. Con días fallidos y sin registros en los consultados, la rejilla mostraba «Consultando…» indefinidamente. Ahora muestra el estado de cada día.
3. Los grupos de la paleta tenían id con espacios, así que `aria-labelledby` no les daba nombre.
4. Contrastes de 5.1 (día de la semana de hoy) y fondo gris en el PDF.
5. El guion E2E usaba patrones glob con `?`, que en Playwright es un comodín. Ahora usa expresiones regulares.

## 6. Build

| Recurso | Etapa 4 (final) | Etapa 5 |
|---|---|---|
| JS principal | 446,81 kB (140,18 kB gzip) | 459,53 kB (144,13 kB gzip) |
| CSS global | 98,89 kB | 103,28 kB (21,23 kB gzip) |
| Agenda (diferido) | — | 50,81 kB JS |
| Resumen (diferido) | — | 12,67 kB JS + 4,92 kB CSS |
| Impresión (diferido) | — | 13,01 kB JS + 5,19 kB CSS |

- **Dependencias nuevas: ninguna.**
- El paquete principal crece unos 12,7 kB (≈4 kB gzip) por la paleta de comandos, que está disponible en todas las pantallas. Cargar su diálogo de forma diferida queda propuesto para la Etapa 6.
- Persiste el aviso de chunk principal > 500 kB, ya conocido.

## 7. Limitaciones del backend y pendientes

- Las limitaciones y propuestas del backend están en `PROPUESTAS_5.6.md` (B-1 a B-8). Las principales:
  - sin rango de fechas en `/agenda`;
  - sin endpoint de citas por paciente: el resumen y la impresión descargan todas las citas médicas y filtran en el navegador, solo para la doctora;
  - sin horario laboral;
  - sin auditoría de impresiones;
  - sin firma profesional.
- **No verificado:** Firefox, Safari, lectores de pantalla reales e impresoras físicas. Se verificó el PDF del motor de Chrome.
- **Claude in Chrome:** no conectado («Browser extension is not connected»). Toda la interacción real se hizo con Playwright sobre Google Chrome.
- **Pendientes heredados:**
  - rotación de credenciales del backend (C-1), más la contraseña de QA presente en el historial (§1);
  - `react-router-dom` → Etapa 6.
- **Entorno compartido:** durante la sesión había otra herramienta activa en el equipo, con otro Vite de `frontend-web` en `0.0.0.0` y un `git fetch` a las 14:57. Ningún archivo del proyecto fue modificado por terceros: todos los cambios del árbol de trabajo durante la sesión corresponden a esta etapa.

## 8. Verificación del alcance con Git

- Rama `frontend-web`, HEAD `f6987fa`, **sin commits, push ni cambios de rama**.
- `git status`: **0 cambios fuera de `frontend-web/`**.
- No se modificó el backend (solo lectura en la copia aislada), la aplicación móvil, la infraestructura ni las bases de datos originales.
- Barreras E2E conservadas: base desechable `clinica_e2e_desechable` en el puerto 55432, verificada por `assertDisposableEnvironment` en cada guion. Cada guion elimina los registros ficticios que crea y lo comprueba.

## 9. Respaldo actualizado

- `respaldos-frontend-web/2026-12-01-post-etapa5/`, fuera del repositorio. Contiene el código modificado y nuevo, el parche de los cambios rastreados, el manifiesto, las evidencias de `auditoria-2026` (incluido este cierre) y `SHA256SUMS`, verificado con `sha256sum -c`.
- Se excluyó del parche `etapa2/resultados/verify.cjs`, igual que en el respaldo previo. Se verificó que no contiene la contraseña de QA.

**Etapa 5 completa.** La Etapa 6 no se inicia sin autorización.
