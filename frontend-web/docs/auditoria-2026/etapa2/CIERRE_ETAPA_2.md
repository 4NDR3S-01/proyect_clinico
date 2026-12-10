# Cierre de la Etapa 2 — Arquitectura frontend y sistema de diseño

| Dato | Valor |
|---|---|
| Fecha | 25 de noviembre de 2026 |
| Rama | `frontend-web` (sin commits, push ni cambios de rama) |
| Alcance | Solo `frontend-web`. Backend, base de datos, app móvil e infraestructura sin cambios (`git status` vacío en esas carpetas) |
| Línea base | Cierre de la Etapa 1: 504/504 pruebas. La copia del árbol de trabajo se congeló antes de empezar y se usó como versión "antes" |
| Documentación del sistema | [`../../sistema-diseno/README.md`](../../sistema-diseno/README.md) y catálogo vivo `design-system.html` (solo en desarrollo) |

## Resumen ejecutivo

**La Etapa 2 queda completada.** El frontend tiene ahora un sistema de diseño centralizado con tres capas: tokens, base y componentes, más 9 componentes React compartidos (5 nuevos y 4 mejorados), documentación interna y un catálogo visual de desarrollo. Los módulos conservan su comportamiento y aspecto: **27 de las 30 combinaciones vista/ancho son idénticas píxel a píxel** frente a la línea base. Las 3 restantes tienen diferencias pequeñas, intencionales y documentadas.

| Validación | Resultado real |
|---|---|
| oxlint | ✅ 0 avisos, 0 errores (`resultados/lint.txt`) |
| TypeScript (`tsc -b`) | ✅ 0 errores (`resultados/tsc.txt`) |
| Vitest | ✅ **538/538** en 54 archivos: las **504 de la línea base intactas** (no se modificó ningún archivo de prueba existente) + **34 nuevas** (`resultados/vitest.txt`) |
| Build | ✅ OK. JS principal 608,85 kB (gzip 190,29; +0,34 kB gzip). CSS 104,66 kB (gzip 22,67; +2,3 kB gzip por los tokens y los componentes nuevos). `design-system.html` **no** se incluye en `dist/` |
| Regresión visual (Playwright + Google Chrome, 15 vistas × 1440/390 px) | ✅ 27/30 idénticas (0 píxeles). 3 con cambios intencionales (§4) |
| Axe WCAG 2.0/2.1/2.2 A/AA, 15 vistas, antes/después | ✅ **0 → 0** nodos con violación. Catálogo del sistema de diseño: 0 |
| Flujos (Playwright y Claude in Chrome) | ✅ Búsqueda, paginación, estados de cita, modal con retorno del foco, tooltip con Escape |
| Errores 5xx | ✅ 0. Solo los 404 conocidos del historial clínico de pacientes sin historial (contrato existente, ya documentado en la Etapa 1) |

---

## 1. Tokens de diseño centralizados

Se creó `src/styles/` y `index.css` pasó a ser solo el punto de entrada y el layout:

| Archivo | Contenido |
|---|---|
| `styles/tokens.css` (nuevo) | 120 variables `--ds-*`: escala azul de marca, neutros, estados (peligro, éxito, advertencia, información), tokens semánticos de superficie, texto, borde y acción, tipografía (familia, 9 tamaños, pesos, interlineados, tracking), espaciado de 4 px, alturas de control (36/44/48), radios, sombras, foco, movimiento (duraciones y curvas) y capas z |
| `styles/base.css` (nuevo) | Reset de controles, foco visible global y movimiento reducido. Trasladado desde `index.css` y tokenizado |
| `styles/components.css` (nuevo) | Clases `admin-*` existentes trasladadas **literalmente** y tokenizadas, más las nuevas: variantes de botón, campos y errores, buscador, filtros, tabla, paginación, tarjeta, etiquetas, avisos, tooltip, cabecera de modal, indicador giratorio y skeleton |
| `index.css` | `@import` de las tres capas. Conserva solo el layout: barra lateral, dashboard, animaciones de entrada y odontograma (−81 líneas) |

