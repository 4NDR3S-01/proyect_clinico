# Avance — Auditoría 2026

Estado: **COMPLETADA — versión final v2** (24-11-2026).

| Entregable | Archivo |
|---|---|
| Informe integral | [INFORME_AUDITORIA_2026.md](INFORME_AUDITORIA_2026.md) |
| Matriz de hallazgos (49, filtrable) | [matriz-hallazgos.csv](matriz-hallazgos.csv) |
| Evidencias (63 archivos: 50 capturas, salidas y reportes) | [evidencias/](evidencias/) |

Etapas cerradas:
- [x] Verificación de rama y estructura.
- [x] Entorno aislado (`origin/backend@7ea26c5` + PostgreSQL 17 desechable + datos ficticios).
- [x] Lint, tsc, Vitest 458/458, build, npm audit/outdated.
- [x] PHPUnit: 177 OK (SQLite) + 23 solo-PostgreSQL ejecutadas (22 OK / 1 fallo de fixture).
- [x] Recorrido Playwright + axe (doctora 1440/820/390, asistente 1440) y 22 flujos interactivos en Chrome.
- [x] Auditoría UX/UI por aspecto, dirección visual 2026, funcionalidades nuevas, plan por etapas.
- [x] Verificación de integridad: sin cambios en código fuente (`evidencias/verificacion-integridad.txt`).

No verificado en la auditoría inicial: CRUD de usuarios, evidencias (subida/descarga), guardado de odontograma, edición de historial, recuperación de contraseña, reprogramar/cancelar/eliminar. **Actualización (cierre de la Etapa 1):** ya se verificaron la subida, descarga y eliminación de evidencias, el guardado del odontograma y la edición de pacientes; el resto sigue pendiente.

Revisión previa al empaquetado: sin credenciales, tokens, claves ni contraseñas de prueba en la carpeta; datos 100 % ficticios (dominio `example.test`, cédulas `09999…`). Las rutas locales del equipo en `salida-test.txt`, `salida-phpunit.txt` y `salida-phpunit-postgres-23.txt` se sustituyeron por `<frontend-web>` / `<backend-temporal>` sin alterar los resultados.

## Etapa 1 — Estabilización del frontend web: COMPLETADA (24-11-2026)

Autorizada y ejecutada solo en `frontend-web`: SEG-02, FUN-01, FUN-04, FUN-05, FUN-10, FUN-11, SEG-05, A11Y-01 a A11Y-04.
Resultado final: 504/504 pruebas (458 originales intactas + 46 nuevas), lint/tsc/build OK, `npm audit --omit=dev` 0, axe 69 → 0 nodos (HEAD vs actual), odontograma 32/32 con guardado en 375/768/1280/1440/1920 px, flujos de autenticación/agenda/pacientes/evidencias OK.
Cierre definitivo: [etapa1/CIERRE_ETAPA_1.md](etapa1/CIERRE_ETAPA_1.md) · primera pasada: [INFORME_CIERRE_ETAPA1.md](INFORME_CIERRE_ETAPA1.md).

Sin commits ni push. La siguiente etapa no se inicia sin autorización.

## Etapa 4.1 — Agenda y Citas médicas: COMPLETADA (26-11-2026, informe definitivo)

Modernización visual de Agenda y Citas médicas sin cambiar endpoints, contratos, permisos ni reglas. Vitest 573/573 (549 de la línea base + 24 nuevas), lint/tsc/build OK, axe 22 vistas (109 nodos) → 0 en 63 vistas, sin desbordamiento en 375–1920 px, flujos reales 29/29 + 27/27.
Cierre: [etapa4/4.1/CIERRE.md](etapa4/4.1/CIERRE.md). La Etapa 4.2 no se inicia sin autorización.

## Consolidación, estabilización y Etapa 4.2 — Pacientes y expediente: COMPLETADA (30-11-2026, informe definitivo)

