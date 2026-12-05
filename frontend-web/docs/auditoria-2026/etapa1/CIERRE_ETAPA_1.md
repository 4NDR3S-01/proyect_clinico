# Cierre de la Etapa 1 — Estabilización del frontend web

| Dato | Valor |
|---|---|
| Fecha | 24 de noviembre de 2026 |
| Rama | `frontend-web` · HEAD `a1e1d12` (sin commits, push ni cambios de rama) |
| Alcance | Solo `frontend-web`. Backend, app móvil, infraestructura y bases de datos originales sin tocar |
| Hallazgos de la etapa | SEG-02, SEG-05, FUN-01, FUN-04, FUN-05, FUN-10, FUN-11, A11Y-01, A11Y-02, A11Y-03, A11Y-04 |
| Documento previo | [`../INFORME_CIERRE_ETAPA1.md`](../INFORME_CIERRE_ETAPA1.md) (primera pasada; este documento lo sustituye como cierre definitivo) |

## Resumen ejecutivo

**La Etapa 1 queda cerrada. Los 11 hallazgos están resueltos y verificados con resultados reales.** En esta pasada final no hizo falta reimplementar nada: todos los hallazgos ya estaban en el código. Se ampliaron la verificación y la cobertura de pruebas.

| Validación | Resultado real |
|---|---|
| oxlint | ✅ 0 avisos y 0 errores |
| TypeScript (`tsc -b`) | ✅ 0 errores |
| Vitest | ✅ **504/504** en 52 archivos: las **458 originales intactas** (46 archivos de HEAD, ejecutados por separado: 458/458) + **46 de regresión** |
| Build (`npm run build`) | ✅ OK · chunk principal 607,75 kB (gzip 189,95 kB) |
| `npm audit --omit=dev` (producción) | ✅ **0 vulnerabilidades** (antes: 2 altas) |
| `npm audit` (incluye desarrollo) | ⚠️ 5 (2 moderadas, 3 altas), **solo herramientas de desarrollo** (§5) |
| Axe, HEAD frente a actual, mismas 15 vistas y mismos datos | ✅ **69 → 0** nodos con violación; **14 → 0** vistas afectadas |
| Odontograma 375/768/1280/1440/1920 px | ✅ **32/32 visibles**, selección y **guardado persistido** en los 5 anchos (Playwright), más Chrome a 1707 px |
| Flujos de autenticación, agenda, pacientes y evidencias | ✅ Funcionan (Chrome + Playwright, backend real aislado) |
| Regresión visual (60 capturas HEAD/actual) | ✅ 29/30 vistas sin diferencia perceptible; la única es el odontograma (cambio intencional) |
| Errores 5xx o excepciones JS | ✅ 0 |

---

## 1. Estado de los hallazgos

| ID | Estado | Verificación en esta pasada |
|---|---|---|
| SEG-02 | ✅ Resuelto | zod 4.6.7, axios 1.21.1 y follow-redirects 1.16.3; audit de producción con 0 vulnerabilidades |
| SEG-05 | ✅ Resuelto | Timeout de 20 s (120 s para archivos); sin reintentos; 3 pruebas. La subida y descarga de evidencias reales funcionan con el timeout de archivos |
| FUN-01 | ✅ Resuelto | 32/32 piezas visibles en los 5 anchos; selección (`aria-pressed=true`) y guardado (`PUT 200`, persistencia comprobada por API) |
| FUN-04 | ✅ Resuelto (ya implementado; verificado) | Ver §3.4. Pruebas unitarias e integración (8) más 4 escenarios E2E de la pasada anterior |
| FUN-05 | ✅ Resuelto (verificado) | 422 real de Laravel en la edición de paciente: `aria-invalid=true`, foco en `#edit-patient-cedula` y mensaje del servidor junto al campo |
| FUN-10 | ✅ Resuelto (verificado) | "1 paciente encontrado en el sistema." en la UI real; nueva prueba para "1 registro recibido / 3 registros recibidos" |
| FUN-11 | ✅ Resuelto (verificado) | Tras un login fallido, `document.activeElement = #password` |
| A11Y-01 | ✅ Resuelto (verificado) | 0 casos de `label-content-name-mismatch` (antes había en todas las vistas) |
| A11Y-02 | ✅ Resuelto (verificado) | 0 casos de `color-contrast` en las 15 vistas |
| A11Y-03 | ✅ Resuelto (verificado) | Opción "Lucía Ficticia Mora Código: 001" sin `aria-label` divergente |
| A11Y-04 | ✅ Resuelto (verificado) | Foco sólido de 3 px (login `rgb(17,104,219)`, pública `rgb(4,88,91)` + halo blanco) |