**Compatibilidad:** los alias históricos de `.admin-shell` (`--primary`, `--border`, `--text-secondary`, `--color-clinic-*`…) ahora apuntan a los tokens con **los mismos valores**. Por eso las vistas sin cambios previstos salen idénticas píxel a píxel. El orden de la cascada se mantuvo y las clases siguen sin `@layer`, como antes.

## 2. Componentes compartidos

| Componente | Estado | Cambios |
|---|---|---|
| `Button` + `buttonStyles.ts` | Mejorado | Variantes `primary`, `secondary`, `ghost`, `danger` y `danger-outline`; tamaños `md` y `sm`; `loading` (`aria-busy`, indicador y bloqueo de doble envío); `block`; `type="button"` por defecto; `buttonClassName()` para enlaces con aspecto de botón |
| `FormField` | Mejorado | `hint`, marca de obligatorio, `aria-describedby` con ayuda y error, clases `admin-input`/`admin-field-*` |
| `AccessibleDialog` | Mejorado | **Devuelve el foco al disparador al cerrar** (WCAG 2.4.3; estable en StrictMode), `description` con `aria-describedby`, cabecera tokenizada |
| `LoadingState` / `EmptyState` / `ErrorState` | Mejorados | Indicador giratorio y variante skeleton (`rows`); `action` en el estado vacío; `title` en el de error. Los textos por defecto no cambian |
| `SearchField` | Nuevo | Sustituye 3 buscadores duplicados (Pacientes, Cuentas de pacientes, Configuración) |
| `Pagination` | Nuevo | Sustituye la paginación de Pacientes con los mismos textos y el mismo `aria-label` |
| `StatusBadge` + `features/agenda/appointmentStatus.ts` | Nuevo | Elimina los mapas de estado de citas **duplicados** en Dashboard y Citas médicas. Mismo marcado y mismas clases |
| `Notice` | Nuevo | Avisos en línea `info`, `success`, `warning` y `error`, con el rol ARIA correcto y cierre opcional |
| `Tooltip` | Nuevo | Puntero y foco, Escape, apuntable y `aria-describedby` (WCAG 1.4.13) |
| `Card`, `Skeleton` | Nuevos | Tarjeta con cabecera y acciones; bloques de carga decorativos |
| Tablas y filtros | Clases | `admin-table`/`admin-table-wrap`/`admin-table-num` y `admin-filter-bar`. Se documentan para adoptarlas en las etapas de rediseño |

**Sin duplicados:** se revisaron y ampliaron los componentes existentes en lugar de crear otros paralelos. `IncrementalList` se mantiene para las listas recibidas completas.

## 3. Variantes de acción y reducción de duplicados

- **Acciones destructivas unificadas en 10 módulos:** se sustituyeron 18 combinaciones sueltas de utilidades (`bg-red-700 text-white hover:bg-red-800`, `border-red-200 text-red-700`, `text-red-700 hover:bg-red-50`) por `admin-danger`, `admin-danger-outline` y `admin-danger-ghost`. Los colores computados son los mismos que antes (verificado: `rgb(193,0,7)` sobre blanco con borde `rgb(255,201,201)`), por lo que las capturas de esas vistas son idénticas.
- **Estado deshabilitado único** para todas las variantes: opacidad 60 % y `cursor: not-allowed`. Antes convivían `opacity-50`, `opacity-60` y botones deshabilitados sin ningún tratamiento.
- **Campos inválidos:** `admin-input[aria-invalid="true"]` muestra el borde de error. Antes, la clase sin capa anulaba las utilidades `border-red-*`, así que el error solo se veía en el texto.
- **Archivos de módulo modificados:** solo se sustituyeron clases o marcado equivalente. No cambió ninguna llamada a la API, ningún esquema, regla de validación ni flujo.

## 4. Verificación visual y funcional

