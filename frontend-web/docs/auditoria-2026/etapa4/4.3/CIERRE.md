# Cierre — Etapa 4.3: Historial clínico, evaluación, odontograma y evidencias

Fecha: 30-11-2026 · Rama `frontend-web` · HEAD `a1e1d12` · Sin commits ni push · Línea base: cierre de la 4.2 (588 pruebas)

| Validación (código definitivo, tras la 4.4) | Resultado |
|---|---|
| Vitest | **606/606** en 61 archivos, en 3 ejecuciones seguidas. Incluye las **588 de la línea base** y **13 nuevas de la 4.3** (5 más en la 4.4). Ninguna prueba eliminada |
| oxlint · `tsc -b` | 0 errores · 0 avisos · 0 errores de tipos |
| Build | OK. El CSS global baja de 105,11 kB a **99,54 kB**: el odontograma sale de `index.css` y `clinical.css` (26,11 kB) se carga con el expediente |
| E2E clínico real (`npm run e2e:clinico`) | **30/30** en dos ejecuciones consecutivas (`resultados/e2e-clinico-*.json`) |
| Capturas, Axe y desbordamiento (`npm run e2e:capturas-clinico`) | **80/80** en 375, 768, 1024, 1280, 1440 y 1920 px. 0 violaciones WCAG 2.2 AA y sin scroll horizontal (`capturas/despues/capturas.json`) |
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
