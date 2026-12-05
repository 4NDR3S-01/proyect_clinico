# Informe de cierre — Etapa 1: Estabilización del frontend web

> **Actualización:** este documento corresponde a la primera pasada de la Etapa 1. El cierre definitivo, con verificación ampliada (504 pruebas, comparación con HEAD, odontograma a 375/768/1280/1440/1920 px con guardado, flujos de evidencias), está en [`etapa1/CIERRE_ETAPA_1.md`](etapa1/CIERRE_ETAPA_1.md). Allí también se corrige la lista de vulnerabilidades de desarrollo de la §5, a la que le faltaba `vite` 8.3.0.

| Dato | Valor |
|---|---|
| Fecha | 24 de noviembre de 2026 |
| Rama | `frontend-web` (sin cambio de rama, sin commits ni push) |
| Alcance autorizado | Solo `frontend-web` · hallazgos SEG-02, FUN-01, FUN-04, FUN-05, FUN-10, FUN-11, SEG-05, A11Y-01/02/03/04 |
| Referencias | [`INFORME_AUDITORIA_2026.md`](INFORME_AUDITORIA_2026.md) · [`matriz-hallazgos.csv`](matriz-hallazgos.csv) |
| Evidencias | [`etapa1/antes/`](etapa1/antes/) · [`etapa1/despues/`](etapa1/despues/) · [`etapa1/resultados/`](etapa1/resultados/) |

> Nota de nomenclatura: el informe de auditoría llamaba "Etapa 0" a este bloque de estabilización. Aquí se usa "Etapa 1", como en la autorización recibida, y solo se ha implementado la parte de frontend de aquel bloque.

## Resumen

Las 11 correcciones autorizadas están implementadas y verificadas:

- **Pruebas:** **501/501** pruebas Vitest (línea base 458 + **43 nuevas** de regresión). Lint 0, TypeScript 0, build OK.
- **Dependencias:** `npm audit --omit=dev` pasa de 2 vulnerabilidades altas a **0**.
- **Accesibilidad:** axe-core (WCAG 2.0/2.1/2.2 A-AA) pasa de violaciones en **todas** las vistas a **0 violaciones en 16 vistas**.
- **Odontograma:** las **32 piezas** son visibles en 390, 820, 1280, 1440 y 1920 px; antes se ocultaban 22, 8, 14, 6 y 0 piezas respectivamente.

No se tocaron backend, aplicación móvil, infraestructura ni bases de datos. Tampoco endpoints, roles, permisos ni reglas de negocio.

---

## 1. Correcciones implementadas por ID

### SEG-02 · Vulnerabilidades de Zod y follow-redirects
- `zod` 4.6.5 → **4.6.7** (rango `^4.6.7`).
- `axios` 1.20.0 → **1.21.1**, que arrastra `follow-redirects` 1.16.0 → **1.16.3**.
- Actualizaciones de parche/menor compatibles, con `npm install`. **Sin `npm audit fix --force`**.
- Resultado: `npm audit --omit=dev` → **found 0 vulnerabilities**.

### FUN-01 · Odontograma con piezas ocultas
- **Causa:** cada arcada era una fila de ancho fijo (16 × 44 px ≈ 800 px) dentro de un contenedor `overflow-x-auto`, y el panel solo mide 492–652 px en 1280–1440 px.
- **Solución:** dos cuadrantes de 8 piezas en rejillas fluidas (`minmax(0, 1fr)`), con una *container query* que depende del ancho real del panel y no del de la ventana:
  - **panel ≥ 36rem:** vista clínica en espejo, derecho | izquierdo, con línea media;
  - **panel más estrecho (1280 px con panel lateral, tablet, móvil):** cuadrantes apilados, cada uno con su rótulo ("Superior derecho · 18–11"…).
- **Accesibilidad:** cada arcada y cada cuadrante es un `role="group"` con nombre ("Cuadrante 1, superior derecho").
- **Sin cambios** en la lógica clínica, el estado, la persistencia (`frontend_web_v1.teeth`), el control de concurrencia ni los contratos.
- **Medición en el navegador:** 0 piezas ocultas en los 5 anchos; pieza mínima de 32 px (≥ 24 px, WCAG 2.5.8); sin desbordamiento horizontal de página.

