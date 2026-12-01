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
| `E2E_BROWSER_CHANNEL` | No (`chrome`) | `chrome`, `msedge` o `chromium` |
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
```

Cada script termina con código 1 si falla alguna comprobación. El contrato no publica `DELETE /pacientes`, así que los pacientes de prueba quedan en la base desechable: para empezar de cero, borra y vuelve a crear la base.