## 2. Pruebas de regresión añadidas en esta pasada

| Archivo | Prueba nueva | Motivo |
|---|---|---|
| `src/features/patients/stage1Regression.test.tsx` | Guardar la pieza 38 (antes oculta por el scroll) con el contrato persistido exacto | Faltaba cubrir el **guardado** tras el cambio de diseño, no solo la selección |
| `src/features/audit/stage1ChangeHistoryPlural.test.tsx` | "1 registro recibido" / "3 registros recibidos" | FUN-10 en el Historial de cambios no tenía prueba propia |

Total acumulado de la etapa: **46 pruebas nuevas en 6 archivos**:

| Archivo | Pruebas |
|---|---|
| `stage1Utils.test.ts` | 20 |
| `apiClientTimeout.test.ts` | 3 |
| `sessionExpiry.test.tsx` | 8 |
| `stage1Regression.test.tsx` | 9 |
| `stage1Forms.test.tsx` | 4 |
| `stage1ChangeHistoryPlural.test.tsx` | 2 |

Pruebas originales: no se eliminó ni se omitió ninguna. Solo se ajustaron 6 archivos: consultas por nombre exacto cambiadas a regex que exigen el mismo texto, y 2 aserciones que ahora exigen además `timeout: 120_000`.

## 3. Verificación en navegador

### 3.1 Entorno aislado
- Backend `origin/backend@7ea26c5` en un directorio temporal, con PostgreSQL 17 desechable (127.0.0.1:55432) y datos 100 % ficticios.
- **Comparación justa:** se levantaron a la vez la versión **HEAD `a1e1d12`** (extraída con `git archive` al scratchpad, puerto 5181) y la **versión actual** (puerto 5180), contra el mismo backend, con los mismos datos y en el mismo momento.
  - La copia de HEAD usa el `node_modules` actual (enlace de directorio), es decir, las mismas dependencias actualizadas. Por tanto, la comparación aísla los cambios de código.
- Herramientas: Playwright 1.65 sobre Google Chrome, axe-core (etiquetas WCAG 2.0/2.1/2.2 A y AA), pixelmatch y la extensión Claude in Chrome.

### 3.2 Axe, antes y después
Fuente: `verificacion-final/verificacion-final.json`, campo `axe`.

| Vista (1440 px) | HEAD (antes) | Actual (después) |
|---|---|---|
| `/inicio` | color-contrast + label-in-name | 0 |
| `/acceso` | 0 | 0 |
| Dashboard | color-contrast + label-in-name | 0 |
| Agenda | label-in-name ×2 | 0 |
| Citas médicas, Caja, Servicios, Usuarios | label-in-name | 0 |
| Actividades, Pacientes, Configuración | color-contrast + label-in-name | 0 |
| Historial, Odontograma, Evidencias del paciente | color-contrast + label-in-name | 0 |
| Reportes | color-contrast + label-in-name | 0 |
| **Total** | **69 nodos en 14 vistas** | **0 nodos en 0 vistas** |

### 3.3 Odontograma: 32 piezas, selección y guardado
Fuentes: `verificacion-final/verificacion-final.json` (campo `odontogram`) y las capturas `verificacion-final/odontograma/*.png`.

