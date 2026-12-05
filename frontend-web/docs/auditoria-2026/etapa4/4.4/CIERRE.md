# Cierre — Etapa 4.4: Actividades

Fecha: 30-11-2026 · Rama `frontend-web` · HEAD `a1e1d12` · Sin commits ni push · Se ejecutó tras validar la 4.3 (autorizada en el mismo bloque)

| Validación final (código definitivo de 4.3 + 4.4, 01-12-2026) | Resultado |
|---|---|
| Vitest | **609/609** en 61 archivos, en 2 ejecuciones seguidas (`../verificacion-2026-12-01/vitest-final-*.txt`). Las **588 de la línea base** se conservan y hay **21 nuevas** (15 de la 4.3 y 6 de la 4.4). El 30-11: 606/606 en 3 ejecuciones (`resultados/`) |
| oxlint · `tsc -b` | exit 0, sin avisos · exit 0 (`../verificacion-2026-12-01/lint-final.txt`, `tsc-final.txt`) |
| Build | OK (`../verificacion-2026-12-01/build-final.txt`). `ActivitiesPage` pasa a 25,92 kB de JS y 14,45 kB de CSS; CSS global 99,54 kB. Sigue el aviso previo de chunk principal de más de 500 kB |
| E2E Actividades real (`npm run e2e:actividades`) | **23/23** en dos ejecuciones el 01-12 (`../verificacion-2026-12-01/actividades-final-*.json`), con Dashboard +1 y vuelta al valor inicial, 403 de la asistente y bloqueo de `/caja` |
| E2E Pacientes (regresión de la 4.2) | **43/43** en dos ejecuciones (`../verificacion-2026-12-01/pacientes-final-*.json`), tras actualizar el guion a `ConfirmDialog` (ver §5) |
| Capturas, Axe y desbordamiento (expediente y Actividades, 6 anchos) | **84/84**, 0 violaciones (`../verificacion-2026-12-01/capturas-clinico.json`) |
| Regresión general (`npm run e2e:regresion`): 10 módulos de la doctora y 6 de la asistente, a 375 y 1440 px | **35/36**. La única falla es **preexistente y fuera del alcance**: Reportes a 375 px, `scrollable-region-focusable` (ver §6) |
| Claude in Chrome | Selector por nombre con teclado: «Carmen» + Enter → código 001 confirmado por el endpoint oficial, sin desbordamiento |

## 1. Inspección inicial

Capturas «antes» en `../4.3/capturas/antes/actividades-*.png` y `actividad-registro-*` (Axe sin violaciones).

Problemas observados:
- La identificación del paciente solo era posible por **código**.
- Filas con iconos de calendario repetidos que no identificaban al paciente.
- Botones y alertas con estilos propios, no los del sistema de diseño.
- Formulario sin agrupación.
- Total y listado poco jerarquizados.

## 2. Búsqueda de pacientes por nombre (evaluación)

- **Contrato de registro:** `POST/PUT /actividades` exige `codigo_paciente`, y el backend solo ofrece `GET /actividades/paciente/codigo/{codigo}`. **No se cambió.**
- **Endpoint autorizado existente:** `GET /pacientes?buscar=` (nombre, cédula o código), disponible para la doctora, que es el único rol que registra actividades.
- **Solución:** un selector nuevo, `ActivityPatientPicker`.
  - Funciona como combobox accesible, con espera de 250 ms y un mínimo de 2 caracteres.
  - Muestra hasta 8 opciones con «C.I. · Código» y se maneja con flechas, Enter y Escape.
  - Al elegir, completa el **código real** y lo **confirma con el endpoint oficial de Actividades**: es la misma garantía de «Paciente confirmado» que la búsqueda por código, que se conserva intacta.
- **Filtro del listado:** sigue siendo por código (`codigo_paciente`), porque es el único filtro que admite `GET /actividades`.

## 3. Cambios

- **Encabezado:** el mismo patrón que Pacientes, Agenda y Dashboard, con `Button` para «Registrar actividad».
- **Filtros:**
  - control segmentado de período (Día, Semana, Mes y Año, con `aria-pressed`);
  - campos en una línea en escritorio y en una rejilla de 2 columnas en móvil;
  - «Aplicar» como `Button` primario y «Limpiar» como fantasma;
  - se conservan la animación `activity-filter-enter`, «Cambios sin aplicar», la limpieza al mes actual y el comportamiento de desplazamiento: altura máxima calculada, desplazamiento interno y desplazamiento recordado al aplicar.