- Respaldo verificable (SHA-256) fuera del repositorio, antes y después de la etapa, con las evidencias pesadas aparte. Sin commits ni push: la propuesta está en el cierre.
- Pruebas intermitentes corregidas por su causa real: temporizador controlado en Actividades y precarga de la ruta `lazy()` del Dashboard en `beforeAll`. Evidencia: 5/5 ejecuciones con 573/573. Lint sin avisos.
- Pacientes y expediente modernizados con el sistema de diseño:
  - Directorio tabla/tarjeta, atajo «/», filtro de la página actual y paginación con rango.
  - Expediente compacto, sin la cabecera oscura.
  - Formularios agrupados, con campos de solo lectura durante el guardado y sin envíos duplicados.
  - Borrador solo en memoria, que se elimina al guardar, al descartar o al cerrar sesión.
  - Resaltado del paciente nuevo.
  - Corregidos dos defectos: la condición de carrera en «cambios sin guardar» y la desalineación por el asterisco de `FormField`.
- Vitest 588/588 (573 originales + 15). tsc y lint limpios, build OK.
- Flujos reales con doctora y asistente: 43/43, dos veces. Capturas con axe: 38/38 (0 violaciones, sin desbordamiento entre 375 y 1920 px). 0 % de regresión visual en 9 módulos. Registro, edición, persistencia y Dashboard (30 → 31) verificados también en Chrome real.
- `frontend-web/e2e/` reproducible: dependencias declaradas, scripts `npm run e2e:*`, README y barrera que verifica, antes de escribir, la copia aislada del backend, una base local de nombre desechable y un marcador común en la API y en la base.
- Pendientes externos: filtros y ordenación globales de pacientes (backend). Pendiente interno: `window.confirm` en la edición (lo exige una prueba original).

- **Verificación definitiva** (posterior al respaldo final, código sin cambios): lint/tsc 0, Vitest 588/588, build OK, E2E 43/43, axe 38/38. En Chrome real: búsqueda, paginación, edición persistente y registro con doble clic (1 fila). Ver §11 del cierre.

Cierre: [etapa4/4.2/CIERRE.md](etapa4/4.2/CIERRE.md). **Etapa 4.2 CERRADA.** La Etapa 4.3 no se inicia sin autorización.

## Bloque A — Etapas 4.3 (expediente clínico) y 4.4 (Actividades): COMPLETADAS (30-11-2026)

- **4.3 · Historial, evaluación, odontograma y evidencias:**
  - historial en dos columnas, sin duplicar la identidad del encabezado (solo contacto al lado), con completitud real, Ctrl+Enter y barra fija con cambios;
  - línea de tiempo cronológica de diagnósticos y tratamientos, con la observación diferenciada;
  - odontograma con leyenda y recuentos, estados con color + inicial + texto, nombre FDI, teclado, pulso al guardar y piezas cómodas (≥ 33×66 px a 375);
  - galería de evidencias con miniaturas protegidas, vista previa, arrastrar y soltar, validación al seleccionar y progreso real.
- **Diálogo de confirmación compartido** (`ConfirmDialog` + `useConfirmDialog`). Sustituye los `window.confirm` del alcance, incluido «Descartar cambios» de Pacientes (pendiente de la 4.2), la guarda de navegación y el cierre de sesión. Cancelar nunca ejecuta la acción.
- **Defectos corregidos:**
  - el odontograma dejaba de ser editable tras guardar una pieza sin observación (Laravel devuelve `null`);
  - un segundo envío del historial reactivaba el formulario mientras se guardaba.
- **Seguridad E2E:** la copia aislada apuntaba las evidencias a un FTP externo y tenía una clave de Brevo. Se neutralizaron solo en la copia, y `e2e/lib.cjs` ahora bloquea ambos casos antes de escribir.
- **4.4 · Actividades:**
  - selector por nombre o cédula (`GET /pacientes`) que confirma el código real con el endpoint oficial, sin cambiar el contrato;
  - tabla densa con iniciales e insignias de cita;
  - filtros segmentados, total destacado, menú y formularios con el sistema de diseño;
  - animaciones y pruebas deterministas conservadas.