### 4.1 Entorno
- Backend `origin/backend@7ea26c5` extraído con `git archive` al directorio temporal, con **PostgreSQL 17 desechable** (127.0.0.1:55432) y datos **100 % ficticios** (3 pacientes, 1 asistente, 1 categoría, 1 servicio y 3 entradas de agenda), creados por API.
- **Antes:** copia congelada del árbol de trabajo al inicio de la etapa (puerto 5181). **Después:** versión actual (puerto 5180). Ambas con las mismas dependencias, contra el mismo backend y en el mismo momento.
- Herramientas: Playwright 1.65.1 (canal Google Chrome), axe-core 4.10, pixelmatch (umbral 0,1) y la extensión Claude in Chrome. Script reproducible: `resultados/verify.cjs`.

### 4.2 Regresión visual (`capturas/visual/`, 60 capturas + diffs; datos en `capturas/verificacion-etapa2.json`)

| Vista | 1440 px | 390 px | Motivo |
|---|---|---|---|
| inicio, acceso, dashboard, agenda, citas médicas, actividades, caja, servicios, usuarios, reportes, historial, odontograma, radiografías | 0 % | 0 % | Sin cambios visibles (incluidas las vistas con botones destructivos y etiquetas de estado migradas) |
| pacientes | 0 % | 0,068 % | Botones de paginación deshabilitados: opacidad 0,5 → 0,6 (tratamiento unificado). `capturas/comparativa-paginacion-390.png` |
| configuración | 1,115 % | 3,404 % | Etiqueta del buscador alineada con el patrón común (4 px más arriba); el resto del contenido sube. `capturas/comparativa-configuracion-1440.png` |

**Regresión detectada y corregida durante la verificación:** una regla nueva `textarea.admin-input { padding-block }` aumentaba en 24 px las áreas de texto de Servicios y de Historial clínico. Se eliminó y ambas vistas volvieron a ser idénticas (0 %).

### 4.3 Accesibilidad (axe)
- 0 nodos con violación en las 15 vistas, **antes y después**.
- Catálogo del sistema de diseño: 0 violaciones.
- Contraste de tokens comprobado por prueba: 13 pares texto/fondo o foco/fondo, todos ≥ 4,5:1 (≥ 3:1 en el foco).

### 4.4 Flujos (versión actual)

| Flujo | Resultado |
|---|---|
| Pacientes: buscar "Lucía" (Playwright) y "Andrés" (Chrome) | "1 paciente encontrado en el sistema.", 1 fila |
| Paginación de Pacientes | `nav` "Páginas de pacientes", "Página 1 de 1"; Anterior y Siguiente deshabilitados correctamente; botones `admin-btn admin-secondary` |
| Citas médicas | Etiquetas `admin-pill admin-pill-ready` con el texto "Programada" (mismas clases que antes) |
| Usuarios: abrir "Crear cuenta de asistente" con Enter y cerrar con Escape | Modal cerrado y **foco devuelto al botón disparador** (`capturas/flujos/modal-crear-asistente.png`) |
| Foco con teclado en el buscador | Contorno sólido de 3 px `rgb(39,137,255)` |
| Catálogo a 1440/390 px | Sin desbordamiento horizontal. Tooltip visible con foco y cerrado con Escape. Modal con descripción anunciada y retorno del foco (`capturas/catalogo-*.png`) |
| Claude in Chrome | Se comprobó la misma búsqueda y paginación por DOM, y el modal y los deshabilitados del catálogo. La captura de pantalla de la extensión se agotó por tiempo (ventana en segundo plano), así que las capturas son las de Playwright sobre Google Chrome |

## 5. Pruebas nuevas (34)

