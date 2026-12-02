# Continuidad — Etapas 6 y 7 EN CURSO (sin cerrar)

Actualizado: 02-12-2026 · Rama `frontend-web` · HEAD `56090ce` (= remoto) · sin commits ni push · Etapas 6 y 7 autorizadas.

## Entorno (cambios respecto a la Etapa 5)
- **Smart App Control** (Windows) bloquea ahora `php_pdo_pgsql.dll` y las DLL de WebKit. No se desactivó (decisión del usuario).
- **Backend aislado en Docker**: imagen `clinica-e2e-php:8.4` (Dockerfile en el scratchpad de la sesión ea62e570), contenedor `clinica-e2e-backend` en `127.0.0.1:8010`, monta la MISMA copia aislada, `DB_HOST=host.docker.internal`, 4 workers, OPcache. La barrera `assertDisposableEnvironment` pasa.
- PostgreSQL desechable: igual que antes (puerto 55432).
- Builds de producción (scratchpad ea62e570): `dist-antes` (línea base, `vite preview` en 4180) y `dist-despues` (código actual, 4181). Reconstruir `dist-despues` tras cualquier cambio.
- **WebKit**: contenedor `clinica-e2e-webkit` (imagen oficial Playwright 1.65.1, `ws://127.0.0.1:3010/`, reenvía 4180/4181/8010). Usar `E2E_BROWSER_CHANNEL=webkit E2E_BROWSER_WS=ws://127.0.0.1:3010/`. Firefox 159, Edge 158, Chrome 158 y Chromium funcionan en local.

## Hecho (código, sin congelar)
- Dependencias (solo parches): react-router-dom 7.18.4→**7.18.7** (GHSA-2rq8-3rm6-2w8f y GHSA-qhgm-jj2j-75wj, corregidas en 7.18.5; verificado en GitHub Advisory DB), vite 8.3.8, vitest 5.0.5, jsdom 30.1.3; `npm audit` = 0. Lista de cambios del lockfile en `etapa6/resultados/lockfile-cambios.txt`.
- Paleta: diálogo en fragmento diferido (`CommandPaletteTrigger.tsx`, `paletteLoader.ts`, `commandPaletteTrigger.css`), precarga en reposo, sin espera de Suspense si ya está cargado, límite de error si no descarga.
- Imágenes: portada PNG→WebP (1,8/1,9 MB → 68/91 kB, PSNR ≥41 dB); eliminados 3 PNG (uno sin uso desde f6987fa). Cierra REN-01.
- `app/routeModules.ts`: precarga de la ruta al enviar el acceso (−0,5 s medidos en móvil). Precarga durante la verificación de sesión **descartada** (sin mejora medible).
- Cancelación con AbortSignal de paciente e historial al cambiar de expediente.
- **Defecto corregido**: sin conexión, abrir un módulo no descargado mostraba la página de error de React Router (con trazas) y bloqueaba la app → `RouteErrorBoundary` + `errorElement` raíz (`AppErrorFallback`).
- Enlace «Saltar al contenido» en AppLayout (WCAG 2.4.1).
- Pruebas nuevas: stage6Performance, stage6PaletteLazy, stage6PaletteSync, stage6Cancellation, stage7SkipLink, stage7RouteErrors. Se endurecieron 3 aserciones de la línea base (`expect.any(AbortSignal)`), ninguna debilitada.
- Guiones nuevos: `e2e/rendimiento.perf.cjs`, `etapa7-compatibilidad`, `etapa7-adversos`, `etapa7-accesibilidad`; `lib.cjs` admite firefox/webkit/msedge/remoto.

## Resultados parciales
- Medición (`e2e-resultados/rendimiento-antes.json` y `-despues.json`; arnés v2): portada móvil LCP 18,8 s → 2,3 s; transferencia 3,83 MB → 0,37 MB. Resto dentro del ruido. Paleta: primera apertura 42–47 → 36–41 ms (tras corregir la regresión de Suspense). Repetir «después» con el código congelado.
- Paquete principal: 459,53 kB → ~454,7 kB (gzip 144,14 → ~142,8); CSS global 103,29 → ~100,6 kB; no hay aviso de 500 kB.
- Vitest: 676/676 con las dependencias nuevas (antes de añadir las pruebas nuevas; falta la ejecución completa final).
- Adversos: 28/28 en el build nuevo. Contra la línea base (4180) **falla** el caso sin conexión (confirma el defecto y la corrección): `adversos-linea-base.log` en el scratchpad ea62e570.
- Compatibilidad Chrome (intento 1): 69/69 hasta el CSV de Caja (corregido: selecciona «Año»). Falta repetir y ejecutar en Edge, Firefox y WebKit.
- Accesibilidad (intento 1): ajustar el guion: (a) el enlace «¿Olvidaste…?» marca foco sin anillo → revisar si es defecto real; (b) el primer Tab va al disparador de la paleta: el foco inicial debe partir de antes del enlace de salto (usar `page.keyboard.press('Tab')` tras recargar); (c) el campo «Nombres» no se encuentra tras Escape (revisar el flujo).