- **Resultados:**
  - Vitest **606/606** (588 de la línea base + 18 nuevas), en 3 ejecuciones;
  - lint y tsc limpios, build OK (CSS global 105,11 → 99,54 kB);
  - E2E clínico 30/30 y Actividades 23/23, cada uno dos veces;
  - capturas con Axe en 6 anchos sin violaciones;
  - regresión general 35/36 (la falla es preexistente: Reportes a 375 px).
- **Limitaciones del backend:** sin superficies dentales (no se simulan), diagnósticos solo desde las citas, actividades filtrables solo por código.

Cierres: [etapa4/4.3/CIERRE.md](etapa4/4.3/CIERRE.md) · [etapa4/4.4/CIERRE.md](etapa4/4.4/CIERRE.md).

### Verificación final y cierre definitivo del Bloque A (01-12-2026)

La sesión anterior se cortó con el código terminado (ya incorporado en `f6987fa`) y dos marcadores sin rellenar en el cierre 4.4. Se reanudó comprobando el estado real del repositorio y de los procesos, y se reactivó el entorno aislado.

- **Odontograma:**
  - una pieza guardada sin observación (`null` en Laravel) sigue editable tras recargar; verificado en Vitest, en E2E y en Chrome real;
  - **modificaciones simultáneas:** el backend aplica «última escritura gana», sin versión. El frontend ya abortaba si el odontograma cambió desde la carga; ahora lo explica con un mensaje propio y conserva los cambios locales. Se probó con una segunda sesión real. El riesgo residual de milisegundos corresponde al backend (se recomienda 409 con `updated_at` o un `PATCH` por pieza).
- **Diálogos:**
  - corregido: Tab ya no se escapa del modal cuando el foco quedó fuera del panel, y `tabindex="0"` cuenta en el ciclo;
  - en Chrome real se verificaron la superposición, Escape capa a capa, Tab y Mayús+Tab, el retorno del foco y la protección de cambios sin guardar.
- **Actividades:** corregido que, tras una caída de red, «Reintentar» del total dejara el listado en error. Ahora cualquier «Reintentar» recupera todo lo que falló.
- **Guiones E2E actualizados** (no eran defectos de la aplicación):
  - `pacientes.e2e.cjs` seguía esperando `window.confirm`, que se sustituyó en la 4.3;
  - se reemplazaron esperas fijas y dependientes de la fecha;
  - la nueva comprobación del odontograma es idempotente.
- **Resultados:**
  - Vitest **609/609** ×2 (588 de la línea base + 21);
  - lint y tsc 0, build OK;
  - E2E: clínico **34/34** ×2, Actividades **23/23** ×2, Pacientes **43/43** ×2;
  - Axe **84/84**;
  - regresión 35/36 (preexistente: Reportes a 375 px).

  Evidencias en [etapa4/verificacion-2026-12-01/](etapa4/verificacion-2026-12-01/).
- **Seguridad:** barreras E2E de PostgreSQL, FTP y Brevo conservadas y revalidadas. La revisión de credenciales versionadas, hecha en solo lectura y sin imprimir valores, deja `frontend-web` limpio. Hay contraseñas literales en una guía del backend (`practica-eventos-cita-medica.md`) que deben **rotarse**, además de hallazgos menores: [etapa4/VERIFICACION_CREDENCIALES.md](etapa4/VERIFICACION_CREDENCIALES.md).
- **Ámbito:** backend original sin cambios. Sin commits, push ni cambios de rama. Hay 8 archivos de código y pruebas pendientes de revisión, más la documentación.

**Etapas 4.3 y 4.4 CERRADAS** (aprobadas en el Bloque B).

## Bloque B — Etapas 4.5, 4.6 y 4.7: COMPLETADAS (01-12-2026) · Etapa 4 terminada

