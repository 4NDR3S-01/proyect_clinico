# Cierre — Etapa 4.7: Consistencia visual integral y validación final del Bloque B

Fecha: 01-12-2026 · Rama `frontend-web` · HEAD `f6987fa` · Sin commits ni push · Autorizada en el Bloque B

## Validación final del bloque (código definitivo)

| Validación | Resultado |
|---|---|
| Vitest | **642/642** en 66 archivos, en dos ejecuciones con el código definitivo (`../verificacion-cierre-bloque-b/ronda-final/vitest-*.txt`); antes de la ronda final de la 4.5, 639/639 en tres ejecuciones seguidas. Las 588 de la línea base se conservan; las nuevas son 21 de la 4.3/4.4, 21 de la 4.5, 9 de la 4.6 y 3 de la 4.7. Ninguna prueba eliminada ni debilitada |
| oxlint · `tsc -b` | **0 avisos** · 0 errores |
| Build | OK. CSS global **98,89 kB** (99,54 kB en la línea base de la 4.4); JS principal 446,8 kB, sin dependencias nuevas. Cada módulo modernizado carga su CSS en su fragmento diferido |
| E2E clínico (4.3) | **34/34** |
| E2E Actividades (4.4) | **23/23**, con el indicador del Dashboard +1 y vuelta al valor inicial |
| E2E Pacientes (regresión 4.2) | **43/43** |
| E2E Caja y Reportes (4.5) | **51/51** en dos ejecuciones con el código definitivo (incluye el PDF real, el CSV comparado con la API y el aviso de reportes incompletos al imprimir) |
| E2E Administración (4.6) | **50/50** en dos ejecuciones consecutivas (en la ronda de cierre, sin fallos transitorios) |
| Capturas, Axe y área táctil (expediente y Actividades) | **84/84** en 375, 768, 1024, 1280, 1440 y 1920 px |
| Capturas y Axe de Pacientes | **38/38** |
| Regresión general (doctora y asistente, 375 y 1440) | **36/36**, repetida tras la ronda final de la 4.5. La falla preexistente de Reportes a 375 px queda **corregida** en la 4.5 |
| Barrido visual de la 4.7 (13 vistas de la doctora, 1440 y 375) | 0 violaciones de Axe y sin desbordamiento (`capturas/`) |
| Permisos | Asistente: Caja, Reportes, Servicios, Usuarios y Configuración ocultos en el menú y bloqueados por URL, con **403 reales** del backend; solo lectura en el expediente (E2E clínico) |
| Resoluciones | 375, 768, 1024, 1280, 1440 y 1920 px en los guiones E2E de cada etapa |
| Códigos de salida | Todos los guiones terminan con **código 1 ante cualquier comprobación fallida**. Se corrigió en `e2e/lib.cjs`: antes, `actividades`, `clinico`, `capturas-*` y `regresion` terminaban con 0 aunque fallaran |

**Nota de transparencia:** en la cadena final, la primera ejecución de `e2e:administracion` se detuvo por dos motivos:
1. Una condición del propio guion: desactivaba su categoría ficticia **antes** de abrir el diálogo de servicio, y sin categorías activas «Nuevo servicio» está deshabilitado. Es el comportamiento correcto de la aplicación, así que se corrigió el orden en el guion.
2. En una repetición, una navegación interrumpió la inyección de Axe en `/configuracion` a 1920 px (una sola vez y no reproducible).

Las dos ejecuciones siguientes dieron **50/50**.

## 1. Inspección

Barrido con Playwright sobre Google Chrome:
- Login, Dashboard, Agenda, Pacientes, expediente (historial, diagnósticos con odontograma y evidencias), Actividades, Caja, Reportes, Servicios, Usuarios y Configuración, a 1440 y 375 px.
- Citas médicas y la vista de la asistente están cubiertas por la regresión general.

Hallazgos:
- **1 `window.confirm` restante**: el respaldo de `useClinicalUnsavedChanges`.
- **38 colores hexadecimales sueltos** en componentes (Caja, Agenda, Auditoría, Layout, Router, Citas…), casi todos idénticos a tokens existentes.
- **Encabezados desiguales:**
  - el espacio entre la categoría y el título variaba entre páginas (`mt-1` frente a `mt-2`);
  - «Mis servicios» decía «Administración», mientras que el menú y la barra superior la ubican en **Gestión**.
- **Patrones dispares entre módulos:** avisos de éxito sin cierre, filtros de vista con estilos propios y estados vacíos de filtro inexistentes.

Claude in Chrome no pudo cargar el servidor local durante el Bloque B (la pestaña mostraba una página de error en tres intentos, aunque `curl` y Playwright sí accedían). Se siguió con Playwright sobre Google Chrome, como se indica en la 4.5.

## 2. Cambios

- **`window.confirm` eliminado** de `odontogramUnsavedChanges.ts`. Solo se alcanzaba al montar un editor fuera de `UnsavedNavigationGuard`, que envuelve toda la aplicación en `App.tsx`. La navegación interna sigue protegida por el `ConfirmDialog` compartido. Se conserva el aviso nativo `beforeunload`, el único que permite el navegador. Las pruebas originales que exigen que el diálogo nativo **no** se invoque siguen en verde.
- **Colores sueltos → tokens:**
  - 38 utilidades `[#hex]` sustituidas por `--ds-border`, `--ds-border-strong`, `--ds-text-secondary`, `--ds-surface-sunken`, `--ds-surface-tint`, `--ds-blue-50/100/200/300`, `--ds-slate-100/400`;
  - con la pista de tipo `color:` (Tailwind 4), para que `text-[…]` no se interprete como tamaño de fuente;
  - quedan solo los 3 tonos propios del menú lateral oscuro, en una lista permitida protegida por prueba.