| Ancho | Panel | Visibles | Pieza más estrecha | Disposición | Pieza probada | Seleccionada | Guardada | Persistida (API) |
|---|---|---|---|---|---|---|---|---|
| 375 px | 293 px | **32/32** | 30 px | Cuadrantes apilados y rotulados | 28 | ✅ | ✅ | ✅ `restauracion` |
| 768 px | 646 px | **32/32** | 31 px | Espejo | 38 | ✅ | ✅ | ✅ |
| 1280 px | 542 px | **32/32** | 47 px | Apilados (panel < 36rem) | 18 | ✅ | ✅ | ✅ |
| 1440 px | 702 px | **32/32** | 34 px | Espejo | 48 | ✅ | ✅ | ✅ |
| 1920 px | 944 px | **32/32** | 46 px | Espejo | 26 | ✅ | ✅ | ✅ |
| Chrome 1707 px | 945 px | **32/32** | — | Espejo | 37 (`ausente`) | ✅ | ✅ `PUT 200` | ✅ (6 piezas marcadas tras recargar) |

- **Sin desbordamiento horizontal de página** en ningún ancho; todas las piezas miden ≥ 24 px (WCAG 2.5.8).
- **Comparación con HEAD:** antes se ocultaban 22 piezas a 390 px, 8 a 820 px, 14 a 1280 px y 6 a 1440 px (`../etapa1/antes/verificacion-antes.json`).
- El guardado conserva el control de concurrencia: GET previo y, después, PUT.
- Las observaciones de las piezas guardadas son textos ficticios con marca de tiempo; la persistencia se leyó desde la API en modo lectura.

### 3.4 Flujos funcionales (versión actual)

| Flujo | Resultado real | Evidencia |
|---|---|---|
| **Autenticación** | Login fallido → alerta y foco en `#password`; login correcto → "Bienvenida, Doctora"; cierre de sesión (Chrome) → `/inicio` sin navegación administrativa; un intento posterior de entrar en `/caja` → `/inicio` sin mensaje de expiración (correcto tras un cierre voluntario) | `verificacion-final.json` (`flows.auth`) + Chrome |
| **Sesión expirada (FUN-04)** | 401 → `/acceso` con "Tu sesión expiró. Inicia sesión nuevamente." → retorno a `/caja?periodo=mes` (doctora) o al Dashboard (asistente sin permiso para Caja) | `../etapa1/despues/sesion-expirada-*.png` + pruebas |
| **Agenda** | Chrome: cita médica creada a las 18:00–18:20 para un paciente ficticio → `POST /agenda/cita-medica 201`, "Cita médica registrada correctamente.", el día pasa de 2 a 3 registros. Playwright, sobre una franja ya ocupada → `409` "Ese horario ya se encuentra ocupado." (regla de negocio intacta) | Chrome + `flujos/agenda-conflicto-409-franja-ocupada.png` |
| **Pacientes** | Alta → "Paciente registrado correctamente."; búsqueda → "1 paciente encontrado en el sistema."; edición del teléfono → "Paciente actualizado correctamente."; edición con cédula duplicada → 422 marcado en el campo con foco | `flujos/paciente-edicion-422.png` |
| **Evidencias** | Subida de un PNG ficticio (`rx`) → `POST 201`; listada; "Abrir archivo" → `GET …/archivo 200` (`image/png`) con enlaces "Ver archivo" y "Descargar archivo"; eliminación → `DELETE 200`; ya no aparece en la lista | `flujos/evidencia-subida.png` |

**Consola y red durante todos los flujos:** 0 excepciones JS y **0 respuestas 5xx**. Solo hubo errores HTTP esperados:
- `404` del historial clínico de pacientes sin historial: es el contrato existente y **también ocurre en HEAD**;
- `422` y `409` provocados a propósito.

### 3.5 Regresión visual
Fuente: `verificacion-final/diff-visual.json` y `verificacion-final/visual/` (60 capturas y el diff).

- **Umbral perceptual (pixelmatch 0,1):** 29 de 30 combinaciones vista/ancho son **idénticas**. La única diferencia es el odontograma a 1440 px (0,48 %, solo en la fila de piezas: `visual/diff-1440-…odontograma.png`), que es el cambio FUN-01.
- **Umbral exacto (0):** cambios del 0,03 % al 0,7 % de los píxeles, que corresponden a los grises oscurecidos por A11Y-02. El 0,026 % común a todas las vistas de escritorio es la miga de pan de la cabecera. En el odontograma, el 1,7–9,4 % se debe al nuevo diseño.
- **Conclusión:** no hay regresiones visuales no deseadas.