- **Total del período:** franja compacta con icono, nota explicativa e importe destacado con cifras tabulares.
- **Listado:**
  - fila de **tabla densa desde 1024 px** (Paciente · Actividad · Fecha · Precio · acciones) con encabezados de columna;
  - **tarjeta compacta en móvil**;
  - el paciente se identifica con **iniciales**, nombre y código; sin paciente se muestra «—», sin inventar datos;
  - «Vinculada a cita» y «Sin cita vinculada» con `StatusBadge`;
  - precio alineado a la derecha;
  - se conservan `IncrementalList` («Mostrar más»), la región desplazable con foco y su altura.
- **Menú de acciones:** mismo comportamiento (posicionamiento, flechas, Inicio, Fin, Escape con foco devuelto y cierre al hacer clic fuera). Ahora tiene iconos, área de 40 px y «Eliminar» en tono de peligro.
- **Formularios:**
  - secciones «Paciente» y «Detalle»;
  - el código va primero y conserva el foco inicial; debajo, la búsqueda por nombre;
  - ficha «Paciente confirmado» en verde;
  - `FormField` para la fecha y la actividad;
  - precio con símbolo;
  - `Notice` para los errores;
  - `Button loading`;
  - mismas validaciones (precio, máximo de 99.999.999,99, confirmación obligatoria, identidad fija en las actividades vinculadas o sin paciente).
- **Eliminación:** diálogo de revisión con iniciales, datos y `Button danger`. Se conservan las animaciones de apertura y cierre de 270 ms y la devolución del foco al disparador.
- **Aviso de éxito:** `Notice` que se puede cerrar.
- **Archivos:**
  - `ActivitiesPage.tsx` se dividió en `ActivityForm.tsx`, `ActivityPatientPicker.tsx` y `activityDisplay.ts` (funciones puras);
  - la página pasa de 305 a unas 210 líneas, sin cambios de lógica;
  - `activities.css` solo contiene reglas del módulo, y una prueba lo verifica.
- **Pruebas deterministas de la 4.2 conservadas** (temporizadores controlados en `ActivitiesPage.test.tsx`). Las 41 pruebas originales del archivo pasan **sin modificaciones**.

## 4. Pruebas nuevas

**`stage44Activities.test.tsx` (6):**
- búsqueda por nombre con `GET /pacientes`, confirmación por código y registro con la carga útil exacta (`codigo_paciente`, `fecha`, `actividad`, `precio`);
- sin consulta con menos de 2 caracteres y elección con el teclado;
- iniciales e insignias de cita, sin menús para la asistente;
- aviso de éxito que se puede cerrar;
- aislamiento de `activities.css`;
- **(01-12)** tras una caída de conexión, cualquier «Reintentar» recupera el total y el listado.

**E2E `e2e/actividades.e2e.cjs` (23):**
- indicador del Dashboard antes;
- **código inexistente → error real del backend**;
- **selector por nombre → código real confirmado**;
- **doble clic → 1 actividad** (contada en la base);
- animaciones de apertura y cierre;
- filtros por código y día, «Cambios sin aplicar» y limpieza;
- **Dashboard +1**;
- edición del precio, comprobada en la base y en la fila;
- cancelar la eliminación no borra y confirmar sí;
- **Dashboard vuelve al valor inicial**;
- sin conexión con «Reintentar»;
- asistente a 375 px sin acciones y sin desbordamiento;
- **403 real** al registrar como asistente;
- `/caja` por URL directa bloqueada;
- sin errores JS, sin 5xx y sin diálogos nativos.

**Corrección del propio E2E:** `waitForLoadState('networkidle')` vuelve al instante en una SPA ya cargada, y el backend aislado (`php -S`, un solo proceso) tardaba más que la espera fija. Ahora el guion espera la respuesta real. **No era un defecto de la aplicación**: se verificó con una traza de peticiones.

## 5. Validación final del conjunto

Ejecutado el 01-12-2026 sobre el código definitivo, contra el entorno aislado (PostgreSQL desechable en 55432, copia de `origin/backend` en 8010, Vite en 5180), con las barreras revalidadas por `npm run e2e:preparar`.

| Guion | Resultado |
|---|---|
| `e2e:clinico` (4.3) | **34/34** ×2 |
| `e2e:actividades` (4.4) | **23/23** ×2 |
| `e2e:pacientes` (regresión 4.2) | **43/43** ×2 |
| `e2e:capturas-clinico` (Axe + desbordamiento + área táctil, 6 anchos) | **84/84** |
| `e2e:regresion` (16 vistas de doctora y asistente, 375 y 1440 px) | **35/36**; la falla es la preexistente de Reportes a 375 px (§6) |

