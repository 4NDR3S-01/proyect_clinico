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

Cierres: [etapa4/4.3/CIERRE.md](etapa4/4.3/CIERRE.md) · [etapa4/4.4/CIERRE.md](etapa4/4.4/CIERRE.md). La Etapa 4.5 no se inicia sin autorización.