### FUN-04 · Tratamiento del 401
- Si la sesión expira o se revoca **a mitad de uso** (evento `clinic:unauthorized`) o **al recargar con un token rechazado** (401 en `GET /user`), se redirige a **`/acceso`** con el mensaje **"Tu sesión expiró. Inicia sesión nuevamente."** y se recuerda la ruta actual (ruta + query + hash) en el estado de navegación, no en ningún almacenamiento.
- Al autenticarse, `resolveReturnPath` devuelve a esa ruta **solo si es segura y está permitida**:
  - rechaza URLs absolutas, `//host`, barras invertidas, caracteres de control, más de 2048 caracteres, páginas públicas y rutas desconocidas;
  - comprueba el área con `canAccessArea`, **la misma función de permisos que usan las rutas**. Si el nuevo rol no tiene acceso (por ejemplo, la asistente a `/caja`), va al Dashboard.
- **Sin cambios:**
  - el cierre de sesión voluntario sigue llevando a la presentación pública;
  - un invitado sin sesión expirada que abre una ruta protegida sigue yendo a `/inicio`.

### FUN-05 · Errores 422 asociados al campo
- `serverFieldErrors()` extrae el mapa `errors` de Laravel y filtra textos que parezcan detalles internos (SQLSTATE, exception, token, HTML).
- `useServerFieldErrors()` aplica esos errores a React Hook Form: `aria-invalid`, mensaje propio enlazado con `aria-describedby` y **foco en el primer campo rechazado**.
- Mensaje general:
  - "Revisa los campos marcados." cuando todos los errores tienen campo visible;
  - el mensaje del servidor en caso contrario.
- Aplicado a todos los formularios con React Hook Form que envían datos al servidor: **alta y edición de paciente, historial clínico, alta de asistente y cambio de contraseña de asistente**.
- Al cerrar y reabrir un diálogo no quedan errores antiguos.

### FUN-10 · Pluralización
- Utilidad `pluralize()`.
- Corregidos los dos textos con contador variable que fallaban: "1 paciente encontrado" (Pacientes) y "1 registro recibido" (Historial de cambios).
- Los demás contadores ya alternaban singular y plural correctamente.

### FUN-11 · Foco tras un inicio de sesión fallido
- **Causa:** el botón se deshabilita durante el envío y el foco caía en `<body>`.
- **Solución:** tras cualquier fallo (credenciales, red, tiempo agotado o 429), el foco vuelve al campo de contraseña con su contenido seleccionado.
- **Medido en el navegador:** `activeElement = #password`; antes era `BODY`.

### SEG-05 · Timeout HTTP y errores de conexión
- **Timeout:**
  - **20 s** por defecto (`API_TIMEOUT_MS`);
  - **120 s** para transferencias de archivos: subida y descarga de evidencias de hasta 20 MB, y subida de la foto de perfil;
  - `clarifyTimeoutError` distingue el tiempo agotado (`ETIMEDOUT`) de una cancelación.
- **Mensajes:**
  - timeout: "El servidor tardó demasiado en responder.";
  - fallo de red: "No fue posible comunicarse con el servidor."
- **Sin reintentos automáticos:** Axios no reintenta, `queries.retry: false` (ya existía) y ahora también **`mutations.retry: false`** de forma explícita. Un timeout no dispara eventos de sesión (verificado con prueba).

### A11Y-01 · Etiqueta en el nombre (WCAG 2.5.3)
- **Botón de perfil:** se eliminó el `aria-label` divergente. El nombre accesible sale del contenido visible (nombre y rol) más el sufijo, solo para lectores de pantalla, ", abrir menú de perfil"; en móvil hay una variante oculta con nombre y rol.
- **Selector de mes de Agenda:** el nombre accesible incluye el texto visible ("noviembre de 2026: seleccionar año y mes").
- **Enlace de marca de la página pública:** nombre desde el contenido, más ", ir al inicio".

### A11Y-02 · Contraste (WCAG 1.4.3)
Se oscurecieron los tonos manteniendo el matiz, hasta un ratio de 4,6:1 o más sobre el fondo más claro de cada caso:

| Elemento | Antes | Después |
|---|---|---|
| `.admin-meta` | `#647b98` (4,07–4,34) | `#5d728d` |
| `.admin-tab` | `#627b98` (4,36) | `#5f7793` |
| Migas de pan de la cabecera | `#647f9f` (4,13) | `#5e7795` |
| `.admin-directory-labels` | `#667e9d` (3,90) | `#5c718d` |
| Fecha del panel del Dashboard | `#7187a2` (3,69) | `#63778f` |
| Cabeceras de la agenda del día | `#778ba5` (3,39) | `#637389` |
| Avatar, código y mensaje de los paneles | 3,56–3,95 | `#3f69be` / `#63758c` / `#62768e` |
| Página pública (marca, eyebrow, párrafos, índices) | 2,0–4,34 | `#5f737d` / `#047d81` / `#5d737f` / `#617477` |