- **Fase previa (4.3/4.4):**
  - la falla de Actividades se explicó por su causa real (el mes en curso sin datos y un guion dependiente de la fecha);
  - el concurrente del odontograma queda documentado como **preventivo, no atómico**;
  - `f6987fa` se verificó (226 archivos, todos dentro de `frontend-web`, sin secretos);
  - los guiones E2E ahora terminan con **código 1 ante cualquier fallo**.
- **4.5 · Caja y Reportes** ([cierre](etapa4/4.5/CIERRE.md)):
  - **Caja:** filtros por tipo y buscador sobre el período completo, subtotal de la vista separado de los totales del servidor, recuentos, distribución, CSV y avisos que se pueden cerrar. Se corrigió un contraste de 4,28:1.
  - **Reportes:** alcance global o anual, columnas mensuales SVG propias (sin dependencias) con detalle por teclado, comparación con el año anterior, citas por estado, barras por actividad, CSV con protección contra fórmulas e impresión.
  - Corrige la falla preexistente de Axe a 375 px.
  - E2E 46/46 ×2.
- **4.6 · Servicios, Usuarios y Configuración** ([cierre](etapa4/4.6/CIERRE.md)):
  - **Servicios:** catálogo en tarjetas con filtros y alta o edición en un diálogo con validación y protección de cambios.
  - **Usuarios:** tabla de personas con rol y estado diferenciados.
  - **Auditoría:** búsqueda y filtro por módulo.
  - E2E 50/50 ×2: incluye la contraseña verificada por la respuesta del backend y 403 reales a la asistente.
- **4.7 · Consistencia** ([cierre](etapa4/4.7/CIERRE.md)):
  - último `window.confirm` eliminado (se conserva `beforeunload`);
  - 38 colores sueltos sustituidos por tokens;
  - encabezados unificados y pruebas de protección.
- **Resultados finales:**
  - Vitest **642/642** ×2 con el código definitivo (588 de la línea base + 54 nuevas; antes de la ronda final, 639/639 ×3);
  - lint y tsc 0, build OK (CSS global 98,89 kB);
  - E2E: clínico 34/34, Actividades 23/23, Pacientes 43/43, Caja y Reportes **51/51 ×2**, Administración 50/50 ×2;
  - capturas 84/84 + 38/38, regresión **36/36**.
- **Pendientes:**
  - **rotar** las credenciales literales de la guía del backend (C-1);
  - `react-router-dom`: 2 avisos altos evaluados; no son explotables en esta SPA (sin SSR ni modo *framework*) y hay un parche compatible (7.18.5 o posterior), así que se deja para la **Etapa 6**;
  - dependencias del backend documentadas;
  - Claude in Chrome no estuvo disponible (página de error con el servidor local y, después, extensión no conectada); se usó Playwright sobre Chrome.
- **Ronda de cierre (01-12-2026, tarde):**
  - comparación anual emparejada por **número de mes** (tabla y CSV) y meses ordenados;
  - 3 pruebas de casos límite: negativos, año vacío y error del año anterior;
  - **PDF real** de impresión verificado (4 páginas, sin navegación ni recortes);
  - CSV anual igual a la API mes a mes;
  - panel de distribución de Caja con leyenda e indicadores compactos en móvil;
  - corregida la lentitud de Servicios (tarjeta memoizada) que hacía fallar de forma intermitente una prueba original.
  - Evidencias: [etapa4/verificacion-cierre-bloque-b/](etapa4/verificacion-cierre-bloque-b/).
