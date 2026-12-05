# Cierre de la Etapa 6 — Rendimiento, dependencias y estabilidad

Fecha de cierre: 03-12-2026 · Rama `frontend-web` · sin commits ni push.

## Alcance y validez

| Elemento | Valor |
|---|---|
| Frontend probado | commit `159739e8f48710d4fdf0af1f61850213fb0185f6` más los cambios locales de las Etapas 6 y 7, construidos en **`dist-final`** (verificado con `node e2e/build-e2e.cjs --solo-verificar`: API local, 0 hosts remotos) |
| Línea base de comparación | `dist-antes` (código anterior a la Etapa 6) |
| Backend probado | `origin/backend@7ea26c5`, copia aislada en Docker (`127.0.0.1:8010`) con PostgreSQL desechable |

**Validez.** Estos resultados valen para `dist-final` con el backend `7ea26c5`. **No valen para el backend `3a383c2`**. La integración con ese backend (Etapa 7.1) cambió contratos y permisos y tiene su propia validación en `etapa7/INTEGRACION_BACKEND.md`. Los resultados de los dos backends no se mezclan.

## Cambios de la etapa

### Dependencias
Solo se aplicaron parches de versión:
- react-router-dom 7.18.4 → 7.18.7, que cierra los avisos GHSA-2rq8-3rm6-2w8f y GHSA-qhgm-jj2j-75wj;
- vite 8.3.8, vitest 5.0.5 y jsdom 30.1.3.

`npm audit` da 0 avisos. El detalle de las versiones del lockfile está en `resultados/lockfile-cambios.txt`.

### Rendimiento
- **Portada**: las imágenes pasan de PNG a WebP (de 1,8 y 1,9 MB a 68 y 91 kB, con PSNR ≥ 41 dB). Se eliminaron 3 PNG sin uso. Cierra REN-01.
- **Paleta de comandos**: el diálogo se carga en un fragmento diferido y se precarga en reposo. Si no puede descargarse, un límite de error lo contiene.
- **Acceso**: la ruta de destino se precarga al enviar el formulario de acceso.
  - Se probó también precargar durante la verificación de sesión. Se descartó porque no daba ninguna mejora medible.
- **Expediente**: las peticiones de paciente e historial se cancelan con `AbortSignal` al cambiar de expediente.

### Estabilidad
- Sin conexión, abrir un módulo aún no descargado mostraba la página de error de React Router (con trazas) y bloqueaba la aplicación. Se corrigió con `RouteErrorBoundary` y un `errorElement` en la raíz.
- **Plazos de Vitest.** `asyncUtilTimeout` pasa de 1 s a 5 s (`src/test/setup.ts`) y `testTimeout` de 5 s a 15 s (`vite.config.ts`). No se tocó ninguna aserción.
  - Una prueba que cumple su condición termina en cuanto la cumple, sea cual sea el plazo.
  - Ninguna aserción depende de que se agote una espera.

## Justificación de los plazos de Vitest

Medición con `scripts/vitest-carga.cjs`. Las evidencias están en `resultados/vitest-plazos/*.resumen.json`.

| Escenario | Plazos | Resultado | Duración | Prueba más lenta |
|---|---|---|---|---|
| Reposo | actuales | 695/695 (dos ejecuciones) | 26 s / 21 s | 2,1 s |
| Reposo | originales (1 s / 5 s) | 695/695 | 21 s | 2,0 s |
| Carga: 24 procesos en 24 núcleos | actuales | 695/695 | 88 s | 11,4 s |
| Carga: 24 procesos en 24 núcleos | originales | **670/695** | 66 s | 9,2 s |

- Con carga y los plazos originales fallaron 25 pruebas. Las 25 son por plazo agotado y ninguna por una aserción incorrecta.
- En reposo, la duración de la suite es la misma con ambos plazos.

Conclusión: los plazos nuevos eliminan los falsos negativos en equipos cargados, sin ocultar defectos y sin alargar la suite en reposo.

## Medición definitiva de rendimiento (antes/después)

<!-- RENDIMIENTO -->

## Comprobaciones finales (código de la Etapa 6/7, previo a la 7.1)

- `npm run lint` (oxlint) sin errores; `tsc -b` sin errores.
- Build sin aviso de 500 kB (`resultados/build-final.log`).
- `npm audit`: 0 avisos.
- Vitest: 695/695, dos veces en reposo.
- E2E en Chrome contra `dist-final` y el backend 7ea26c5:
  - Pacientes 43/43, Clínico 34/34 y Actividades 23/23;
  - Regresión 36/36, Caja y Reportes 51/51 y Administración 50/50;
  - Etapa 5 50/50, Accesibilidad 22/22 y Adversos 28/28.
  - Evidencias en `../etapa7/resultados/e2e-chrome/`.

## Pendientes externos (fuera del frontend)

- Rotar C-1 y la contraseña QA que siguen en el historial de Git.
- Backend: B-1…B-8.
- Concurrencia del odontograma.
- Servidor de producción: cabeceras `Cache-Control: immutable` para `/assets`.