## 4. Archivos modificados (toda la etapa)

Todos dentro de `frontend-web/`. Evidencia: `resultados/verificacion-git.txt`.

| Tipo | Archivos |
|---|---|
| Dependencias (2) | `package.json`, `package-lock.json` |
| Producción, modificados (27) | `src/index.css`, `src/app/AppRouter.tsx`, `src/layouts/AppLayout.tsx`, `src/services/apiClient.ts`, `src/services/clinicalQuery.ts`, `src/utils/requestError.ts`, `src/features/auth/{AuthProvider,LoginPage}.tsx`, `src/features/auth/{login.css,profilePhotoService.ts}`, `src/features/evidence/evidenceService.ts`, `src/features/patients/{OdontogramPreview,PatientCreateForm,PatientEditForm,PatientsPage,PatientWorkspace}.tsx`, `src/features/patients/createPatientSchema.ts`, `src/features/clinical-history/{ClinicalHistoryForm,ClinicalHistorySection}.tsx`, `src/features/modules/AssistantCreateForm.tsx`, `src/features/assistant/{AssistantPasswordForm,UsersPage}.tsx`, `src/features/audit/ChangeHistorySection.tsx`, `src/features/agenda/{AgendaPage,AgendaPatientSearch}.tsx`, `src/features/public-home/{PublicHomePage.tsx,publicHome.css}` |
| Producción, nuevos (5) | `src/features/auth/returnPath.ts`, `src/utils/serverValidation.ts`, `src/utils/plural.ts`, `src/features/assistant/assistantFormFields.ts`, `src/features/clinical-history/historyFormFields.ts` |
| Pruebas originales ajustadas (6) | `AppRouter.test.tsx`, `AuthContext.test.tsx`, `AppLayout.test.tsx`, `UnsavedNavigationGuard.test.tsx`, `AgendaPage.test.tsx`, `evidenceService.test.ts` |
| Pruebas nuevas (6) | `stage1Utils.test.ts`, `apiClientTimeout.test.ts`, `sessionExpiry.test.tsx`, `stage1Regression.test.tsx`, `stage1Forms.test.tsx`, `stage1ChangeHistoryPlural.test.tsx` |
| Documentación | `docs/auditoria-2026/` (informes y evidencias) |

## 5. Vulnerabilidades de desarrollo restantes

Producción: **0**. Las 5 restantes están en herramientas de desarrollo y prueba que **no se incluyen en el bundle**. Fuente: `resultados/npm-audit-completo.txt`.

| Paquete | Severidad | Versión instalada → afectada | Dependencia | Riesgo (resumen del aviso) | Corrección |
|---|---|---|---|---|---|
| `vite` | Alta | 8.3.0 → 8.3.0–8.3.2 | Directa (devDependency) | `launch-editor` en Windows: escape incompleto de argumentos que puede permitir ejecutar comandos al abrir un archivo desde el servidor de desarrollo | Compatible (`npm audit fix`) |
| `source-map-js` | Alta | 1.2.1 → 1.0.0–1.2.1 | Transitiva (vite/postcss, @tailwindcss/node, jsdom/css-tree) | DoS por desplazamientos de secciones en *source maps* indexados | Compatible |
| `undici` | Alta | 8.10.2 → 8.0.0–8.12.1 | Transitiva (jsdom) | Varios DoS, omisión de SRI, *cache poisoning* y omisión de opciones TLS en el cliente HTTP de Node | Compatible |
| `vitest` | Moderada | 5.0.1 → 5.0.0-beta.1–5.0.2 | Directa (devDependency) | Depende de `@vitest/mocker` vulnerable | Compatible |
| `@vitest/mocker` | Moderada | 5.0.1 → 5.0.0-beta.1–5.0.2 | Transitiva (vitest) | Inyección de código mediante el registro de *mocks* sin autenticar; recorrido con barras invertidas en Windows | Compatible |

