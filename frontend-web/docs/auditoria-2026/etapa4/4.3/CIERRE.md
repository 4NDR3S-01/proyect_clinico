# Cierre — Etapa 4.3: Historial clínico, evaluación, odontograma y evidencias

Fecha: 30-11-2026 · Rama `frontend-web` · HEAD `a1e1d12` · Sin commits ni push · Línea base: cierre de la 4.2 (588 pruebas)

| Validación (código definitivo, verificación final del 01-12-2026) | Resultado |
|---|---|
| Vitest | **609/609** en 61 archivos, en 2 ejecuciones seguidas (`../verificacion-2026-12-01/vitest-final-*.txt`). Incluye las **588 de la línea base** y **15 nuevas de la 4.3** (13 del 30-11 + 2 del 01-12) y 6 de la 4.4. Ninguna prueba eliminada (el 30-11: 606/606 en 3 ejecuciones) |
| oxlint · `tsc -b` | 0 errores · 0 avisos · 0 errores de tipos |
| Build | OK. El CSS global baja de 105,11 kB a **99,54 kB**: el odontograma sale de `index.css` y `clinical.css` (26,11 kB) se carga con el expediente |
| E2E clínico real (`npm run e2e:clinico`) | **34/34** en dos ejecuciones consecutivas el 01-12 (`../verificacion-2026-12-01/clinico-final-*.json`): las 30 anteriores + 4 de concurrencia y pieza sin observación (§7). El 30-11: 30/30 ×2 |
| Capturas, Axe y desbordamiento (`npm run e2e:capturas-clinico`) | **84/84** el 01-12 en 375, 768, 1024, 1280, 1440 y 1920 px (`../verificacion-2026-12-01/capturas-clinico.json`; el 30-11: 80/80). 0 violaciones WCAG 2.2 AA y sin scroll horizontal |
| Área táctil del odontograma | 32 piezas de al menos **33×66 px** a 375; **65×66** a 768 y 1024; 63×66 a 1280; 37×70 a 1440; 48×70 a 1920 |
| Claude in Chrome | Odontograma: selección, estado, observación, guardado y recarga persistente. Evidencias: vista previa con blob en memoria, foco dentro del diálogo y Escape que lo cierra y devuelve el foco |

## 1. Inspección inicial (antes)

- Capturas «antes» con Axe: 52/52 sin violaciones (`capturas/antes/`), así que el punto de partida era accesible. Los problemas eran de diseño y de funcionamiento.
- **Defecto funcional del odontograma (anterior a la etapa).** Laravel (`ConvertEmptyStringsToNull`) guarda las observaciones vacías como `null`, y el frontend exigía texto. Tras guardar una pieza sin observación, el odontograma pasaba a «formato anterior», mostraba **0 piezas marcadas** y **dejaba de ser editable**. Se reprodujo con datos ficticios (captura `antes/odontograma-375.png`).
- **Defecto del historial (anterior a la etapa).** Un segundo envío durante el guardado (doble Ctrl+Enter o doble clic) reiniciaba `isSubmitting` de React Hook Form mientras el primer PUT seguía pendiente, y volvía a habilitar campos y botones. Lo detectó una prueba nueva.
- Duplicaciones: «Datos generales del paciente» repetía, en una tarjeta completa, el código, el nombre y la cédula del encabezado.
- Había 6 `window.confirm` en el alcance: historial, evidencias, odontograma (×2), «Descartar cambios» de Pacientes y la guarda de navegación (más el cierre de sesión con cambios pendientes).

## 2. Cambios

### Confirmación compartida (sistema de diseño)