- **Encabezados unificados:** categoría, título (`mt-1`) y descripción en todas las páginas; «Mis servicios» pasa a «Gestión del consultorio».
- **Patrones comunes aplicados en las etapas 4.5 y 4.6:**
  - avisos con `Notice` que se pueden cerrar;
  - filtros de vista segmentados con `aria-pressed`;
  - buscadores con `SearchField`, sin distinguir tildes;
  - estados vacíos de filtro con «Limpiar filtros»;
  - resúmenes en indicadores compactos;
  - CSS por módulo con prefijo propio y aislamiento verificado por prueba;
  - foco visible con los tokens `--ds-focus-*`;
  - `prefers-reduced-motion` respetado.
- No se reescribieron módulos que ya funcionaban (Agenda, Citas, Pacientes, expediente): solo se sustituyeron colores por tokens y se unificó el encabezado.

## 3. Pruebas nuevas

`src/stage47Consistency.test.tsx` (3):
- ningún módulo usa `window.confirm`, `alert` ni `prompt`;
- los colores hexadecimales en componentes se limitan a la lista permitida;
- un editor con cambios protege la recarga con `beforeunload` y **nunca** abre `window.confirm` al salir por un enlace.

## 4. Seguridad

- Barreras E2E de PostgreSQL local con nombre desechable, FTP local, Brevo vacío y marcador común API/base: **conservadas y revalidadas** (`npm run e2e:preparar`).
- Las contraseñas de las cuentas ficticias se generan en memoria y no se imprimen. Se comprobó que la página de Usuarios no contiene contraseñas ni tokens.
- Revisión de credenciales versionadas: [../VERIFICACION_CREDENCIALES.md](../VERIFICACION_CREDENCIALES.md). Hay que **rotar** las contraseñas literales de la guía de eventos del backend (C-1).
- **Dependencias (evaluado, no actualizado):** `npm audit --omit=dev` informa de **2 vulnerabilidades altas** en `react-router` y `react-router-dom` 7.18.4 (GHSA-2rq8-3rm6-2w8f y GHSA-qhgm-jj2j-75wj).
  - **Necesidad:** la aplicación no usa SSR, `turbo-stream`, `clientLoader` ni el modo *framework*: el código fuente solo contiene `createBrowserRouter` y `RouterProvider`. La exposición práctica es nula o baja, así que **no es urgente**.
  - **Compatibilidad:** hay versiones corregidas dentro de la misma serie (7.18.5 a 7.18.7), por lo que el salto de parche es compatible.
  - **Decisión:** se deja para la **Etapa 6**, con la suite completa (Vitest y E2E) como validación, como se pidió («deja las actualizaciones no urgentes para la Etapa 6»).
  - Afectan al renderizado SSR y al deserializador `turbo-stream` del modo *framework*. Esta aplicación es una SPA con `createBrowserRouter` y no usa ninguno de los dos, así que la exposición práctica es baja.
  - El aviso es posterior a la auditoría anterior (que daba 0) y no proviene de los cambios del bloque: `package-lock.json` no se modificó.
  - **Recomendación:** actualizar `react-router-dom` a la primera versión corregida de la serie 7.x y ejecutar la suite completa. No se aplicó porque cambia dependencias y no se autorizó.

## 5. Limitaciones y pendientes

1. Dependencias del backend documentadas en cada cierre:
   - filtros por período en los reportes globales;
   - control de versión en el odontograma;
   - verificación de correo en el primer acceso de una asistente.
2. Persisten el aviso de chunk principal > 500 kB y las vulnerabilidades de desarrollo ya conocidas.
3. No verificado: Firefox, Safari, lectores de pantalla reales y dispositivos táctiles físicos.
4. Claude in Chrome no estuvo operativo durante el Bloque B. Primero la pestaña devolvía una página de error con el servidor local; en la ronda de cierre, la extensión respondió «Browser extension is not connected». La inspección y la interacción se hicieron con Playwright sobre Google Chrome.

## 6. Capturas

`capturas/` contiene 26 capturas de la doctora (13 vistas × 1440 y 375). Quedan fuera de Git por `.gitignore` y se incluyen en el respaldo.

## 7. Ronda final y vigencia (01-12-2026)

- La ronda final de la 4.5 (cobertura del año e impresión con reportes incompletos, ver §7 de su cierre) aplica los patrones comunes de esta etapa: `Notice` para el aviso, `useConfirmDialog` en lugar de un diálogo nativo y estilos con el prefijo `report-` en `reports.css`. Las 3 pruebas de `stage47Consistency.test.tsx` (sin `window.confirm`, `alert` ni `prompt`; colores limitados a la lista permitida) pasan dentro del 642/642.
- No se volvieron a ejecutar los E2E clínico, Actividades, Pacientes, Administración ni las capturas: ningún archivo de sus módulos cambió después de sus ejecuciones.
- Evidencia de la ronda final: [`../verificacion-cierre-bloque-b/ronda-final/`](../verificacion-cierre-bloque-b/ronda-final/) (lint, tsc, build, Vitest ×2, Caja y Reportes ×2 y regresión general).

**Etapa 4.7 cerrada. Etapa 4 completa.** La Etapa 5 no se inicia sin autorización.
