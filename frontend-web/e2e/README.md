# Pruebas E2E de frontend-web

Scripts de Playwright para validar la interfaz contra un **backend aislado** y una **base de datos desechable**, con datos 100 % ficticios. Estos scripts **escriben** datos (registran y editan pacientes): nunca los apuntes al sistema real.

## Barrera de seguridad (`lib.cjs`)

Antes de cualquier escritura, todos los scripts exigen:

1. `E2E_BASE_URL` y `E2E_API_URL` en `127.0.0.1`, `localhost` o `[::1]`.
2. `E2E_BACKEND_DIR` apunta a una copia del backend **fuera de este repositorio**, sin configuración en caché (`bootstrap/cache/config.php`).
3. El `.env` de esa copia cumple lo siguiente:
   - `APP_ENV` distinto de `production`.
   - `DB_CONNECTION=pgsql`.
   - `DB_HOST` local.
   - `DB_DATABASE` con un nombre que indique que es desechable (`e2e`, `qa`, `desechable`, `prueba` o `test`).
   - **Servicios externos neutralizados** (desde la Etapa 4.3):
     - El disco `ftp` de las evidencias (`config/filesystems.php`) usa el driver `local` o un `FTP_HOST` local. Recomendado: `'ftp' => ['driver' => 'local', 'root' => storage_path('app/ftp-desechable'), 'throw' => true]` **solo en la copia**.
     - `BREVO_API_KEY` está vacía, para que no se envíen correos reales.
4. **Prueba de identidad:** `npm run e2e:preparar` escribe un token aleatorio en `public/e2e-desechable.txt` de esa copia y en la tabla `public.e2e_entorno_desechable` de esa base. Cada script comprueba dos cosas:
   - que la API en ejecución sirve ese mismo token, lo que demuestra que es la copia indicada;
   - que la base del `.env` contiene ese mismo token, lo que demuestra que es la base desechable.

   Si algo no coincide, el script se detiene sin escribir.

## Barrera de red de los navegadores (Etapa 7)

Tras el incidente del 02-12-2026 (un build sin `VITE_API_BASE_URL` tomó la API remota de `.env.local`), `launch()` de `lib.cjs` protege **todos** los guiones sin depender de revisar el build a mano:

1. **Proxy de bloqueo** en el navegador y en cada contexto: todo destino que no sea `127.0.0.1`, `localhost` o `[::1]` se envía a un proxy inexistente (`E2E_BLOCK_PROXY`, por defecto `http://127.0.0.1:9`) y falla sin salir del equipo; el navegador ni siquiera resuelve el DNS. No desactiva la caché HTTP (a diferencia de `context.route`), así que no altera las mediciones.
2. **Registro**: cada petición o WebSocket a un destino no local se anota en `barreraRed.intentosBloqueados` del JSON de resultados y el guion termina con código 1.
3. **Sonda del destino efectivo**: antes de devolver el navegador, carga el frontend con un token ficticio y exige que la verificación de sesión (`GET /user`) vaya exactamente a `E2E_API_URL`. Si no, cierra el navegador y se detiene antes de cualquier operación.

Además, `npm run build:e2e -- <carpeta>` construye siempre con la API local y falla si el resultado contiene algún host remoto declarado en los `.env*` (también los comentados) o no contiene la API local. `npm run e2e:verificar-build -- <carpeta>` revisa un build existente.

Autocomprobación: `npm run e2e:barrera` (con `E2E_BASE_URL` y, si se quiere, `E2E_BROWSER_CHANNEL`). Usa solo destinos que no pertenecen a ningún servicio real (`.invalid` y `192.0.2.1`, TEST-NET-1).

## Requisitos (instalación limpia)

- Node.js 20 o superior y `npm ci` en `frontend-web`. `playwright` y `axe-core` ya son `devDependencies`.
- Un navegador:
  - Google Chrome instalado (por defecto, `E2E_BROWSER_CHANNEL=chrome`); o bien
  - `npx playwright install chromium` y `E2E_BROWSER_CHANNEL=chromium`.
- PHP 8.4 con `pdo_pgsql`, Composer, y PostgreSQL 17 (servidor y `psql`).
- Git con acceso a la rama `origin/backend`.

## 1. Crear el entorno desechable (una vez)

Usa una carpeta **fuera del repositorio**, por ejemplo `~/clinica-e2e`:

```bash
E2E_HOME=~/clinica-e2e; mkdir -p "$E2E_HOME"
git -C <repositorio> archive origin/backend backend-api | tar -x -C "$E2E_HOME"
initdb -D "$E2E_HOME/pgdata" -U postgres -A trust -E UTF8
pg_ctl -D "$E2E_HOME/pgdata" -o "-p 55432" -l "$E2E_HOME/pg.log" start
createdb -h 127.0.0.1 -p 55432 -U postgres clinica_e2e_desechable
cd "$E2E_HOME/backend-api" && cp .env.example .env
```

En ese `.env`, ajusta:

```
APP_ENV=local
APP_URL=http://127.0.0.1:8010
DB_HOST=127.0.0.1
DB_PORT=55432
DB_DATABASE=clinica_e2e_desechable
DB_USERNAME=postgres
DOCTORA_USERNAME=doctora
DOCTORA_PASSWORD=<la misma contraseña ficticia que QA_PASSWORD>
```

