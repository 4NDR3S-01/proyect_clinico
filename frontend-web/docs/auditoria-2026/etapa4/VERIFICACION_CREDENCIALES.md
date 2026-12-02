# Verificación de credenciales versionadas en Git (solo lectura)

Fecha: 01-12-2026 · Alcance: puntas de **todas** las ramas locales y remotas (`origin/*`) y el historial completo del repositorio, más los archivos ignorados de `frontend-web`.
Método: `git ls-files`, `git grep` por rama y `git log --all -G` con patrones de secretos. **Ningún valor se imprimió**: cada coincidencia se clasificó por su *forma* (letras → `a`/`A`, dígitos → `9`) y por la presencia de marcadores (`<…>`, `${…}`, `change`, `ejemplo`…). No se modificó ningún archivo, rama ni el historial.

## Resultado

**`frontend-web` está limpio:** no versiona secretos; `.env.local` existe solo en local y lo ignora `frontend-web/.gitignore` (`.env.*`). Las contraseñas de `e2e/` se leen de variables de entorno (`QA_PASSWORD`) y el README solo usa marcadores.

Hallazgos fuera de `frontend-web` (no se modificaron: pertenecen al backend y a la infraestructura):

| # | Severidad | Ubicación | Hallazgo | Recomendación |
|---|---|---|---|---|
| C-1 | **Alta** | `backend-api/docs/practica-eventos-cita-medica.md` (líneas 79 y 99) en `master`, `origin/backend` y otras ramas derivadas (7 puntas en total para `DB_PASSWORD`); introducido en `f3a86e3` (17-11-2026) | `DB_PASSWORD` (7 caracteres, forma `aaaa999`) y `DOCTORA_PASSWORD` (10 caracteres, forma `Aaaa-9999!`) escritos **como valores literales**, no como marcadores | Si coinciden con algún entorno real (servidor de base de datos o cuenta `doctora` desplegada), **rotarlos de inmediato** y sustituirlos en el documento por `<contraseña>`. Como siguen en el historial, rotar es obligatorio aunque se editen; reescribir el historial es opcional y lo decide el responsable del repositorio |
| C-2 | Media-baja | `backend-api/.env.example` y la misma guía (`REVERB_APP_KEY`, `REVERB_APP_SECRET`); `infraestructura/red*.env.example` | Valores de desarrollo para Reverb (forma `aaaaaa-aaaa-aaaaaaa`, con marcador de entorno local) | Confirmar que producción usa clave y secreto distintos; si alguna instancia accesible usa estos, regenerarlos |
| C-3 | Baja | Historial: `backend-api/.env.testing`, añadido en `40d4e66` y eliminado en `37f2ac1` (15-11-2026), alcanzable desde `origin/practica-normalizacion` | Un `APP_KEY` de Laravel (`base64:…`) de pruebas | Verificar que no se reutiliza en ningún entorno; si se reutilizó, regenerarlo (`php artisan key:generate`), sabiendo que invalida los datos cifrados con él |
| C-4 | Informativa | `backend-api/.env.example` (`FTP_HOST`, `FTP_USERNAME`) e `infraestructura/red.env` (versionado sin sufijo `.example`) | Direcciones IP internas y usuario FTP. **`FTP_PASSWORD` y `BREVO_API_KEY` están vacíos** en todas las ramas | Sin acción urgente; valorar mover `red.env` a `red.env.example` |

**Descartados (falsos positivos):**
- `BEGIN … PRIVATE KEY` en `SeguridadRecetasActividadesIndividualTest.php` (`17bff5c`): es una prueba que comprueba que **no** haya claves privadas; no contiene ninguna.
- `BREVO_API_KEY` en `backend-api/docs/password-recovery.md` y `DOC_PASS` en `infraestructura/`: marcadores en mayúsculas o frases descriptivas.
- `TOKEN` en la guía de eventos: un token de ejemplo truncado (`9|AaA...`), inutilizable.
- No hay claves con formato real de Brevo (`xkeysib-`), OpenAI (`sk-`) ni AWS (`AKIA`) en ningún commit.

**Responsable:** propietarios de `backend-api` e `infraestructura` (ramas `backend` y `master`). Este informe recomienda la revocación o rotación; no se ejecutó ninguna acción sobre credenciales ni servicios.

## Barreras E2E (conservadas)

`e2e/lib.cjs` sigue exigiendo, antes de escribir: API y frontend locales, copia del backend fuera del repositorio sin configuración en caché, `APP_ENV` distinto de producción, PostgreSQL local con nombre desechable, disco `ftp` local, `BREVO_API_KEY` vacía y el marcador común en API y base. `npm run e2e:preparar` lo validó de nuevo el 01-12-2026.