| Archivo | Pruebas | Cobertura |
|---|---|---|
| `src/components/ui/designSystem.test.tsx` | 17 | Las 5 variantes de botón, carga y bloqueo, tipo de envío, `buttonClassName`, `FormField` (ayuda, error, obligatorio), `SearchField`, `Pagination`, `StatusBadge`, roles de `Notice` y su cierre, `LoadingState` (indicador y skeleton), acciones de los estados vacío y de error, región de `Card`, `Tooltip` (puntero, foco, Escape y descripción) y `AccessibleDialog` (descripción y retorno del foco) |
| `src/styles/tokens.test.ts` | 17 | Orden de importación de las capas, alias históricos, tokens obligatorios, ningún `var(--ds-*)` sin definir, 13 pares de contraste WCAG y tratamiento único de deshabilitado y movimiento reducido |

## 6. Archivos

| Tipo | Archivos |
|---|---|
| Nuevos: estilos (3) | `src/styles/{tokens,base,components}.css` |
| Nuevos: componentes (9) | `src/components/ui/{buttonStyles.ts,Card,Notice,Pagination,SearchField,Skeleton,StatusBadge,Tooltip}.tsx`, `src/features/agenda/appointmentStatus.ts` |
| Nuevos: catálogo de desarrollo (3) | `design-system.html`, `src/design-system/{main,DesignSystemPage}.tsx` |
| Nuevos: pruebas (2) | `src/components/ui/designSystem.test.tsx`, `src/styles/tokens.test.ts` |
| Modificados: compartidos (7) | `src/index.css`, `src/components/ui/{AccessibleDialog,Button,FormField}.tsx`, `src/components/states/{EmptyState,ErrorState,LoadingState}.tsx` |
| Modificados: módulos, solo clases o marcado equivalente (13) | `layouts/AppLayout.tsx`, `features/activities/ActivitiesPage.tsx`, `features/agenda/AgendaPage.tsx`, `features/assistant/{PatientAccountsSection,UsersPage}.tsx`, `features/audit/SystemActivityPage.tsx`, `features/cash/CashPage.tsx`, `features/catalog/CatalogPage.tsx`, `features/dashboard/DashboardPage.tsx`, `features/evidence/PatientEvidenceSection.tsx`, `features/medical-appointments/MedicalAppointmentsPage.tsx`, `features/patients/{OdontogramPreview,PatientsPage}.tsx` |
| Documentación | `docs/sistema-diseno/README.md`, `docs/auditoria-2026/etapa2/` (este informe, `capturas/` y `resultados/`) |

Pruebas existentes modificadas: **ninguna**. Dependencias: **sin cambios** (`package.json` y `package-lock.json` intactos en esta etapa).

## 7. Hallazgos y recomendaciones para la Etapa 3

1. **Tipografía real de los controles (importante).** La regla `button, input, select, textarea { font: inherit }` no tiene capa y anula las utilidades `text-sm`/`font-semibold` en todos los botones y campos. Hoy todo se ve a 16 px / 400, aunque el código declara 14 px / 600 en 72 botones. No se corrigió aquí porque cambiaría el aspecto de todos los módulos. El sistema lo fija con `--ds-button-font-size`, `--ds-button-font-weight` y `--ds-button-radius`. **Recomendación:** en la Etapa 3, mover el reset a `@layer base` y decidir la tipografía de botón con esos tokens. Ventaja: se cambia en un solo sitio. Ojo: los campos deben seguir a 16 px en móvil para evitar el zoom de iOS.
2. **Adopción progresiva:** migrar a `Notice` los ~50 mensajes `role="alert"` (53 en total) con `text-red-700` y los 15 `admin-success`; usar `Button` en los más de 70 botones con clases manuales, y `admin-table` en Reportes. Es mejor hacerlo vista a vista durante el rediseño de cada módulo.
3. **Degradados decorativos** (barra lateral, cabeceras oscuras, botón primario): se conservaron por la identidad actual. Conviene revisarlos en el rediseño del layout para acercarse a la línea minimalista.
4. **Tamaño del bundle:** el JS principal sigue en ~609 kB (aviso de Vite > 500 kB, ya presente antes). Recomendable dividirlo por rutas en una etapa posterior.

---

**La Etapa 2 queda cerrada. No se ha iniciado la Etapa 3.**