**Defecto de la aplicación corregido (01-12):** ante una caída de conexión, el total y el listado muestran cada uno su estado de error con «Reintentar», y el primero solo reintentaba el total: el listado seguía en error. Ahora cualquier «Reintentar» vuelve a pedir **todo lo que falló** (`retryFailed` en `ActivitiesPage.tsx`), con su prueba unitaria.

**Guiones E2E desactualizados o dependientes del tiempo (no eran defectos de la aplicación):**
- `pacientes.e2e.cjs` seguía esperando un `window.confirm` nativo al descartar cambios, que la 4.3 sustituyó por `ConfirmDialog`. Ahora comprueba el diálogo propio con el foco en «Seguir editando», que rechazar conserva lo escrito y que **no** aparece ningún diálogo nativo.
- En el mismo guion, la espera del registro (`/registrado/i`) coincidía con otro texto de la página antes de que respondiera el POST. Ahora espera el cierre real del diálogo. Un rastreo confirmó que el foco vuelve a «Registrar paciente» al cerrarse.
- «Reintentar recupera el listado» (Pacientes y Actividades) usaba esperas fijas. Ahora espera la respuesta real. En Actividades, además, acepta el estado vacío: el 01-12 el mes en curso aún no tiene actividades y la vista vacía también es una recuperación correcta (se verificó con una traza: la petición devuelve 200 y se muestra «Sin actividades en esta vista»).
- Al ejecutarse varias veces, la base desechable acumula pacientes ficticios y el backend de un solo proceso responde más despacio: por eso fallaban las esperas fijas que el 30-11 sí pasaban.

## 6. Limitaciones y deuda técnica

1. **Backend:**
   - `GET /actividades` filtra solo por código de paciente; la búsqueda por nombre se resuelve con `/pacientes` en el formulario.
   - No hay paginación de servidor en el listado (se mantiene «Mostrar más» en el cliente).
2. **Preexistente, fuera del alcance:** en **Reportes** a 375 px, los contenedores de tabla con desplazamiento horizontal no son enfocables (Axe `scrollable-region-focusable`, 2 nodos). Se recomienda corregirlo en la etapa que modernice Reportes (`tabIndex={0}`, `role="region"` y `aria-label`).
3. `window.confirm` sigue solo como respaldo en `odontogramUnsavedChanges.ts`, que no se ejecuta en la aplicación (ver el cierre de la 4.3).
4. El formulario de actividades no protege los cambios sin guardar. No lo hacía antes y las pruebas originales cierran el diálogo con cambios; añadirlo exige autorizar el ajuste de esas pruebas.
5. Siguen el aviso de bundle de más de 500 kB y las 5 vulnerabilidades de desarrollo ya conocidas (producción en 0).
6. No verificado: Firefox, Safari, lectores de pantalla reales y dispositivos táctiles físicos.

## 7. Verificación Git y respaldo

Verificación del 01-12-2026:
- Rama `frontend-web`, HEAD `f6987fa` (= `origin/frontend-web`). El código de las etapas 4.3 y 4.4 lo incorporó el equipo en ese commit («cambios en el fronted», 30-11-2026). En esta sesión no se hicieron commits, push ni cambios de rama.
- Cambios pendientes de revisión (solo `frontend-web`: 8 archivos de código y pruebas, +123/−15, más la documentación):
  - `src/features/patients/OdontogramPreview.tsx` (mensaje de conflicto);
  - `src/components/ui/AccessibleDialog.tsx` (trampa de foco);
  - `src/features/activities/ActivitiesPage.tsx` («Reintentar» unificado);
  - pruebas `stage43Clinical.test.tsx` y `stage44Activities.test.tsx`;
  - guiones `e2e/clinico.e2e.cjs`, `e2e/actividades.e2e.cjs` y `e2e/pacientes.e2e.cjs`;
  - documentación de `docs/auditoria-2026/`.
- `backend-api/`: 0 cambios. La copia desechable no se modificó en esta sesión.
- Credenciales versionadas: ver [../VERIFICACION_CREDENCIALES.md](../VERIFICACION_CREDENCIALES.md). `frontend-web` está limpio. Se recomienda rotar las contraseñas literales de la guía de eventos del backend (hallazgo C-1).
- Propuesta de commit (no ejecutada): `fix(frontend-web): cierre 4.3/4.4 — conflicto del odontograma, trampa de foco y reintento unificado en Actividades`.
- Respaldo: el código previo está íntegro en `f6987fa`; los cambios de esta sesión son los 8 archivos listados más la documentación. Las evidencias pesadas (capturas) siguen fuera de Git por `.gitignore`.

La Etapa 4.5 no se inicia sin autorización.