## Avance 02-12-2026 (tarde)
- **Accesibilidad: 22/22** en Chrome contra `dist-despues` (`a11y-intento4.json`, scratchpad ea62e570). Incluye texto al 200 % a 768 y 1280 px tras corregir `/actividades` y la cabecera.
- **Intermitencias de Vitest resueltas sin tocar aserciones**: `asyncUtilTimeout` 1 s → 5 s (`src/test/setup.ts`) y `testTimeout` 5 s → 15 s (`vite.config.ts`), además de la precarga de rutas en `AppRouter.test` y el foco inicial en `useLayoutEffect` (`AccessibleDialog`). Con 24 procesos ocupando la CPU (100 %): antes 41/10/7 fallos (`vitest-carga-def`, `-1`, `-2`); ahora 694/694 en dos ejecuciones (`vitest-carga-plazos-3` y `-4`, scratchpad da6582ae). Con 3 s quedó 1 fallo (una primera prueba en frío). En reposo: 694/694.
- **Incidente de entorno**: un build sin `VITE_API_BASE_URL` tomó la URL remota de `.env.local` (Render). Una sesión de prueba hizo un solo `GET /api/user`, con un token desechable, y recibió 401; no salieron credenciales ni datos. Desde ahora: construir siempre con `VITE_API_BASE_URL=http://127.0.0.1:8010/api` y comprobar `grep -rl onrender dist-*` = 0.
- Arranque del entorno tras un reinicio: `pg_ctl` (pgdata en el scratchpad d33fbc50, puerto 55432, en segundo plano) + `docker start clinica-e2e-backend clinica-e2e-webkit` + `vite preview` (4180/4181). Variables: `source <scratchpad d33fbc50>/env.sh`.

## Avance 02-12-2026 (inspección visual, sesión 6df7b32b)
- Entorno rearrancado tras un reinicio (PostgreSQL, Docker Desktop, `clinica-e2e-backend`, `clinica-e2e-webkit`, previews 4180/4181).
- Inspección visual con Playwright sobre Chrome (guion `visual.cjs`, scratchpad 6df7b32b): portada, acceso, Dashboard, Actividades, Agenda y Pacientes a 1440 y 375 px, enlace de salto, paleta, caso sin conexión y texto al 200 %. Sin errores de consola fuera de los esperados en el caso sin conexión.
- **Defecto corregido (cabecera, texto al 200 %)**: la píldora de fecha se encogía sin recortar su texto y este se pintaba bajo el perfil (1440 px). Causa: la regla `min-width: 0` de la Etapa 7 sin `overflow`. Además, esa regla hacía que a 768 px y 100 % la fecha y el nombre se recortaran (en la línea base se veían completos). Cambios en `src/index.css`: la fecha recorta con elipsis (con `title` en `AppLayout`); el título cede espacio primero (`flex-shrink: 10000`, mínimo de 68 px en px: en rem desbordaba al 200 % con el rol asistente, `a11y-intento5`); la etiqueta de sección recorta con elipsis; en el perfil solo cede el nombre. Medido con `cabecera.cjs` a 768/1024/1280/1440/1920 px: al 100 % las posiciones coinciden con la línea base; al 200 % no hay solapamiento ni desbordamiento.
- Accesibilidad **22/22** (`a11y-intento7.json`); Vitest de `src/layouts` y `src/app`: 91/91.
- Observación previa (sin cambios): en Pacientes, los contadores «Todos / Datos incompletos» cuentan la página actual (20), no el total (50). Es un posible punto de usabilidad, no un defecto de estas etapas.

## Pendiente
1. ~~Guion de accesibilidad~~ (hecho).
2. ~~Intermitencias de Vitest~~ (hecho).
3. ~~Inspección visual~~ (hecho con Playwright sobre Chrome; ver arriba).
4. Código congelado → lint, tsc, Vitest ×2, build, audit, todos los E2E (7 previos + 3 nuevos, varios navegadores), medición final.
5. Redactar `etapa6/CIERRE_ETAPA_6.md` y `etapa7/CIERRE_ETAPA_7.md`, actualizar AVANCE.md, respaldo con SHA-256.
6. Pendientes externos: rotar C-1 y la contraseña QA del historial; backend B-1…B-8; concurrencia del odontograma; cabeceras `Cache-Control: immutable` para `/assets` en el servidor de producción.
