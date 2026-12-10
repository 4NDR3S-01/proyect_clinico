# Cierre de la Etapa 3: Dashboard, navegación e interfaz general

| Dato | Valor |
|---|---|
| Fecha | 25 de noviembre de 2026 |
| Rama | `frontend-web` (sin commits, push ni cambios de rama) |
| Alcance | Solo `frontend-web`. `git status`: **0 cambios fuera de `frontend-web/`** |
| Línea base | Cierre de la Etapa 2: 538/538 pruebas. Al empezar se congeló una copia del árbol de trabajo, que es la versión «antes» de todas las capturas |
| Base de diseño | Sistema de la Etapa 2 ([`../../sistema-diseno/README.md`](../../sistema-diseno/README.md), actualizado con el §4 «Layout administrativo») |

## Resumen ejecutivo

**La Etapa 3 está completada.** Cambios principales:

- **Dashboard:** se rediseñó con datos reales. Se eliminó la imagen decorativa y se añadieron «Actividades recientes», la cita «Próxima» y los contadores.
- **Menú lateral:** se reorganizó en 4 grupos por tarea, con modo contraído y cajón móvil.
- **Encabezado:** muestra la sección y el título del módulo, con fecha y un menú de perfil nuevo.
- **Tipografía:** se corrigió la regla global que anulaba los tamaños y pesos de botones y campos.

Todas las rutas, permisos, consultas y flujos se mantienen.

**Verificación de cierre (25-11-2026, noche):** se completó la regresión interactiva que faltaba (§7) y se repitió la validación final sobre el código definitivo, sin modificar ningún archivo de código. Resultado: **460/460 comprobaciones** en la versión actual, sin errores JS ni respuestas 5xx. Los permisos, los accesos rápidos y el odontograma se comportan igual que en la versión anterior a la Etapa 3.

| Validación | Resultado real |
|---|---|
| oxlint | ✅ 0 avisos y 0 errores (`resultados/lint.txt`) |
| TypeScript (`tsc -b`) | ✅ 0 errores (`resultados/tsc.txt`) |
| Vitest | ✅ **549/549** en 56 archivos: las **538 de la línea base sin cambios** (ningún archivo de prueba existente modificado) + **11 nuevas** (`resultados/vitest.txt`) |
| Build | ✅ OK. JS principal 606,57 kB (gzip 189,91; −0,38 kB). CSS 107,81 kB (gzip 22,37; −0,30 kB) |
| Axe (WCAG 2.0/2.1/2.2 A/AA) | ✅ **0 nodos con violación antes y después** en 34 combinaciones: 13 vistas de la doctora, 3 de la asistente, dashboard en 5 anchos por rol, menú móvil, menú de perfil y páginas públicas |
| Anchos 375 · 768 · 1280 · 1440 · 1920 | ✅ Sin desbordamiento horizontal en ninguna de las 32 capturas medidas |
| Roles | ✅ Doctora (10 módulos, 4 grupos) y asistente (Dashboard, Pacientes, Actividades; 2 grupos) |
| Textos < 12 px | 264 → **128** apariciones (−52 %). Las restantes son etiquetas en mayúsculas de 11 px y contenido interno de los módulos (§6) |
| Errores JS y 5xx | ✅ 0 en ambas versiones |
| **Validación final repetida** (`resultados/final/`) | ✅ oxlint 0 · `tsc -b` 0 · build OK (mismos tamaños) · Vitest **549/549** (ver nota) |
| **Regresión interactiva final** (`regresion-final/`) | ✅ **460/460** después · 459/460 antes (el único «fallo» de antes es que el menú de perfil no tenía animación porque aún no existía) |
| Axe en la regresión final | ✅ 0 violaciones en 39 vistas por versión (2 roles × 375/768/1440 × todos los módulos permitidos) |

> **Nota sobre Vitest:** en el primer intento de la validación final falló 1 prueba: `ActivitiesPage.test.tsx › closes Eliminar actividad with a local exit transition…`, que espera el foco tras una transición de salida. La prueba y el módulo son idénticos a la versión anterior a la etapa. Aislada pasó 5 de 5 veces y la suite completa repetida dio 549/549. Se trata como **intermitente por tiempos** (la máquina tenía a la vez Vite ×2, PHP y PostgreSQL). Se conservan los dos registros: `vitest-intento1-fallo-intermitente.txt` y `vitest.txt`.