- `ConfirmDialog` (`alertdialog`): el foco inicial va a la acción segura, y Escape, el fondo y la X **equivalen a cancelar**.
- `useConfirmDialog()`: confirmación basada en promesas. Si se pide una nueva con otra abierta, o si el componente se desmonta, la pendiente se resuelve como cancelada.
- `discardChangesOptions()`: textos comunes («¿Descartar los cambios?» · «Seguir editando» · «Descartar cambios»).
- `AccessibleDialog`: pila de diálogos, de modo que solo el superior atiende Escape y Tab (confirmación sobre un formulario), y prop `role`.
- **Sustituidos:**
  - historial (cancelar edición);
  - evidencias (cerrar el formulario con cambios);
  - odontograma («Descartar cambios» y «Consultar nuevamente»);
  - **Pacientes, «Descartar cambios» (pendiente de la 4.2)**;
  - guarda de navegación (`UnsavedNavigationGuard`: Atrás, enlaces y navegación programática);
  - cierre de sesión con cambios pendientes.
- Queda un solo `window.confirm`, en `odontogramUnsavedChanges.ts`. Es la vía de respaldo para cuando no hay router de datos: un manejador de clic síncrono en fase de captura que no puede esperar una promesa. En la aplicación nunca se usa, porque la guarda del router siempre está presente.

### Historial clínico

- Disposición en dos columnas:
  - ficha principal;
  - columna lateral «Datos generales del paciente», **reducida a teléfono, dirección y fecha de nacimiento**. Código, nombre y cédula ya están en el encabezado, y una prueba lo verifica.
- Estado con `StatusBadge` (Registrado · En edición · Sin registrar) y completitud real: «N de 5 apartados con información registrada». Los vacíos y los compuestos solo de espacios no cuentan.
- Lectura: «Información general» en una franja compacta y tres bloques narrativos diferenciados por icono, color de borde y título: antecedentes, cirugías y medicación. «No registrado» se muestra en cursiva atenuada.
- Edición:
  - `FormField` para los campos cortos;
  - áreas de texto que crecen con el contenido (`field-sizing`, con mínimo y máximo);
  - **barra de acciones fija al pie solo cuando hay cambios**;
  - **Ctrl/⌘ + Enter para guardar**;
  - campos de solo lectura y `aria-busy` durante el guardado, como en la 4.2;
  - guarda contra un segundo envío.
- El esquema Zod, los 5 campos, POST/PUT y la sincronización tras 404, 422 o una respuesta inválida no cambian.

### Evaluación clínica (diagnósticos y tratamientos)

- Apartados en un control segmentado (los mismos 3 botones con `aria-pressed` y las mismas rutas).
- **Línea de tiempo cronológica**, ordenada por fecha y hora de la cita, con un marcador de día, mes y año. Diagnóstico (azul) y tratamiento (verde) se diferencian con etiqueta e icono, y la **observación** tiene su propio estilo de nota.
- Estados vacío, de carga y de error con los componentes compartidos. La asistente ve un `Notice` y no se le hace ninguna petición, igual que antes.
- **No se generan diagnósticos ni se inventan datos.** El registro sigue haciéndose en Citas médicas («Ir a Citas médicas»).

### Odontograma

- **Corrección:** `toothSchema.note` acepta `null` y lo interpreta como texto vacío. Lo que se envía no cambia.
- Diseño: leyenda con recuento por estado; arcadas con cuadrantes numerados (1·2 / 4·3), línea media y orientación «Derecha / Izquierda del paciente».
- Cada estado se distingue por **color + inicial + texto**: S Sano · C Caries · R Restauración · A Ausente (borde discontinuo) · E Por evaluar.
- Panel de la pieza con:
  - nombre anatómico FDI («Primer molar superior derecho»);
  - botones de pieza anterior y siguiente;
  - estados como tarjetas seleccionables;
  - observación con contador (250).
- **Teclado:** foco itinerante, en el que las flechas recorren la arcada, arriba y abajo cambian de arcada, e Inicio y Fin van a los extremos.
- Retroalimentación:
  - «Cambios sin guardar · N piezas modificadas»;
  - barra fija mientras hay cambios;
  - pulso en las piezas recién guardadas;
  - aviso que se puede cerrar.