### A11Y-03 · Opciones del combobox de pacientes (WCAG 4.1.2)
- El nombre de cada opción se calcula de su texto visible, con un espacio real entre nombre y código: "Lucía Ficticia Mora Código: 001". Antes se concatenaban sin separación ("…MoraCódigo…").
- Sin `aria-label` divergente.

### A11Y-04 · Indicador de foco (WCAG 2.4.7)
| Lugar | Antes | Después |
|---|---|---|
| Global | contorno al 25 % de opacidad | **3 px sólido `#1269dd`** |
| Inputs del login | contorno al 22 % de opacidad | **sólido** |
| Botón de contraseña y enlace de recuperación | contorno al 40 % de opacidad | **sólido** |
| Página pública | turquesa claro (unos 1,8:1 sobre fondos claros) | **doble anillo**: oscuro `#04585b` con halo blanco, visible en secciones claras y oscuras |

Verificado en Chrome: `rgb(17,104,219) solid 3px` en el login y `rgb(4,88,91) solid 3px` + halo blanco en la página pública.

---

## 2. Archivos modificados y justificación

**Código de producción modificado (29):**

| Archivo | IDs | Justificación |
|---|---|---|
| `package.json`, `package-lock.json` | SEG-02 | Versiones corregidas de zod, axios y follow-redirects |
| `src/services/apiClient.ts` | SEG-05 | Timeout por defecto, constante de transferencia y `clarifyTimeoutError` |
| `src/services/clinicalQuery.ts` | SEG-05 | `mutations.retry: false` explícito |
| `src/utils/requestError.ts` | SEG-05 | Mensajes de conexión y de timeout centralizados |
| `src/features/evidence/evidenceService.ts`, `src/features/auth/profilePhotoService.ts` | SEG-05 | Timeout de 120 s para archivos |
| `src/features/patients/OdontogramPreview.tsx`, `src/index.css` | FUN-01, A11Y-02, A11Y-04 | Cuadrantes fluidos con *container query*; colores con contraste; foco sólido |
| `src/app/AppRouter.tsx`, `src/features/auth/AuthProvider.tsx` | FUN-04 | Redirección a `/acceso` con mensaje y retorno seguro |
| `src/features/auth/LoginPage.tsx` | FUN-11, SEG-05 | Foco a la contraseña tras un fallo; mensaje de timeout |
| `src/features/patients/PatientCreateForm.tsx`, `PatientEditForm.tsx`, `PatientsPage.tsx`, `PatientWorkspace.tsx`, `createPatientSchema.ts` | FUN-05, FUN-10 | Errores 422 por campo; pluralización |
| `src/features/clinical-history/ClinicalHistoryForm.tsx`, `ClinicalHistorySection.tsx` | FUN-05 | Errores 422 por campo |
| `src/features/modules/AssistantCreateForm.tsx`, `src/features/assistant/AssistantPasswordForm.tsx`, `UsersPage.tsx` | FUN-05 | Errores 422 por campo |
| `src/features/audit/ChangeHistorySection.tsx` | FUN-10 | Pluralización |
| `src/layouts/AppLayout.tsx` | A11Y-01, A11Y-02 | Nombre del perfil desde el contenido; contraste de las migas de pan |
| `src/features/agenda/AgendaPage.tsx`, `AgendaPatientSearch.tsx` | A11Y-01, A11Y-03 | Etiqueta del selector de mes; nombre de las opciones |
| `src/features/auth/login.css` | A11Y-04 | Foco sólido |
| `src/features/public-home/PublicHomePage.tsx`, `publicHome.css` | A11Y-01, A11Y-02, A11Y-04 | Enlace de marca, contraste y doble anillo de foco |

**Código de producción nuevo (5):**

| Archivo | Uso |
|---|---|
| `src/features/auth/returnPath.ts` | FUN-04: validación de la ruta de retorno con permisos |
| `src/utils/serverValidation.ts` | FUN-05: extracción de errores 422 y hook para React Hook Form |
| `src/utils/plural.ts` | FUN-10 |
| `src/features/assistant/assistantFormFields.ts`, `src/features/clinical-history/historyFormFields.ts` | Listas de campos fuera de los archivos de componentes (Fast Refresh y *mocks* de pruebas) |

**Pruebas existentes ajustadas (6), sin debilitarlas:**

| Archivo(s) | Cambio |
|---|---|
| `AppRouter.test.tsx`, `AuthContext.test.tsx`, `AppLayout.test.tsx`, `UnsavedNavigationGuard.test.tsx`, `AgendaPage.test.tsx` | Las consultas por nombre exacto "Abrir menú de perfil" y "Seleccionar año y mes" pasan a regex que siguen exigiendo el mismo texto, porque ahora el nombre incluye además el texto visible |
| `evidenceService.test.ts` | Dos aserciones exigen además `timeout: 120_000` (más estrictas) |

