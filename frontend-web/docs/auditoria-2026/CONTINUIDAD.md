# Continuidad: Etapas 6 y 7 cerradas · Etapa 7.1 implementada · Etapa 7.2 (validación) en curso

Actualizado: 03-12-2026 · Rama `frontend-web` · HEAD `159739e` · sin commits, push, merge ni cambio de rama.

La **Etapa 8 no se inicia** sin la autorización del usuario. Tampoco se publica nada.

## Documentos

- `etapa6/CIERRE_ETAPA_6.md` y `etapa7/CIERRE_ETAPA_7.md`: válidos para el build `dist-final` con el backend **7ea26c5**.
- `etapa7/INTEGRACION_BACKEND.md`: integración y validación con el backend **3a383c2**.

Los resultados de los dos backends no se mezclan.

## Entorno (todo local y desechable)

- **PostgreSQL desechable.** Puerto 55432; el pgdata está en el scratchpad d33fbc50 (`pg_ctl -o "-p 55432"`). Bases:
  - `clinica_e2e_desechable`: backend 7ea26c5;
  - `clinica_e2e_71_desechable`: backend 3a383c2. Se creó como copia de la anterior, con las 3 migraciones nuevas aplicadas.
- **Docker (contenedores de backend).**
  - `clinica-e2e-backend`: 7ea26c5, en `127.0.0.1:8010`.
  - `clinica-e2e-backend71`: 3a383c2, en `127.0.0.1:8011`. Monta la copia `<scratchpad bfb7ed96>/backend-3a383c2/backend-api`.
  - Tras cada arranque de `clinica-e2e-backend71` hay que lanzar dentro del contenedor (con `-w /app`):
    - `php artisan queue:work --queue=eventos,default`
    - `php artisan schedule:work`
- **Docker (WebKit).** `clinica-e2e-webkit` en `ws://127.0.0.1:3010/`.
- **Builds y previews.**
  - `dist-antes`: puerto 4180, scratchpad ea62e570.
  - `dist-final`: puerto 4181, scratchpad d5580aa3. API 8010.
  - `dist-71`: puerto 4182, scratchpad bfb7ed96. API 8011.
  - Construir siempre con `E2E_API_URL=… node e2e/build-e2e.cjs <dir>`. La herramienta comprueba que no queda ningún host remoto.
- **Variables.**
  - `source <scratchpad d33fbc50>/env.sh`. Ojo: sobrescribe `$S`.
  - Para el backend nuevo, además: `E2E_BACKEND_DIR=<copia 3a383c2>`, `E2E_API_URL=http://127.0.0.1:8011/api` y `E2E_BASE_URL=http://127.0.0.1:4182`.
  - Si la base se recrea, ejecutar `node e2e/preparar-entorno.cjs`.
- **Scripts de la sesión (scratchpad bfb7ed96).**
  - `e2e71.sh <canal> <carpeta> <guiones…>`: E2E contra el backend nuevo.
  - `api71.cjs`: verificación de la API.
  - `reclonar71.sh`: recrea la base 7.1.
  - `perf.sh`: medición alternada.
  - `cabecera.cjs`.

## Hecho en la Etapa 7.1 (código)

- **Paginación**: actividades (más `total_precio`), auditoría y `collectPages` para el resumen y la impresión. Lo parcial se declara parcial.
- **Permisos por operación**: `canAgenda` y `canReadClinicNotifications` en `roleAccess.ts`.
- **Horario de atención** (`clinicHours.ts`, `agendaPayload.ts`): formularios, leyenda y franjas en la Agenda.
- **Campana de notificaciones** (`features/notifications`).
- **Cierres de caja** (`features/cash/CashClosures.tsx`).
- **Barrera de red de Vitest** (`vite.config.ts` y `src/test/setup.ts`).
- **E2E nuevo**: `e2e/etapa71-integracion.e2e.cjs` (`npm run e2e:integracion71`).
- **E2E adaptado**: `etapa5.e2e.cjs`, sección de la asistente.
- **Resultados**: Vitest **734/734**, lint 0, tsc 0 y API **56/56**.

## Siguiente paso exacto

Ver la sección «Estado» de `etapa7/INTEGRACION_BACKEND.md`. Orden previsto:
1. `matriz4.sh` (backend 7ea26c5): accesibilidad en Edge y adversos en Firefox y WebKit.
2. `reclonar71.sh`.
3. E2E en Chrome contra `dist-71`.
4. Matriz en Edge, Firefox y WebKit (compatibilidad, accesibilidad, adversos y el nuevo de integración).
5. Medición de rendimiento con el backend nuevo.
6. Inspección visual.
7. Evidencias saneadas en `etapa7/resultados/integracion-71/`.
8. Respaldo SHA-256.
9. Detener solo los procesos propios.