- A partir de un ancho de contenedor de 42rem, las arcadas se muestran en espejo. Por debajo se apilan, con piezas más grandes en 768–1280 px.
- Sin cambios en las reglas: mismos 5 estados, mismo espacio de nombres `frontend_web_v1`, mismos datos de otros formatos preservados, misma comprobación de conflicto antes de guardar o eliminar, y el formato no compatible sigue en solo lectura.
- **Superficies dentales:** el backend guarda `datos` como JSON libre (`required|array`), sin modelo ni validación de superficies. Añadirlas sería un formato nuevo que ningún otro cliente interpreta, así que **no se simulan** (ver §5).

### Evidencias clínicas

- Galería en tarjetas que se diferencian por tipo (Radiografía · Caso clínico · Documento: color, icono y formato).
- **Miniaturas** solo de imágenes de hasta 5 MB y cuando la tarjeta es visible (`IntersectionObserver`), descargadas por el endpoint protegido.
- **Vista previa** en un diálogo (imagen o PDF en `iframe`), con «Descargar» y «Abrir en otra pestaña».
- Filtro por tipo, sin peticiones nuevas, y orden cronológico.
- Carga:
  - **arrastrar y soltar**, conservando el selector tradicional;
  - ficha del archivo con «Quitar»;
  - **validación al seleccionar**: extensión, MIME y tamaño de 20 MB, iguales a `mimes:jpg,jpeg,png,webp,pdf|max:20480`;
  - **progreso real** (`onUploadProgress`, sin cambiar la petición) y luego «Procesando en el servidor…»;
  - diálogo bloqueado mientras dura la subida;
  - un solo envío.
- Eliminación con `ConfirmDialog`: «Volver» nunca elimina.
- **Seguridad:** los archivos solo viven como `blob:` en memoria y se revocan al salir. Nada pasa por `localStorage` ni `sessionStorage` (verificado en Vitest y E2E), y no se exponen tokens ni rutas internas.

## 3. Pruebas

**Adaptadas, sin perder garantías.** Pasan de `window.confirm` al nuevo diálogo y, además, verifican que el diálogo nativo **no** se invoca.

| Archivo | Pruebas | Garantía conservada |
|---|---|---|
| `UnsavedNavigationGuard.test.tsx` | 3 | Atrás rechazado conserva el borrador y luego sale al confirmar; sin doble aviso, y **Escape no descarta**; cerrar sesión rechazado no cierra la sesión |
| `patientPages.test.tsx` | 1 | Rechazar el descarte conserva lo escrito y confirmar cierra sin PUT |
| `patientPages.test.tsx` | 3 | Los 6 datos generales siguen visibles una sola vez (3 en el encabezado y 3 en la columna lateral), con la misma fecha formateada y los mismos valores nulos |
| `stage42Patients.test.tsx` | 2 | Escape inmediato pide confirmación, y Escape en la confirmación cancela; sin cambios, cierre directo con el foco devuelto |
| `ClinicalHistorySection.test.tsx` | 2 | Cancelar con cambios pide confirmación; descartar no hace PUT; rechazar conserva el formulario |
| `PatientEvidenceSection.test.tsx` | 4 | La eliminación es ahora un `alertdialog`; la subida recibe además el callback de progreso; la carga útil es idéntica |

**Nuevas en `stage43Clinical.test.tsx` (13):**
- confirmación compartida (foco seguro, Escape solo en el diálogo superior, `true` solo al confirmar);
- `note: null` de Laravel sigue siendo editable;
- nombre FDI y navegación por teclado;
- descartar con confirmación y recuento de piezas;
- resaltado tras guardar y aviso que se puede cerrar;
- completitud del historial sin duplicar la identidad;
- Ctrl+Enter sin doble PUT y con `readonly` / `aria-busy`;
- línea de tiempo ordenada con observación diferenciada;
- validación al seleccionar y arrastrar y soltar;
- progreso real con el diálogo bloqueado y sin almacenamiento;
- filtro por tipo sin peticiones;
- aislamiento de `clinical.css`.