No se eliminó ni se omitió ninguna prueba.

**Pruebas nuevas (5 archivos, 43 pruebas):**

| Archivo | Cobertura |
|---|---|
| `src/utils/stage1Utils.test.ts` (20) | Extracción de 422, pluralización, mensajes de conexión, `resolveReturnPath` (rutas seguras, permisos, intentos de redirección abierta) |
| `src/services/apiClientTimeout.test.ts` (3) | Timeout por defecto; un timeout no dispara eventos ni reintenta; sin reintentos en queries ni mutaciones |
| `src/features/auth/sessionExpiry.test.tsx` (8) | 401 a mitad de uso → `/acceso` con mensaje → retorno con query y hash; rol sin permiso → Dashboard; 401 al recargar; invitado → `/inicio`; foco tras 3 tipos de fallo de login; nombre accesible del perfil |
| `src/features/patients/stage1Regression.test.tsx` (8) | 422 por campo en alta y edición; resumen; sin errores antiguos al reabrir; pluralización 1/2; odontograma con 32 piezas, 4 cuadrantes rotulados, sin scroll horizontal; selección de pieza intacta |
| `src/features/stage1Forms.test.tsx` (4) | 422 por campo en asistente, contraseña e historial clínico; nombres de las opciones del combobox |

---

## 3. Resultados de las pruebas

| Prueba | Línea base | Resultado | Evidencia |
|---|---|---|---|
| oxlint | 0 avisos | ✅ **0 avisos** | `etapa1/resultados/lint.txt` |
| `tsc -b` | OK | ✅ **OK** | `etapa1/resultados/tsc.txt` |
| Vitest | 458/458 (46 archivos) | ✅ **501/501 (51 archivos)** | `etapa1/resultados/vitest.txt` |
| Build (`vite build`, en un directorio temporal) | OK, chunk de 598,00 kB | ✅ OK, chunk de **607,75 kB** (+9,75 kB) | `etapa1/resultados/build.txt` |
| `npm audit --omit=dev` | 2 altas | ✅ **0** | `etapa1/resultados/npm-audit-produccion.txt` |
| `npm audit` (incluye desarrollo) | — | ⚠️ 5 (2 moderadas, 3 altas), **solo en dependencias de desarrollo** (ver §5) | `etapa1/resultados/npm-audit-completo.txt` |
| axe-core, 16 vistas (público, login, 13 rutas administrativas y combobox abierto) | Violaciones en todas las vistas | ✅ **0 violaciones** | `etapa1/despues/verificacion-despues.json` |
| Odontograma 390/820/1280/1440/1920 px | 22/8/14/6/0 piezas ocultas | ✅ **0 ocultas** en todos los anchos | `etapa1/{antes,despues}/verificacion-*.json` |
| Foco tras login fallido | `BODY` | ✅ `#password` | ídem |
| 401 → `/acceso` + mensaje + retorno | `/inicio`, sin mensaje | ✅ 4 escenarios correctos | ídem |
| 422 en Chrome con Laravel real (cédula duplicada) | Mensaje solo general | ✅ campo marcado, foco y valores conservados; 0 errores de consola | `etapa1/despues/chrome-422-cedula-duplicada.jpg` |

**Escenarios de 401 verificados en el navegador (Playwright, backend aislado):**

| Escenario | Tras el 401 | Tras iniciar sesión |
|---|---|---|
| Doctora; el 401 ocurre al navegar a Pacientes | `/acceso` + mensaje | `/pacientes` |
| Asistente; el 401 ocurre al navegar a Pacientes | `/acceso` + mensaje | `/pacientes` (permitido) |
| Doctora; el 401 ocurre al recargar `/caja?periodo=mes` | `/acceso` + mensaje | `/caja?periodo=mes` |
| Asistente; el 401 ocurre al recargar `/caja?periodo=mes` | `/acceso` + mensaje | `/` (Caja no está permitida para su rol) |

**Entorno:** el mismo entorno aislado de la auditoría: `origin/backend@7ea26c5` en un directorio temporal, PostgreSQL 17 desechable y datos 100 % ficticios. El backend solo se consultó en lectura para verificar contratos; el único "escrito" fue el intento de alta duplicada, que el servidor rechazó con 422 sin crear nada.

---

## 4. Capturas antes y después