---

## 1. Decisiones de diseño

### 1.1 Dashboard (`features/dashboard/DashboardPage.tsx`, `index.css`)
| Antes | Después | Por qué |
|---|---|---|
| Imagen decorativa de un sillón dental (~220 px de alto) | Eliminada. Introducción compacta: *kicker*, `h1` y descripción | No aportaba información y desplazaba los indicadores por debajo de la línea de visión |
| Tarjetas con icono circular de 64 px y una etiqueta de color («Hoy», «Total») que competía con el dato | Tarjeta con acento lateral de color, icono de 40 px, periodo en una etiqueta neutra, etiqueta visible, **valor de 28–32 px con cifras tabulares** y detalle | La jerarquía es valor > etiqueta > detalle. El color identifica la categoría sin restar contraste. La etiqueta también se ve durante la carga |
| Agenda: paciente primero, hora en la segunda columna y acción «⋯» | **La hora es la primera columna (inicio y fin)**, después paciente con código, motivo, estado y «›». Contador «N citas». **Distintivo «Próxima»** en la primera cita programada cuya hora no ha pasado | El personal busca la agenda por hora. «Próxima» se calcula solo con la agenda real y la hora local, y se actualiza cada minuto |
| Sin actividad reciente; el rol asistente tenía la columna lateral casi vacía | Nuevo panel **«Actividades recientes»**: las 5 últimas del mes, con paciente, fecha e importe, calculadas con los datos de `/actividades` que el dashboard **ya consultaba** (sin llamadas nuevas). Para la asistente es el panel principal | Aprovecha el espacio y da contexto sin inventar datos |
| Accesos rápidos en fila de 4 | Cuadrícula de 2 columnas, objetivos ≥ 76 px, icono y texto | Más fáciles de pulsar; se mantienen los mismos 4 accesos, permisos y `state.dashboardAction` |
| Skeleton plano | Skeleton con brillo (`admin-shimmer`), las mismas clases y estructura; entrada con *fade* de 200 ms; sin animación con `prefers-reduced-motion` | Carga más perceptible sin cambiar el contrato de las pruebas |

**Actualización automática:** se conservan las mismas claves de consulta (`agenda`, `dashboard-report`, `activities`, `patients`), así que las invalidaciones tras crear o editar siguen refrescando los indicadores. Las pruebas existentes de refresco pasan sin cambios.