- **Exposición:** solo existe mientras se ejecutan `vite` (servidor de desarrollo) o `vitest` en un equipo de desarrollo. No afecta a la aplicación publicada.
- **Recomendación:** `npm audit fix` **sin `--force`** (actualizaciones compatibles dentro del rango actual), seguido de lint, tsc, Vitest y build. **No se aplicó** porque está fuera del alcance autorizado (SEG-02 se limitaba a zod y follow-redirects).
- **Corrección respecto al primer cierre:** aquel informe enumeraba 3 paquetes y omitía `vite` 8.3.0.

## 6. Pendientes y limitaciones

1. **FUN-05 en formularios que no usan React Hook Form** (egresos de Caja, Actividades, Agenda y Citas, Catálogo y Evidencias): muestran el error del servidor de forma general. Requiere migrarlos a React Hook Form (refactor MAN-01/03).
2. **401 con cambios sin guardar:** puede mostrarse antes el aviso nativo de la guarda de navegación. Es el comportamiento previo; se resuelve en UX-08.
3. **Ruta de retorno:** solo vive en el estado de navegación (sin persistencia, por privacidad). Al recargar `/acceso` se vuelve al Dashboard.
4. **Odontograma a 1280 px con el menú lateral abierto:** usa cuadrantes apilados (panel de 542 px), con todas las piezas visibles. Es una decisión de diseño para no bajar de un tamaño legible.
5. **La extensión Claude in Chrome** muestra el nombre del botón de perfil concatenando texto oculto ("D Doctora , Doctora…"). El cálculo conforme a la especificación que hace Playwright sobre el mismo Chrome da "Ana Prueba QA Asistente , abrir menú de perfil" en escritorio, y axe no reporta discrepancias. No se probó con lector de pantalla real (NVDA/JAWS).
6. **Cobertura de axe:** 15 vistas con datos ficticios. Los diálogos y estados poco frecuentes no recorridos podrían tener casos residuales; axe detecta aproximadamente entre el 30 y el 40 % de los problemas WCAG.
7. **Bundle:** creció de 598,00 a 607,75 kB. La división del bundle (REN-02) es de otra etapa.
8. **Solo Chromium;** no se probaron Firefox ni Safari.
9. **Rate limit:** las pruebas respetaron el límite del login (5 por minuto). Un intento previo de verificación se interrumpió por un guardado del odontograma sin cambios (botón deshabilitado, comportamiento correcto) y se repitió con datos nuevos.
10. **Fuera del alcance de esta etapa:** SEG-01, SEG-03, FUN-02, FUN-12 (backend), SEG-04 (cabeceras de despliegue) y FUN-03 (sincronizar `backend-api/`).

## 7. Evidencias

| Carpeta / archivo | Contenido |
|---|---|
| `resultados/` | `lint.txt`, `tsc.txt`, `vitest.txt` (504/504), `build.txt`, `npm-audit-produccion.txt`, `npm-audit-completo.txt`, `verificacion-git.txt` |
| `antes/` | Línea base (HEAD): odontograma en 5 anchos, foco tras login fallido, sesión expirada, `verificacion-antes.json` |
| `despues/` | Primera pasada: odontograma (página y panel), foco, sesión expirada (4 escenarios), 422 en Chrome, foco visible, `verificacion-despues.json` |
| `verificacion-final/` | Esta pasada: `verificacion-final.json` (axe comparado, odontograma, flujos, consola, 5xx), `diff-visual.json`, `visual/` (60 capturas + diff), `odontograma/` (5 anchos tras guardar), `flujos/` (agenda 409, paciente 422, evidencia), `chrome-odontograma-pieza37-guardado.jpg` |

## 8. Verificación Git

| Comprobación | Resultado |
|---|---|
| Rama | `frontend-web` |
| HEAD | `a1e1d12` (sin commits nuevos; sin push; stash vacío) |
| Cambios fuera de `frontend-web/` | **Ninguno** |

**La Etapa 1 queda finalizada. La Etapa 2 no se ha iniciado.**