| Corrección | Antes | Después |
|---|---|---|
| FUN-01, odontograma (vista de página) | `etapa1/antes/odontograma-{390,820,1280,1440,1920}.png` | `etapa1/despues/odontograma-{…}.png` |
| FUN-01, panel completo | — (en el "antes" las piezas quedaban tras el scroll) | `etapa1/despues/odontograma-panel-{1920,1440,1280,820,390}.png` |
| FUN-11, foco tras error | `etapa1/antes/login-error-foco.png` | `etapa1/despues/login-error-foco.png` |
| FUN-04, sesión expirada | `etapa1/antes/sesion-expirada-*.png` (aterriza en `/inicio`) | `etapa1/despues/sesion-expirada-*.png` (`/acceso` con mensaje) |
| FUN-05, 422 por campo | Auditoría: el campo no se marcaba | `etapa1/despues/chrome-422-cedula-duplicada.jpg` (Chrome) |
| A11Y-04, foco visible | Auditoría: contornos al 22–25 % | `etapa1/despues/foco-visible-login.png`, `foco-visible-inicio.png` |

---

## 5. Vulnerabilidades restantes

- **Producción: ninguna** (`npm audit --omit=dev` → 0).
- **Desarrollo (no se incluyen en el bundle):** 5 avisos que no forman parte de SEG-02, sin tocar en esta etapa:
  - `@vitest/mocker` / `vitest` 5.0.0-beta.1–5.0.2 (moderada ×2): inyección de código mediante el registro de *mocks* del servidor de pruebas;
  - `source-map-js` 1.0.0–1.2.1 (alta): DoS en el procesamiento de *source maps*;
  - `undici` 8.0.0–8.12.1 (alta, vía jsdom): varios DoS y omisiones TLS en el cliente HTTP de Node.
- Según npm, se corrigen con `npm audit fix` **sin `--force`**, es decir, con actualizaciones compatibles. Quedan a la espera de autorización.

## 6. Problemas pendientes y limitaciones

1. **FUN-05 en formularios que no usan React Hook Form:** egresos de Caja, Actividades, Agenda y Citas, Catálogo y Evidencias siguen mostrando el error del servidor de forma general. Caja ya muestra el primer mensaje del campo. Asociarlos campo a campo requiere migrarlos a React Hook Form, que corresponde al refactor MAN-01/03.
2. **401 con cambios sin guardar:** el aviso nativo de la guarda de navegación ("Hay cambios sin guardar…") puede aparecer antes de ir a `/acceso`. Es el comportamiento previo; su sustitución por un diálogo propio es UX-08.
3. **Ruta de retorno:** vive solo en el estado de navegación (no se persiste por privacidad). Si el usuario recarga `/acceso`, vuelve al Dashboard tras autenticarse.
4. **Odontograma a 1280 px con el panel lateral abierto:** muestra cuadrantes apilados (panel de 492 px), todos visibles; la vista en espejo aparece con un panel de 36rem o más (por ejemplo, a 1440 px o con el menú contraído). Es una decisión de diseño para no reducir las piezas por debajo de un tamaño legible.
5. **Accesibilidad:**
   - axe solo cubrió las 16 vistas recorridas con datos ficticios; los estados no recorridos (algunos diálogos y estados vacíos o de error poco frecuentes) pueden tener casos residuales;
   - no se probó con lector de pantalla (NVDA/JAWS);
   - axe detecta aproximadamente entre el 30 y el 40 % de los problemas WCAG.
6. **Bundle:** el chunk inicial creció 9,75 kB (dependencias actualizadas y código nuevo). Sigue pendiente REN-02 (división del bundle).
7. **Solo Chromium** (Chrome y Playwright sobre Chrome); no se probaron Firefox ni Safari.
8. **Fuera del alcance de esta etapa:** los hallazgos de backend de la antigua "Etapa 0" (SEG-01 expiración de tokens, SEG-03 CORS, FUN-02 seeder, FUN-12 *fixture*), los de despliegue (SEG-04 cabeceras en `vercel.json`) y FUN-03 (sincronizar `backend-api/`).

## 7. Verificación Git

Evidencia: `etapa1/resultados/verificacion-git.txt`.

| Comprobación | Resultado |
|---|---|
| Rama | `frontend-web` (sin cambios) |
| HEAD | `a1e1d12` (sin commits nuevos; sin push; stash vacío) |
| Archivos versionados modificados | 35, **todos bajo `frontend-web/`** (+233 / −116) |
| Archivos nuevos | 10 en `frontend-web/src/` + la documentación en `frontend-web/docs/auditoria-2026/` |
| Cambios fuera de `frontend-web/` | **Ninguno** (`backend-api/`, `frontend/`, `base-datos/`, `infraestructura/`… intactos) |

**Detenida aquí.** No se ha iniciado la siguiente etapa.
