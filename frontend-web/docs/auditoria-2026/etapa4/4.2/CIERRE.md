# Cierre — Etapa 4.2: Pacientes y expediente clínico (con consolidación y estabilización)

Fecha: 30-11-2026 · Rama `frontend-web` · HEAD `a1e1d12`, igual que `origin/frontend-web` (0/0 tras `git fetch`) · Sin commits ni push.

| Validación final | Resultado |
|---|---|
| Vitest | **588/588** en 59 archivos: las **573 originales** (ninguna eliminada ni debilitada) + **15 nuevas**. Tres ejecuciones seguidas (`resultados/vitest-final-*.txt`) |
| oxlint | 0 errores y **0 avisos** (antes había 1, en `reg3.cjs`) |
| `tsc -b` | 0 errores |
| Build | OK. `PatientsPage` 11,33 kB y `PatientWorkspace` 7,64 kB. CSS global 105,11 kB (107,23 kB en la 4.1). Sigue el aviso de chunk principal de más de 500 kB, que ya existía |
| Flujos reales (Playwright + Chrome, doctora y asistente, entorno desechable) | **43/43 en dos ejecuciones consecutivas** (`resultados/e2e-pacientes-1.json` y `-2.json`) |
| Capturas + axe + desbordamiento (375, 768, 1024, 1280, 1440 y 1920 px) | **38/38**. 16 vistas con **0 violaciones axe** (WCAG 2.2 AA), sin scroll horizontal y sin errores JS |
| Regresión en otros módulos (antes/después, comparación píxel a píxel) | **0 % de diferencia** en Dashboard, Agenda, Citas médicas, Actividades, Caja, Usuarios, Configuración, Servicios y Reportes, a 1440 y 375 px (`resultados/regresion-otros-modulos.json`) |
| Claude in Chrome (interacción real) | Registro, edición, persistencia, Dashboard y paginación: ver §6 |

## 1. Respaldo (aprobado)