**E2E real `e2e/clinico.e2e.cjs` (30 comprobaciones):**
- historial: confirmación al navegar, «Seguir editando», Ctrl+Enter y persistencia tras recargar;
- odontograma: 32 piezas, editable tras guardados reales, flechas, guardado, pulso, persistencia de estado y observación, descartar;
- línea de tiempo real;
- evidencias:
  - `.txt` rechazado al seleccionarlo;
  - 21 MB rechazado sin enviarse;
  - **422 real** con un PNG falso;
  - doble clic, que crea **1** registro (contado en la base);
  - vista previa `blob:`;
  - nada en el almacenamiento;
  - cancelar no elimina y confirmar sí;
- historial sin conexión con «Reintentar»;
- **401** con un token inválido, que lleva a «/acceso»;
- asistente en solo lectura en las tres secciones;
- **403** real del backend al guardar el odontograma como asistente;
- sin errores JS, sin 5xx y **sin diálogos nativos**.

## 4. Seguridad del entorno E2E (ampliada)

Hallazgo durante la etapa: la copia aislada tenía el disco `ftp` de las evidencias apuntando a un **host externo de la red** (`FTP_HOST` no local) y una **clave de Brevo** con valor. La primera subida falló sin escribir nada (`creating parent directory failed`).

Medidas tomadas:
- **Solo en la copia desechable**, el disco `ftp` se redirigió a un disco local (`storage/app/ftp-desechable`) y la clave de correo se vació. El backend original no se tocó.
- **Barrera nueva en `e2e/lib.cjs`**, antes de cualquier escritura: rechaza un disco `ftp` con un host no local (salvo que use el driver `local`) y cualquier `BREVO_API_KEY` con valor. Ambos rechazos se verificaron.

## 5. Limitaciones del backend

1. **Superficies dentales:** no hay modelo ni validación de superficies (el campo `datos` admite cualquier JSON). No se implementan para no crear un formato que el backend no valida y que ningún otro cliente interpreta.
2. Diagnósticos y tratamientos se leen de `GET /agenda?tipo=cita_medica` (todas las citas, que se filtran en el cliente). No hay un endpoint por paciente ni para registrar un diagnóstico fuera de una cita.
3. El historial clínico es un único registro sin marcas de tiempo expuestas en el contrato del frontend, así que no hay cronología propia del historial.
4. No hay una vista previa del archivo servida por el backend: se descarga el archivo completo por el endpoint protegido (por eso las miniaturas se limitan a imágenes de hasta 5 MB).

## 6. Capturas representativas

- `capturas/antes/`: historial, odontograma, diagnóstico, evidencias y actividades a 375, 768, 1024 y 1440 px.
- `capturas/despues/`: las mismas vistas en los 6 anchos, más la edición del historial y el registro de evidencias a 375 y 1440.
- Las imágenes quedan fuera de Git por `.gitignore` y se conservan en el respaldo.

La Etapa 4.4 se ejecutó a continuación, con autorización.

## 7. Verificación final y cierre (01-12-2026)

La sesión anterior se interrumpió con el código ya terminado (incorporado por el equipo en `f6987fa`) y solo faltaban marcadores del informe. Se reanudó comprobando el estado real: árbol limpio, entorno aislado detenido. Se reactivaron PostgreSQL desechable (55432), la copia del backend (8010) y Vite (5180); `npm run e2e:preparar` volvió a validar todas las barreras.

**Odontograma: guardado sin observación.** Verificado tres veces: Vitest (`note: null`), E2E nuevo (pieza guardada sin observación → el backend la persiste con `note` vacío/`null` → tras recargar está marcada y es editable, sin «Solo lectura» ni «formato anterior») y Claude in Chrome (pieza 14 «Sano» sin observación → 9 piezas marcadas tras recargar, radios y observación habilitados, «Guardar odontograma» presente).