- **Ronda final de la 4.5 (01-12-2026)** ([§7 del cierre](etapa4/4.5/CIERRE.md)):
  - el reporte anual solo se presenta como completo con los 12 meses sin repetir; si no, avisa de los meses que faltan, marca los totales como «(parcial)» y no calcula la variación;
  - «Imprimir» espera a todas las consultas visibles y, si hay reportes fallidos o incompletos, lo avisa antes con un diálogo accesible; el aviso también sale en papel;
  - +3 pruebas Vitest y +3 comprobaciones E2E;
  - resultados: lint y tsc 0, build OK, Vitest **642/642** ×2, Caja y Reportes **51/51** ×2, regresión **36/36**;
  - 4.6 y 4.7 siguen vigentes (ningún archivo suyo cambió); constan en el §7 de cada cierre;
  - evidencias: [etapa4/verificacion-cierre-bloque-b/ronda-final/](etapa4/verificacion-cierre-bloque-b/ronda-final/).
- **Respaldo:** `respaldos-frontend-web/2026-12-01-post-etapa4.7` (SHA-256), fuera del repositorio. Es anterior a la ronda de cierre y a la ronda final; los cambios de ambas están en el árbol de trabajo.

Sin commits, push ni cambios de rama.

## Etapa 5 — Funcionalidades avanzadas y productividad clínica: COMPLETADA (01-12-2026)

Autorizada tras aprobar el cierre de la Etapa 4. Cierre completo: [etapa5/CIERRE_ETAPA_5.md](etapa5/CIERRE_ETAPA_5.md). Propuestas de backend: [etapa5/PROPUESTAS_5.6.md](etapa5/PROPUESTAS_5.6.md).

- **Respaldo previo:** `respaldos-frontend-web/2026-12-01-pre-etapa5`, verificado con SHA-256.
  - Se retiró la contraseña literal de QA de `etapa2/resultados/verify.cjs`.
  - El valor sigue en el historial de Git: conviene rotarla.
- **5.1 Agenda:**
  - vistas Día y Semana por franjas horarias junto a la mensual original;
  - una semana entre meses o años consulta cada mes una sola vez (caché compartida) y refresca ambos tras escribir;
  - los días sin consultar nunca se muestran libres;
  - indicador de hora actual, detalle accesible y «+» por día;
  - sin horarios inventados ni arrastrar y soltar.
- **5.2 Buscador global (Ctrl + K):**
  - módulos, acciones y pacientes, con espera y cancelación;
  - permisos por rol;
  - nada en el almacenamiento del navegador;
  - las acciones solo abren formularios existentes.
- **5.3 Resumen del paciente:**
  - estado del expediente, citas, diagnósticos, actividades y línea de tiempo;
  - dos fases de carga;
  - distingue no registrado, no disponible y error.
- **5.4 Productividad:**
  - programar cita desde el expediente con el paciente ya seleccionado (en memoria);
  - «Ver en agenda»;
  - accesos al expediente desde la Agenda, Citas médicas, Actividades y el Dashboard.
- **5.5 Impresión:**
  - vista previa A4 con selección de secciones; solo consulta lo que se marca;
  - contacto y evidencias desmarcados por defecto, y sin imágenes;
  - aviso impreso si hay secciones incompletas;
  - sin firma ni sello;
  - PDF real verificado.
- **5.6:** mejoras pequeñas implementadas y 8 propuestas que requieren backend, documentadas aparte.
- **Resultados (código definitivo):**
  - lint y tsc 0, build OK (sin dependencias nuevas; JS principal 459,5 kB, +12,7 kB);
  - Vitest **676/676** ×2 (642 de la línea base intactas + 34 nuevas);
  - E2E: clínico 34/34, Actividades 23/23, Pacientes 43/43, Caja y Reportes 51/51, Administración 50/50, regresión 36/36, **Etapa 5 50/50 ×2**;
  - Axe 0 y sin desbordamiento en 6 anchos.
- **Transparencia:**
  - dos ejecuciones de Vitest con fallos intermitentes por carga externa del equipo (pruebas de la línea base que pasan aisladas);
  - un primer intento E2E de 48/49 por una espera del guion.
  - Las dos situaciones se documentan con sus evidencias.
- **Respaldo posterior:** `respaldos-frontend-web/2026-12-01-post-etapa5` (SHA-256).

Sin commits, push ni cambios de rama. **La Etapa 6 no se inicia sin autorización.**