### 1.2 Menú lateral (`layouts/AppLayout.tsx`, `index.css`)
- **4 grupos** con `role="group"` y nombre accesible: General (Dashboard) · Atención clínica (Agenda, Citas médicas, Pacientes, Actividades) · Gestión (Caja, Mis servicios, Reportes) · Administración (Usuarios, Configuración). Los grupos sin módulos permitidos se ocultan (la asistente ve 2).
- **Identidad azul sin decoración:** degradado vertical sobrio (#0c2d55 → #081e3b). Se eliminaron las órbitas animadas, los halos, los círculos y la onda inferior. El emblema del diente es ahora una marca estática.
- **Selección y hover:** fondo azul translúcido, contorno sutil, barra cian de 3 px e icono cian en el activo. Hover con fondo blanco al 7 %. Foco blanco de 2 px.
- **Modo contraído (escritorio, 72 px):** se conserva el comportamiento anterior (expandir al pasar el puntero o enfocar, `aria-expanded`). El botón se movió al **pie del menú**. Los grupos se separan con líneas y siguen nombrados para lectores de pantalla.
- **Tablet y móvil (< 1024 px):** el cajón (`role="dialog"`, trampa de foco, Escape) muestra el mismo menú agrupado. Ancho 288 px / 85 vw.
- **Rutas y permisos:** idénticos. El filtrado sigue usando `canAccessArea`.

### 1.3 Encabezado
- Se eliminó la miga redundante «Clínica Dental / Portal clínico». Ahora el contexto es **sección › módulo** (p. ej. «Gestión / Caja»), en 12 px y 18 px.
- **Fecha del día** en una cápsula (≥ 768 px).
- Disparador de perfil en cápsula. **No repite el rol cuando coincide con el nombre** (antes «Doctora / Doctora»). El rol sigue en el nombre accesible y se muestra si el nombre es distinto.
- **Menú de perfil:** avatar real, nombre, «Personal clínico» y correo. Opciones con icono. «Cerrar sesión» queda separado y con estilo destructivo. Se mantienen la navegación con ↑/↓ y Escape, el diálogo de perfil y foto, y la confirmación por cambios sin guardar.

### 1.4 Tipografía y estilos globales
- **Corrección autorizada:** `button, input, select, textarea { font: inherit }` pasó a `@layer base` (`styles/base.css`). Las utilidades de Tailwind ya se aplican: **botones 16 px/400 → 14 px/600** (lo que declaraban los módulos) y campos `text-sm` a 14 px en escritorio.
- **Protección móvil:** por debajo de 768 px los campos se fuerzan a ≥ 16 px (evita el zoom de iOS).
- Tokens `--ds-button-font-size/weight` → `text-sm`/`semibold`. `admin-pill` y `admin-kicker` suben de 11–11,5 px a 12 px.
- `main`: ancho máximo de 1536 a 1600 px y márgenes más compactos (16/24/32 px).

## 2. Impacto de la corrección tipográfica en los demás módulos

Se comparó cada módulo antes y después a 1440 px y, en los principales, a 375 px (`capturas/comparativas/`).

| Módulo | Resultado |
|---|---|
| Agenda, Citas médicas, Caja, Actividades, Pacientes, Servicios, Usuarios, Configuración, Reportes | Botones y campos más compactos (14 px seminegrita), como estaba declarado. **Sin solapamientos, cortes ni desbordamientos**. Los filtros de Citas médicas y de Caja caben en una línea a 1440 px |
| Expediente: Historial, Odontograma, Radiografías | Sin cambios de estructura. Odontograma con las **32 piezas visibles**, selección y panel lateral intactos (`sbs-...odontograma.png`) |
| Móvil (375 px) | Campos a 16 px. Calendario de la Agenda y listas sin desbordamiento |
| Público (`/inicio`, `/acceso`) | Usan sus propias hojas de estilo; axe 0 y sin errores |

## 3. Evidencias visuales

Todas con datos **100 % ficticios** (3 pacientes, 1 asistente, 4 citas del día, 3 actividades, 1 servicio), creados por API en un backend aislado (`origin/backend@7ea26c5`, PostgreSQL 17 desechable). El mismo backend y los mismos datos sirvieron a las dos versiones.

| Carpeta | Contenido |
|---|---|
| `capturas/antes/`, `capturas/despues/` | 49 capturas por versión. Dashboard en 5 anchos × 2 roles, las 13 vistas de la doctora y las 3 de la asistente a 1440 px, menú móvil (375/768), menú contraído (1280/1440/1920), menú de perfil (375/1440) y páginas públicas. `reporte.json` contiene axe, desbordamiento, texto < 12 px, h1 y botón por vista |
| `capturas/comparativas/` | 17 composiciones «antes · después» al 50 %: dashboard 375/768/1280/1440 (doctora) y 375/1440 (asistente); menús de perfil, contraído y móvil; Pacientes, Caja, Agenda, Citas médicas, Reportes y Odontograma |
| `resultados/` | lint, tsc, vitest y build, más los scripts `cap3.cjs` (Playwright + axe), `sbs.cjs` (composiciones) y `reg3.cjs` (regresión interactiva). La contraseña ficticia de los scripts se sustituyó por `process.env.QA_PASSWORD` |
| `resultados/final/` | Validación final repetida al cerrar: lint, tsc, vitest (2 intentos) y build |
| `regresion-final/antes/`, `regresion-final/despues/` | `regresion-<versión>.json` (todas las comprobaciones con su detalle), menú contraído en 1024/1280/1440/1920, contraído con hover, odontograma en 6 anchos y dashboard después de actualizar los indicadores |
| `regresion-final/comparativas/` | Antes · después del odontograma (375/1024/1440/1920), del menú contraído y del dashboard actualizado |

**Inspección y corrección iterativa.** Antes de cada sección se inspeccionó la línea base con Playwright. Después de implementarla se volvió a inspeccionar, y se detectaron y corrigieron estos problemas:
1. El botón hamburguesa aparecía en escritorio: la clase de layout sin capa anulaba `lg:hidden`. Ahora la visibilidad se define en CSS (`@media (min-width:1024px)`).
2. Las etiquetas de los indicadores se partían en dos líneas por el distintivo de periodo. Se reordenó la cabecera de la tarjeta.
3. El contador «N citas» dentro del `h2` alteraba el nombre accesible de la región «Agenda de hoy», y lo detectó una prueba existente. Se movió fuera del encabezado.
4. El subtítulo de la marca se truncaba en el cajón móvil. Ahora se ajusta a la línea.
5. En la medición inicial, la ruta del odontograma del script redirigía al dashboard. Se corrigió (`diagnosticos?apartado=odontograma`) y se repitieron todas las capturas.

**Claude in Chrome** (1707 px, doctora) confirmó:
- los 4 grupos (1/4/3/2 enlaces);
- en `/caja`, el encabezado «Gestión / Caja», el enlace activo «Caja», la fecha y el menú hamburguesa oculto;
- botones a 14 px/600;
- las 8 regiones del dashboard, sin la imagen decorativa;
- la cita «Próxima» = «Reserva Ficticia»;
- las 3 opciones del menú de perfil.

## 4. Pruebas nuevas (11)

| Archivo | Pruebas | Cobertura |
|---|---|---|
| `src/layouts/stage3Layout.test.tsx` | 7 | Grupos y orden por rol (doctora 4, asistente 2, sin módulos restringidos); nombres de grupo en modo contraído; encabezado sección + título sin la miga; perfil sin rol duplicado; reset en `@layer base`; campos ≥ 16 px en móvil y tokens de botón |
| `src/features/dashboard/stage3Dashboard.test.tsx` | 4 | «Actividades recientes»: 5 últimas en orden descendente con importe; «Próxima» y contador de citas, con la hora fijada; panel principal de la asistente sin agenda, caja ni solicitudes (ni consultas a esas API); sin imagen decorativa y con la etiqueta visible durante la carga |

## 5. Archivos modificados

| Tipo | Archivos |
|---|---|
| Producción (6) | `src/layouts/AppLayout.tsx`, `src/features/dashboard/DashboardPage.tsx`, `src/index.css` (sección de layout reescrita; odontograma intacto), `src/styles/base.css`, `src/styles/tokens.css`, `src/styles/components.css` |
| Pruebas nuevas (2) | `src/layouts/stage3Layout.test.tsx`, `src/features/dashboard/stage3Dashboard.test.tsx` |
| Documentación | `docs/sistema-diseno/README.md` (tipografía resuelta y §4 «Layout administrativo»), `docs/auditoria-2026/etapa3/` |

Sin cambios en dependencias, servicios, esquemas, endpoints, rutas (`AppRouter.tsx`) ni permisos (`roleAccess.ts`).

## 6. Limitaciones y pendientes

1. **Interiores de los módulos:** según lo pedido, no se rediseñaron. Algunos módulos conservan cabeceras oscuras con degradado (expediente del paciente), *kickers* propios y etiquetas de tabla de 11 px en mayúsculas (la mayoría de las 128 apariciones < 12 px). Quedan para las etapas de cada módulo.
2. **Imagen sin uso:** `public/images/dashboard/dental-hero-equipment.png` ya no se referencia. No se eliminó para no retirar recursos sin autorización; puede borrarse en una limpieza posterior.
3. **«Próxima» cita:** depende del reloj del equipo. Si el reloj local está mal, el distintivo puede señalar otra cita. No altera ningún dato.
4. **Actividades recientes:** muestra el mes actual, que es lo que la API ya devolvía al dashboard. El primer día del mes puede salir vacía aunque haya registros del mes anterior.
5. **Claude in Chrome:** se verificó por DOM y estilos computados. Las capturas son de Playwright con el canal Google Chrome.
6. **Bundle:** el aviso de Vite (> 500 kB) persiste. Se recomienda dividir el código por rutas en una etapa futura.
7. **Prueba intermitente de Actividades:** ver la nota del resumen. No la causó esta etapa, pero conviene estabilizarla (por ejemplo, con temporizadores falsos) en la etapa de ese módulo.
8. **Odontograma a 1024 px:** con el área de contenido más ancha, el contenedor del gráfico pasa de 576 px y entra en la disposición en fila (16 piezas por arcada), la misma que ya se usaba desde 1280 px. Las piezas miden 30 px de ancho (antes 47 px apiladas por cuadrante): siguen por encima del mínimo de 24 px de WCAG 2.5.8 y las 32 son visibles y seleccionables. Las reglas CSS y el componente del odontograma no cambiaron.
9. **Indicador «Actividades» por API:** la regresión intentó crear una actividad por API con una carga simplificada y no se registró (el contador siguió en 3). Por eso ese caso **no** se da como verificado aquí. Las pruebas de Vitest existentes sobre el refresco de actividades sí pasan.

---

## 7. Regresión interactiva final (cierre)

Se ejecutó `resultados/reg3.cjs` (Playwright, canal Chrome, `es-EC`, `America/Guayaquil`) contra la versión **después** (puerto 5180) y la copia congelada **antes** (puerto 5181), con el mismo backend aislado y los mismos datos ficticios. Hubo un inicio de sesión real por rol. Después la sesión se reutilizó para no superar el límite de 5 inicios por minuto del backend.

| Bloque | Qué se comprobó | Después | Antes |
|---|---|---|---|
| **Menú lateral** (1024/1280/1440/1920) | Hamburguesa oculta; transición de ancho de 0,2 s; contraer → 72 px con `aria-expanded=false`; 10 enlaces con nombre accesible; hover y foco por teclado expanden; al salir el puntero vuelve a contraerse; navegar desde el menú contraído (→ `/caja`) conserva el estado y marca `aria-current`; expandir restaura el ancho | ✅ 60/60 (264 ↔ 72 px) | ✅ 60/60 (272 ↔ 72 px) |
| **Navegación** (375/768/1024/1280/1440/1920 × 2 roles) | Módulos visibles = permitidos; clic en cada enlace → ruta, `h1` y enlace activo correctos; en móvil y tablet el cajón se cierra al navegar, Escape lo cierra y el foco vuelve a «Abrir menú»; sin desbordamiento; axe | ✅ 319/319 | ✅ 319/319 |
| **Desbordamiento horizontal** | `scrollWidth ≤ innerWidth` en cada módulo, ancho y rol, y en el menú contraído y el odontograma | ✅ 0 de 88 | ✅ 0 de 88 |
| **Permisos** (acceso directo por URL) | Doctora: 10 módulos y expediente accesibles. Asistente: Dashboard, Pacientes, Actividades y expediente; Agenda, Citas médicas, Caja, Servicios, Reportes, Usuarios y Configuración muestran «No tienes permiso para acceder a esta sección.» y no aparecen en su menú | ✅ 31/31 | ✅ idéntico |
| **Accesos rápidos** | Doctora: Registrar paciente → `/pacientes` (abre «Datos del nuevo paciente»); Programar cita → `/agenda` («Agendar cita médica»); Registrar actividad → `/actividades` («Datos de actividad»); Registrar egreso → `/caja` («Datos del egreso»). Asistente: solo «Registrar paciente» | ✅ 10/10 | ✅ idéntico |
| **Indicadores del Dashboard** | Alta de paciente desde el acceso rápido → al volver, «Pacientes registrados» +1 (4 → 5). Cita creada por otra vía → al volver con la caché caducada, «Citas programadas» +1 (5 → 6), la cita aparece en «Agenda de hoy» y recibe el distintivo «Próxima» | ✅ 3/3 | ✅ 3/3 |
| **Odontograma** (375/768/1024/1280/1440/1920) | 32 piezas únicas, las 32 visibles dentro del ancho, 4 cuadrantes, selección de la pieza 11 (`aria-pressed`), sin desbordamiento | ✅ 30/30 | ✅ 30/30 |
| **Animaciones y transiciones** | Entrada de página `admin-rise` 0,24 s; agenda y actividades `admin-fade` 0,2 s; acento del enlace activo `admin-accent` 0,2 s; hover del menú 0,2 s; diálogo `admin-dialog-in` 0,24 s con fondo `admin-fade`; cajón móvil `admin-slide` 0,24 s; menú de perfil `admin-menu-in` 0,12 s (nuevo); con `prefers-reduced-motion` todas pasan a `none` | ✅ 7/7 | 6/7 (sin menú de perfil animado) |

**Animaciones retiradas a propósito (§1.2):** `admin-brand-float` y `admin-brand-orbit`, las órbitas decorativas del menú. `dashboard-agenda-appear` se sustituyó por `admin-fade` con la misma duración (0,2 s) y el mismo efecto. Las demás animaciones del sistema (28) se conservan.

**Tipografía en el odontograma:** el número de cada pieza pasa de 16 px a 12 px. Es el `text-xs` que el componente ya declaraba y que la regla global anulaba antes de la corrección (§1.4).

---

**Etapa 3 cerrada. No se ha iniciado la Etapa 4.**