**Modificaciones simultáneas (riesgo de sobrescritura).** El backend reemplaza `datos` completo con `updateOrCreate`, sin versión, `updated_at` en el contrato, `ETag` ni respuesta 409: la última escritura gana. Dentro de esas capacidades, el frontend ya volvía a consultar el odontograma justo antes de cada `PUT`/`DELETE` y abortaba si difería de lo cargado. Cambios del 01-12:
- `OdontogramPreview.tsx`: el conflicto se distingue de un error genérico. Mensaje: «Otra persona modificó este odontograma desde que lo abriste, así que no se guardó nada…». Los cambios locales se conservan y se indica «Consultar nuevamente».
- Prueba unitaria nueva y 3 comprobaciones E2E reales: otra sesión guarda la pieza 48 por la API mientras la página tiene el odontograma abierto. Resultado: el guardado se aborta, la pieza ajena sigue en la base, la local no se escribe y lo editado sigue en pantalla. «Consultar nuevamente» (con confirmación propia) muestra la versión ajena y sigue siendo editable.
- **Alcance de la garantía:** el control de concurrencia del frontend es **preventivo** y **no garantiza atomicidad**. Detecta los cambios ajenos ocurridos entre la carga y el guardado, pero dos `PUT` casi simultáneos aún pueden pisarse, porque la comprobación y la escritura son dos peticiones distintas y el servidor no las vincula.
- **Riesgo residual (backend):** queda una ventana de milisegundos entre la consulta de verificación y el `PUT` que solo puede cerrarse en el servidor, con un control optimista (`updated_at` o versión → 409) o un `PATCH` por pieza. Se recomienda al responsable del backend. No se simula en el cliente.

**Diálogos (`AccessibleDialog` / `ConfirmDialog`).**
- **Corregido:** si el foco quedaba fuera del panel (por ejemplo, en `body` tras pulsar el fondo o al desaparecer un control), Tab salía a la página de detrás. Ahora vuelve al primer control (o al último con Mayús+Tab). Además, los elementos con `tabindex="0"` cuentan como extremos del ciclo.
- Prueba unitaria nueva: Tab y Mayús+Tab ciclan en la capa superior, Tab con el foco en `body` vuelve a la confirmación, y Escape cierra capa por capa devolviendo el foco al disparador de cada una.
- **Claude in Chrome**, con el formulario de evidencias y su confirmación superpuesta:
  - Escape con cambios abre «¿Descartar los cambios?» con el foco en «Seguir editando»;
  - Tab cicla Descartar → X → Descartar, y Tab con el foco en `body` vuelve a la confirmación;
  - Escape cierra solo la confirmación, conserva el texto y devuelve el foco al campo;
  - «Descartar cambios» cierra todo y devuelve el foco a «Registrar evidencia», con el scroll restaurado y sin registro creado.
  - Historial: navegar con cambios abre la confirmación; Escape conserva la ruta y el texto; «Descartar y salir» navega sin persistir.

**Correcciones de los guiones E2E (no de la aplicación):** la comprobación nueva de la pieza sin observación no era idempotente (en la 2.ª ejecución no había cambios y «Guardar» seguía deshabilitado). Ahora alterna el estado según lo guardado.

**Seguridad:** barreras E2E de PostgreSQL, FTP y Brevo conservadas y revalidadas. Verificación de credenciales versionadas: [VERIFICACION_CREDENCIALES.md](../VERIFICACION_CREDENCIALES.md). `frontend-web` está limpio; hay hallazgos en documentación del backend que deben rotarse.

**Backend original:** sin cambios. Solo se usó la copia desechable, sin modificarla en esta sesión.

**Commit `f6987fa` (verificado en solo lectura):** autor del equipo, 30-11-2026 19:32, «cambios en el fronted». Incluye 226 archivos, **todos dentro de `frontend-web/`**: 119 de código, pruebas y E2E, 103 de documentación y 4 de configuración y diseño (`.gitignore`, `package.json`, `package-lock.json` y `design-system.html`). No contiene `.env`, claves ni certificados. Es el HEAD de `frontend-web` y coincide con `origin/frontend-web`: no hay commits posteriores. Los cambios del 01-12 están sin confirmar en el árbol de trabajo, y no se alteró el historial.