Después:

```bash
composer install && php artisan key:generate && php artisan config:clear && php artisan migrate --seed
```

## 2. Arrancar los servicios

```bash
# Backend aislado (desde backend-api/public). Si pdo_pgsql no está activo en php.ini, usa PHP_INI_SCAN_DIR con un .ini que
# contenga «extension=pdo_pgsql» y «extension=pgsql» (artisan serve no hereda las opciones -d en sus procesos hijos)
php -S 127.0.0.1:8010 ../vendor/laravel/framework/src/Illuminate/Foundation/resources/server.php
# Frontend (desde frontend-web)
VITE_API_BASE_URL=http://127.0.0.1:8010/api npx vite --port 5180 --strictPort --host 127.0.0.1
```

## 3. Variables de entorno

| Variable | Obligatoria | Uso |
|---|---|---|
| `QA_PASSWORD` | Sí | Contraseña ficticia de las cuentas `doctora` y `asistente` del entorno desechable |
| `E2E_BACKEND_DIR` | Sí | Carpeta `backend-api` de la copia aislada |
| `E2E_BASE_URL` | No (`http://127.0.0.1:5180`) | Frontend |
| `E2E_API_URL` | No (`http://127.0.0.1:8010/api`) | Backend aislado |
| `E2E_PSQL` | No (`psql`) | Ruta de `psql` si no está en el `PATH` |
| `E2E_BROWSER_CHANNEL` | No (`chrome`) | `chrome`, `msedge`, `chromium`, `firefox` o `webkit` (motor de Safari en Playwright; **no es Safari real**) |
| `E2E_BROWSER_WS` | No | Servidor remoto de Playwright (p. ej., WebKit en el contenedor oficial: `ws://127.0.0.1:3010/`) |
| `E2E_BLOCK_PROXY` | No (`http://127.0.0.1:9`) | Proxy inexistente al que se envían los destinos no locales |
| `E2E_OUTPUT_DIR` | No (`frontend-web/e2e-resultados`, ignorada por Git) | Resultados y capturas |

## 4. Ejecutar

```bash
npm run e2e:preparar        # valida el entorno, crea el marcador, verifica correos y crea la asistente ficticia
npm run e2e:seed -- 20      # 20 pacientes ficticios (idempotente), para probar la paginación
npm run e2e:pacientes       # flujos reales de doctora y asistente → e2e-resultados/pacientes.json
npm run e2e:capturas        # capturas + axe + desbordamiento a 375–1920 px → e2e-resultados/capturas/
npm run e2e:seed-clinico    # historial, odontograma y una radiografía PNG ficticios (idempotente)
npm run e2e:clinico         # Etapa 4.3: historial, odontograma, evaluación y evidencias (401/403/422/conexión)
npm run e2e:actividades     # Etapa 4.4: actividades, selector por nombre, filtros, menú y Dashboard
npm run e2e:capturas-clinico  # capturas + axe + área táctil del odontograma (expediente y Actividades)
npm run e2e:regresion       # todos los módulos de doctora y asistente: axe, desbordamiento y errores JS
npm run e2e:caja-reportes   # Caja y Reportes (exportaciones CSV incluidas)
npm run e2e:administracion  # Usuarios, Servicios, Configuración y permisos
npm run e2e:etapa5          # Agenda Día/Semana, buscador global, resumen e impresión
```

### Etapas 6 y 7 (build de producción con `vite preview`)

```bash
npm run build:e2e                                    # build con API local en dist-e2e/ (ignorada por Git) + verificación
npx vite preview --outDir dist-e2e --port 4181 --strictPort --host 127.0.0.1
export E2E_BASE_URL=http://127.0.0.1:4181
npm run e2e:barrera                                  # autocomprobación de la barrera de red
npm run e2e:accesibilidad                            # teclado, foco, lectores de pantalla, texto al 200 %
npm run e2e:adversos                                 # 401/403/500, sin conexión, módulos que no descargan, datos incompletos
E2E_BROWSER_CHANNEL=firefox npm run e2e:compatibilidad -- compat-firefox.json   # chrome | msedge | firefox
E2E_BROWSER_CHANNEL=webkit E2E_BROWSER_WS=ws://127.0.0.1:3010/ npm run e2e:compatibilidad -- compat-webkit.json
npm run perf:medir -- despues 3                       # medición de laboratorio (solo lectura) → e2e-resultados/rendimiento-despues.json
```

Para comparar antes y después, mide ambos builds seguidos, en el mismo navegador y con el equipo en las mismas condiciones (`E2E_BASE_URL` del build de la línea base con la etiqueta `antes`).

### Plazos de Vitest bajo carga

```bash
npm run test:reposo                                   # suite completa, plazos actuales, equipo en reposo
npm run test:carga                                    # suite completa con 24 procesos ocupando la CPU
node scripts/vitest-carga.cjs carga originales salida.json   # mismos plazos que antes de la Etapa 6.5 (1 s / 5 s)
```

El resumen clasifica cada fallo como «plazo» (tiempo agotado) o «aserción» (posible defecto real).

Cada script termina con código 1 si falla alguna comprobación. El contrato no publica `DELETE /pacientes`, así que los pacientes de prueba quedan en la base desechable: para empezar de cero, borra y vuelve a crear la base.