Respaldos fuera del repositorio, en `C:\Users\hache\Desktop\gestion\respaldos-frontend-web\`, verificables con `sha256sum -c SHA256SUMS`:

- `2026-11-30-pre-etapa4.2\`: estado anterior a la etapa.
- `2026-11-30-post-etapa4.2\`: estado final.

Cada uno contiene `codigo-local.tar.gz` y `manifiesto-codigo.txt`, `cambios-rastreados.patch`, `evidencias-auditoria-2026.tar.gz` (las evidencias pesadas, aparte) y `LEEME.txt`.

## 2. Estabilización (aprobada)

- **Actividades:** temporizador real de 270 ms → temporizadores controlados. La prueba ahora es más estricta: a los 269 ms el diálogo sigue abierto y a los 270 ms se cierra con el foco devuelto.
- **AuthContext:** la transformación en frío de la ruta `lazy()` del Dashboard se mueve a `beforeAll`.
- **Lint:** eliminado el aviso de `reg3.cjs`. `verify.cjs` lee la contraseña ficticia de `QA_PASSWORD`.

Evidencia conservada en `resultados/estabilidad.txt`:

- **5/5 ejecuciones con 573/573** tras la estabilización.
- 3/3 con la caché de Vite en frío.
- 3/3 con 588/588 en la validación final.
- Con varias suites simultáneas aparecen fallos por saturación de CPU, repartidos por el proyecto (documentado, sin ampliar plazos).

## 3. Cambios por módulo

### Pacientes (`/pacientes`)

- **Encabezado:** mismo patrón que Dashboard, Agenda y Citas médicas, con `Button` para «Registrar paciente».
- **Directorio:** una sola estructura DOM. Es una tabla densa desde 768 px (filas de 60 px; paciente con iniciales de dos letras, código, cédula y teléfono) y tarjetas compactas en móvil.
  - Cada fila es un único enlace con un nombre accesible completo, verificado en el árbol de accesibilidad de Chrome.
  - Los datos faltantes se marcan con un punto discreto, con texto para lectores de pantalla y `title`.
- **Buscador:** atajo «/» y «Limpiar búsqueda» con retorno del foco.
- **Filtro «Todos / Datos incompletos»** con contadores. Actúa sobre la página recibida porque el backend solo admite `buscar` y `page`, y la interfaz lo dice («Filtro aplicado solo a los pacientes de esta página»). No se inventan filtros de servidor.
- **Paginación** con rango («Mostrando 21–31 de 31»).
- **Estados:** skeleton de carga, vacío con acción, error con «Reintentar», «Actualizando…» y error de refresco con `Notice`.
- **Microinteracciones:**
  - Aviso de éxito con entrada suave (`admin-reveal`) y botón de cierre.
  - **Resaltado temporal de la fila recién registrada** (2,4 s; fijo y sin animación si el sistema pide movimiento reducido).
  - Desplazamiento del chevron y fondo al pasar el cursor.

### Registro y edición (`PatientCreateForm`, `PatientEditForm`, `PatientFormFields`)

- **Campos compartidos (`PatientFormFields` sobre `FormField`):** se agrupan en «Identificación» y «Contacto». Son los **mismos 5 campos, el mismo esquema Zod y el mismo contrato**: alta completa y PUT solo con los campos modificados. Las ayudas se basan en reglas reales (cédula única, fecha no futura) y el error sustituye a la ayuda.
- **Errores:** los 422 del servidor quedan asociados a su campo, con `aria-invalid`, `aria-describedby` y foco en el primero. Un `Notice` resume el error del formulario.
- **Sin envíos duplicados:** `Button loading` y la guarda existente. Verificado con doble clic real en Playwright y en Chrome: **1 solo registro**.
- **Sin inconsistencias durante el guardado:** mientras dura la solicitud, los campos pasan a **solo lectura**, con `aria-busy` en el formulario y estilo atenuado. Así, lo enviado y lo visible no pueden divergir. No se usa `disabled`, para que el foco pueda ir al campo rechazado por un 422.
  - Verificado con un PUT retrasado 1,5 s: lo escrito durante el guardado no entra y el cuerpo enviado contiene exactamente el campo modificado.
- **Borrador solo en memoria:** se guarda en el estado de React de la página.
  - **Nunca** se escribe en `localStorage` ni en `sessionStorage` (verificado en Vitest y en el navegador).
  - Se recupera al reabrir el registro y se elimina al **registrar**, con **«Empezar de nuevo»** o al **cerrar sesión** (la página se desmonta y `AuthProvider` limpia el estado de vista; verificado de extremo a extremo con la asistente).
- **Edición:** «Guardar cambios» queda deshabilitado mientras no hay cambios, y el código se muestra como no editable.
  - **Defecto corregido:** pulsar Escape justo después de escribir cerraba el diálogo sin pedir confirmación. Ahora el estado de cambios se lee de forma síncrona al cerrar.

### Expediente (`/pacientes/:id/*`)

- Se eliminó la cabecera oscura con degradado y la insignia «Expediente».
- **Encabezado compacto y claro:** avatar, nombre, código, C.I., edad calculada, teléfono si existe y «Datos incompletos» con el detalle. «Editar datos» solo aparece para los roles autorizados, sin cambios de permisos.
- **Pestañas:** se usa `admin-tab` con iconos (ocultos por debajo de 420 px para que quepan las tres). Rutas, las 3 secciones y los permisos son los mismos.
- La búsqueda y la página del listado se conservan al volver. Sigue la protección de cambios sin guardar (`beforeunload` y bloqueador del router), ahora también en el registro.
- **`PatientFacts`:** la misma estructura `dl` de 6 campos, en una rejilla equilibrada de 1, 2 o 3 columnas. En la revisión visual se corrigió una fila huérfana que aparecía a 1920 px.

No se modificó la lógica del historial, el odontograma ni las evidencias (Etapa 4.3).

## 4. Sistema de diseño

**Reutilizado:** `Button`, `FormField`, `SearchField`, `Pagination`, `StatusBadge`, `Notice`, `AccessibleDialog`, `LoadingState` (skeleton), `EmptyState`, `ErrorState`, `buttonClassName`, `admin-tab`, `admin-reveal`, `admin-spinner` y los tokens `--ds-*` de color, tipografía, espacio, radios, sombras, duración y curvas. No se creó ningún componente que duplique a uno existente.

`Tooltip` y `Card` no encajaban: la fila es un enlace y no admite controles anidados, y el directorio necesita su propia barra de herramientas.

**Ajustes compatibles en componentes compartidos:**
- `FormField` deja la ayuda y el error fuera de `<label>` (antes se duplicaban en el nombre accesible).
- `Button` y `SearchField` aceptan `ref`.
- `Pagination` admite `summary`.
- `admin-tab` está modernizado.
- Se retiró el CSS muerto del expediente oscuro y de las filas antiguas.

**Regresiones revisadas:**

| Comprobación | Resultado |
|---|---|
| 9 módulos con `components.css`, `Button` y `SearchField` (Usuarios, Configuración…) | 0 % de diferencia |
| Página interna del sistema de diseño (consumidor de `FormField` y `Pagination`) | Diferencia esperada. Reveló un **defecto propio**: el asterisco desalineaba 3 px el campo obligatorio respecto al opcional de al lado (también en el registro). **Corregido y medido:** campos alineados a la misma altura |
| Grosor del texto de los campos | Pasa de 500 a 400. Antes se heredaba por accidente de `<label>`; ahora coincide con los buscadores y el historial |

## 5. Archivos modificados en la etapa (respecto al respaldo previo)

| Archivo | Motivo |
|---|---|
| `features/patients/PatientsPage.tsx` | Directorio, filtro, atajo, borrador, resaltado y estados |
| `features/patients/PatientDirectoryList.tsx` (nuevo) | Filas tabla/tarjeta en una sola estructura |
| `features/patients/PatientWorkspace.tsx`, `PatientRecordHeader.tsx` (nuevo) | Expediente compacto y cierre de edición sin condición de carrera |
| `features/patients/PatientFormFields.tsx` (nuevo), `PatientCreateForm.tsx`, `PatientEditForm.tsx` | Formularios agrupados, solo lectura durante el guardado y borrador |
| `features/patients/PatientFacts.tsx`, `patientDisplay.ts` (nuevo), `patients.css` (nuevo, solo `.patients-*`) | Presentación, funciones puras y estilos aislados |
| `components/ui/FormField.tsx`, `Button.tsx`, `SearchField.tsx`, `Pagination.tsx`, `styles/components.css`, `index.css` | Ver §4 |
| `features/activities/ActivitiesPage.test.tsx`, `features/auth/AuthContext.test.tsx` | Estabilización |
| `features/patients/stage42Patients.test.tsx` (nuevo) | 15 pruebas de regresión |
| `e2e/*` (nuevo) | Scripts E2E reproducibles con barrera de seguridad (§7) |
| `package.json`, `package-lock.json` | `devDependencies` exactas `playwright@1.65.1` y `axe-core@4.10.3`, y los scripts `e2e:*`. `npm audit` total sin cambios (las mismas 5 de desarrollo ya existentes) y producción en 0 |
| `.gitignore` | Excluye `e2e-resultados/` y las capturas y `.tar.gz` de `docs/auditoria-2026` |

Sin cambios en servicios, esquemas Zod, endpoints, rutas ni `roleAccess.ts`.

## 6. Pruebas

**Vitest, 15 pruebas nuevas:**
- Edad (también con fecha ISO y zona horaria), datos faltantes sin inventar valores, iniciales y borrador.
- Rango y filtro limitado a la página, sin peticiones extra.
- Atajo «/», que se ignora al escribir en otro campo.
- «Limpiar búsqueda» con foco.
- Borrador conservado y descartable; borrador solo en memoria (nada en el almacenamiento y se pierde al desmontar); borrador descartado tras registrar.
- **Solo lectura durante el guardado** con un único POST y la carga útil exacta.
- **Resaltado** del paciente nuevo.
- Encabezado con datos clave.
- **Confirmación con Escape inmediato**; cierre sin cambios con foco devuelto.
- Nombre accesible de `FormField`.
- Aislamiento de `patients.css`.

**Flujos reales, 43/43 (×2):**
- Inicio de sesión de doctora y asistente; `/caja` bloqueada para la asistente.
- Búsqueda por cédula y por código; búsqueda vacía y limpieza; atajo «/».
- Paginación y filtro.
- Registro: validación local con foco, **422 real** junto al campo y con foco, Escape con foco devuelto, borrador, **doble clic → 1 POST**, fila nueva primera y resaltada, **Dashboard +1**.
- Expediente: 3 pestañas con `aria-current`, «Guardar cambios» deshabilitado sin cambios, Cancelar con foco, confirmación de cambios sin guardar, **guardado lento sin divergencias**, edición **persistente tras recargar**.
- Errores de conexión al listar y al registrar.
- Borrador fuera del almacenamiento y **eliminado al cerrar sesión**.
- 404 «Paciente no encontrado»; expediente por URL sin sesión no visible; la asistente edita (permiso existente).
- 0 errores JS y 0 respuestas 5xx.

**Claude in Chrome (interacción real):**
- Inicio de sesión como asistente y como doctora.
- Registro de «Valeria Chrome Ficticia» desde el acceso rápido del Dashboard, con **doble clic** (31 pacientes, +1, sin duplicado).
- Apertura del expediente, edición de la dirección y **recarga con el dato persistido**; el aviso de datos faltantes se actualizó.
- **Dashboard 30 → 31**.
- Paginación a la página 2, con los contadores recalculados.
- La captura de pantalla de la extensión falla de forma intermitente cuando la ventana no está visible. En esos casos se verificó con texto de la página y el árbol de accesibilidad.

## 7. E2E reproducibles y seguras (`frontend-web/e2e/`)

- **Dependencias declaradas** (`playwright`, `axe-core`), scripts `npm run e2e:preparar | e2e:seed | e2e:pacientes | e2e:capturas`, y salida en `e2e-resultados/` (ignorada por Git). No dependen de rutas temporales del equipo.
- `e2e/README.md` documenta la creación del entorno desechable desde cero, el arranque, las variables (`QA_PASSWORD`, `E2E_BACKEND_DIR`, `E2E_BASE_URL`, `E2E_API_URL`, `E2E_PSQL`, `E2E_BROWSER_CHANNEL`, `E2E_OUTPUT_DIR`) y la ejecución.
- **Barrera previa a cualquier escritura** (`lib.cjs`): URLs locales; `E2E_BACKEND_DIR` fuera del repositorio y sin configuración en caché; `.env` con `APP_ENV` distinto de `production`, PostgreSQL local y una base de nombre desechable; y **prueba de identidad**. `e2e:preparar` escribe un token aleatorio en `public/e2e-desechable.txt` de esa copia y en `public.e2e_entorno_desechable` de esa base. Cada script exige que la API en ejecución sirva ese token y que la base lo contenga.
- **Rechazos verificados:**
  - Falta `E2E_BACKEND_DIR`.
  - Backend del propio repositorio.
  - API remota.
  - Entorno sin preparar.
  - Base con nombre no desechable.
  - Marcador de la carpeta alterado.
  - Token de la base distinto.

## 8. Capturas

- `capturas/antes/`: estado anterior, a 375 y 1440 px.
- `capturas/despues/`: listado y expediente en los 6 anchos; registro y edición a 375 y 1440 px.

Las imágenes quedan fuera de Git por `.gitignore` y se conservan en el respaldo.

## 9. Limitaciones y pendientes

1. **Pendiente externo (backend):** `GET /pacientes` solo admite `buscar` y `page` (20 por página, sin ordenación). Filtrar u ordenar en todo el sistema requiere parámetros nuevos.
2. `window.confirm` sigue en «Descartar cambios» del expediente porque una prueba original lo exige (UX-08). Para sustituirlo por un diálogo propio hay que autorizar el ajuste de esa prueba.
3. «Datos generales del paciente» (dentro del historial) repite datos del encabezado. Pertenece a `ClinicalHistorySection` (Etapa 4.3).
4. Los pacientes de las pruebas quedan en la base desechable, porque el contrato no publica `DELETE /pacientes`.
5. No verificado: Firefox, Safari, lectores de pantalla reales y dispositivos táctiles físicos.
6. Persisten el aviso de bundle de más de 500 kB y las 5 vulnerabilidades de desarrollo previas (`npm audit`, producción en 0).

## 10. Verificación Git y propuesta de commit

- `git status`: **0 cambios fuera de `frontend-web/`**; backend, app móvil e infraestructura intactos. Las diferencias con el respaldo previo son solo las de §5.
- **Propuesta (pendiente de autorización):**
  1. `feat(frontend-web): etapas 1–4.1 — estabilización, sistema de diseño, dashboard, navegación y agenda`. Contenido: el estado exacto del respaldo previo, más los informes `.md` y `.csv` hasta la 4.1.
  2. `feat(frontend-web): etapa 4.2 — pacientes y expediente, estabilización de pruebas y E2E reproducibles`. Contenido: §5, `e2e/`, `.gitignore` y `etapa4/4.2/` sin imágenes.

  Las evidencias pesadas (unos 134 MB) quedan fuera de Git; lo versionable de `docs` ocupa unos 0,9 MB.

## 11. Verificación definitiva (30-11-2026, posterior al respaldo final)

Se repitió la validación sobre el código definitivo, sin cambios desde §1–§10 (`resultados/verificacion-definitiva.txt`):

| Validación | Resultado |
|---|---|
| oxlint / `tsc -b` | 0 errores, 0 avisos |
| Vitest | **588/588** (573 originales + 15 nuevas) |
| Build | OK, mismos tamaños |
| Flujos reales | **43/43** (`resultados/e2e-pacientes-definitivo.json`) |
| Capturas + axe + desbordamiento | **38/38**, 0 violaciones (`resultados/capturas-axe-definitivo.json`) |
| Claude in Chrome | Atajo «/» y búsqueda, limpieza (× nativo y Escape), paginación 2/2 con rango, retorno con la página conservada, edición persistente tras recargar, **registro con doble clic → 1 fila en la base desechable** y fila resaltada |

Revisión: se sospechó que no había forma de limpiar la búsqueda cuando hay resultados. En Chrome se comprobó que existe (× nativo del campo `type="search"` y Escape), así que no hacía falta ningún cambio. No aparecieron defectos nuevos.

**Estado: Etapa 4.2 CERRADA.**

## 12. Recomendaciones para la Etapa 4.3

- Quitar o reducir el bloque «Datos generales» del historial.
- Llevar el historial, el diagnóstico, el odontograma y las evidencias a `FormField`, `Notice` y `Button`, con su propio CSS `.clinical-*`.
- Crear un diálogo de confirmación compartido para sustituir los `window.confirm`.
- Añadir skeletons y protección de cambios por sección.
- Ampliar `e2e/` con flujos clínicos usando la misma barrera.
- Aplicar a `AppRouter.test.tsx` la precarga de rutas `lazy()`.
