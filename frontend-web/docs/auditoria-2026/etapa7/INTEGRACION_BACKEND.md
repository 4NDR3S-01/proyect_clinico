# Etapa 7.1 · Integración con el backend `3a383c2` (y Etapa 7.2 · validación)

Fecha: 03-12-2026 · Rama `frontend-web` · sin commits, push, merge ni cambio de rama.

## 1. Versiones

| Elemento | Valor |
|---|---|
| Backend integrado | `origin/backend@3a383c2044977d92ade37364dfd9c00b3d1fe43e` (solo lectura) |
| Backend anterior (Etapas 6 y 7) | `origin/backend@7ea26c5` |
| Frontend | `159739e8f48710d4fdf0af1f61850213fb0185f6` + cambios locales (Etapas 6, 7 y 7.1), build **`dist-71`** (API `127.0.0.1:8011`, 0 hosts remotos) |

### Entorno aislado

- **Copia del backend.** Copia desechable de `origin/backend` en el scratchpad de la sesión, fuera del árbol del proyecto.
  - El `vendor/` se copió de la copia de `7ea26c5`: el `composer.lock` es idéntico (SHA-256).
- **Contenedor.** `clinica-e2e-backend71` (imagen `clinica-e2e-php:8.4`) en `127.0.0.1:8011`.
- **Base desechable.** `clinica_e2e_71_desechable` en el PostgreSQL desechable (puerto 55432).
  - Migraciones nuevas: `create_notificaciones_table`, `create_notificaciones_clinica_table` y `create_cierres_caja_table`.
  - Datos ficticios. <!-- BASE71 -->
- **Configuración.**
  - `BREVO_API_KEY` vacío: `BrevoEmailService::ensureConfigured` impide cualquier envío.
  - FTP local inexistente: el estado de salud es «archivos: caído» y las subidas de evidencias no se probaron.
  - Sin caché de configuración.
  - `SANCTUM_EXPIRATION=720`.
  - Marcador de entorno desechable (`e2e/preparar-entorno.cjs`).
- **Cola y scheduler, solo dentro del contenedor.**
  - `queue:work --queue=eventos,default`.
  - `schedule:work`, que ejecuta `caja:cerrar` cada hora en el minuto 5.
  - `caja:cerrar` se ejecutó además a mano una vez para generar cierres sin esperar.

## 2. Matriz de diferencias (7ea26c5 → 3a383c2) y adaptación del frontend

| Cambio del backend | Efecto en el frontend | Adaptación |
|---|---|---|
| `GET /actividades` devuelve una página de Laravel (`data`, `current_page`, `last_page`, `per_page`, `total`…) más `total_precio` del filtro completo. Por defecto 20 por página; `per_page > 100` → **422**, no se recorta | La lista, el Dashboard, el Resumen y la Impresión esperaban un arreglo | `getActivityPage` (Zod: `paginatedSchema` + `total_precio`) y `getAllActivities`, que recorre las páginas con `collectPages` (secuencial, cancelable, tope de 10 × 100 y marca `complete`). Actividades: paginación y «Total de la consulta». Dashboard: `per_page: 5` y el total desde `total` |
| `GET /configuracion/acciones` y `/sesiones` paginados, con filtro `fecha` | Actividad del sistema | Página de 50, `Pagination` y recuento total |
| `GET /historiales-clinicos` y `/evidencias-clinicas` (índices generales) paginados | Ninguno: el frontend usa los endpoints por paciente, que no cambian | Ninguna (verificado) |
| `GET /configuracion/cambios` | Sin cambios: `{ cambios }`, no paginado (verificado aparte) | Ninguna |
| Agenda: la asistente puede usar `GET /`, `GET /{id}`, `POST /cita-medica`, `PUT /solicitud/{id}/programar`, `PUT /{id}/cancelar` y `PUT /{id}`. Solo la doctora: `POST /personal`, `datos-clinicos`, `completar` y `DELETE` | La asistente tenía la Agenda y las Citas médicas bloqueadas | `canAgenda(rol, acción)` en `roleAccess.ts` (permisos por operación). Rutas, menú, paleta, Dashboard, Agenda y Citas médicas usan los permisos nuevos |
| `HorarioDeAtencion`: lunes a viernes, 08:00–18:00, desde hoy hasta fin de mes, sin horas pasadas; zona `America/Guayaquil`. Se aplica en `POST /cita-medica` (422 en `errors.fecha`) y en `PUT /{id}` si es una cita médica y llegan `fecha` u horas (422 con `message`). Cruces de horario → 409 | Los formularios no lo anticipaban | `clinicHours.ts` reproduce el orden y el texto de los mensajes; el reloj del consultorio se toma en `America/Guayaquil`. Validación previa en Agenda (alta y edición de citas) y en la reprogramación de Citas médicas. Al programar una solicitud solo se advierte, porque el servidor no aplica la regla. Los eventos personales no tienen esta restricción |
| `GET /notificaciones` → `{ data: últimas 50, no_leidas }`; `PUT /notificaciones/{id}/leida` (404 si no existe). Las crea el consumidor de la cola `eventos` y se borran si el paciente cancela su solicitud pendiente. No hay WebSocket (`BROADCAST_CONNECTION=log`) | Nueva funcionalidad | Servicio + Zod, TanStack Query con sondeo de 60 s solo con la pestaña visible y al recuperar el foco, campana en la cabecera, contador del servidor, panel accesible, «Marcar como leída» y «Abrir solicitud» (lleva a Citas médicas con la solicitud resaltada, o avisa si ya no está pendiente) |
| `GET /reportes/cierres` (`periodo`, `page`, `per_page`), ordenado por `desde` descendente; `CajaObserver` recalcula los cierres pasados | Nueva funcionalidad | Sección «Cierres de caja» en Caja (solo la doctora): selector de período, paginación, importes, CSV de la página visible con el alcance en el nombre, estados de carga, vacío y error. Sin cierre manual. No se afirma inmutabilidad (se avisa del recálculo y se marca «recalculado»). No se suman períodos |
| Login sin cambios; los tokens caducan a los 720 min (`SANCTUM_EXPIRATION`); sin refresh | Sin cambios de contrato | No se inventa refresh. Un 401 ya cierra la sesión (Etapa 4); la caché clínica y las notificaciones dependen de la sesión (`beginClinicalSession` / `clearClinicalQueries`) |
| `POST /auth/register-paciente` devuelve `codigo_enviado` | La aplicación móvil, no este frontend | Ninguna |
| `PUT /paciente/notificaciones/{id}/leida` y `GET /paciente/notificaciones` (paciente) | La aplicación móvil | Ninguna |

## 3. Permisos (centralizados en `src/features/auth/roleAccess.ts`)

| Acción | Doctora | Asistente | Servidor (3a383c2) |
|---|---|---|---|
| Consultar la agenda y sus citas | ✔ | ✔ | ✔ / ✔ |
| Registrar una cita médica o una reserva | ✔ | ✔ | ✔ / ✔ |
| Programar una solicitud, editar o cancelar una cita | ✔ | ✔ | ✔ / ✔ |
| Evento personal (crear o editar) | ✔ | ✘ | ✔ / **crear: 403; editar: 200** (ver H-1) |
| Ver datos clínicos de la cita | ✔ | ✘ (oculto) | ✔ / **se envían** (ver H-2) |
| Registrar datos clínicos, completar o eliminar | ✔ | ✘ | ✔ / 403 |
| Caja, cierres, reportes, configuración y usuarios | ✔ | ✘ | ✔ / 403 |
| Notificaciones clínicas (compartidas) | ✔ | ✔ | ✔ / ✔ |

El Resumen y la Impresión del expediente siguen mostrando «No disponible para tu rol» a la asistente en citas y diagnósticos, porque contienen datos clínicos.

## 4. Problemas del backend detectados

Se documentan sin aprovecharlos. Se verificaron en el entorno aislado con datos ficticios y sin efectos fuera de él.

| Id | Hallazgo | Evidencia | Mitigación en el frontend | Recomendación para el backend |
|---|---|---|---|---|
| H-1 | `PUT /agenda/{id}` (`AgendaService::actualizar`) no comprueba el tipo ni el rol: **la asistente puede editar eventos personales de la doctora** | `api71.json`: PUT de la asistente sobre un evento personal (sin cambiar nada) → 200 | La interfaz no ofrece «Editar» a la asistente en los eventos personales | Rechazar con 403 si `tipo = personal` y el rol no es doctora |
| H-2 | `GET /agenda` devuelve `diagnostico`, `tratamiento` y `observacion` a la asistente | `api71.json`: las tres claves están en la respuesta | No se muestran a la asistente (`clinicalAccess`) | Ocultar esos campos para el rol asistente (Resource por rol) |
| H-3 | `PUT /agenda/solicitud/{id}/programar` **no aplica** `HorarioDeAtencion`: se puede programar un sábado a las 19:00 | `api71.json` → 200 | Advertencia visible en el formulario, sin bloquear (no se inventa una regla) | Aplicar la regla en `programarSolicitud` |
| H-4 | `PUT /agenda/{id}` exige el horario de atención si **llegan** `fecha` u horas (`array_key_exists`), aunque no cambien: no se puede editar la descripción de una cita pasada si se reenvía su horario | Código (`AgendaService`, l. 410) | Solo se envía el horario si cambia (`agendaUpdatePayload`) | Comparar con los valores guardados |
| H-5 | La respuesta del login no incluye la caducidad del token (720 min) | `api71.json`: claves `access_token, message, token_type, user` | El 401 cierra la sesión; no se inventa refresh ni temporizador | Devolver `expires_at` |
| H-6 | `GET /notificaciones` devuelve un máximo fijo de 50, sin paginar | Código y contrato | El panel avisa cuando se muestran las 50 más recientes y hay más sin leer | Paginación |
| H-7 | `per_page > 100` responde 422 en lugar de recortar | `api71.json` | Siempre se piden ≤ 100 | Documentarlo |

## 5. Pruebas

### Vitest
**734/734.** Son las 695 de la línea base más 39 nuevas. Ninguna prueba se eliminó.

Nuevas:
- `stage71ClinicHours`: reglas del horario, zona horaria, cambio de horario en PUT y permisos;
- `stage71Notifications`: servicio, campana, contador, leída, 404, «Abrir solicitud», Escape, error, sondeo y cambio de sesión con 401;
- `stage71CashClosures`: servicio, tabla sin totales, «recalculado», filtro y paginación en el servidor, CSV de la página, vacío y error, `collectPages` completo, parcial y cancelado;
- `stage71Assistant` (Citas médicas como asistente): sin datos clínicos ni eliminación, reprogramación dentro del horario, PUT sin horario al editar solo la descripción, advertencia al programar y solicitud que ya no está pendiente;
- `stage53Summary`: línea de tiempo e impresión parciales con confirmación «documento incompleto»;
- `AgendaPage`: horario de atención anticipado, fin de semana «sin atención» y eventos personales sin la regla.

Pruebas adaptadas, con la justificación en un comentario junto a cada cambio. Ninguna pierde cobertura de las acciones que siguen prohibidas:
- **Cambio de contrato** (páginas de Laravel y `total_precio`): Actividades, Dashboard, Resumen, Auditoría y AppRouter.
- **Permisos de la asistente** (Agenda y Citas médicas visibles, «Programar cita» en la paleta, menú lateral): AppRouter, `stage3Layout`, `stage52CommandPalette`, AgendaPage, `stage41Agenda`, `stage51Agenda` y DashboardPage. Siguen verificados sin acceso: Caja, Reportes, Configuración, «Registrar actividad», «Registrar egreso», «Actividad personal» y «Eliminar».
- **Horario de atención.** Las pruebas que crean o reprograman citas en octubre de 2026 fijan el reloj al jueves 1 de octubre (07:00 en Guayaquil) con `vi.setSystemTime`. Con la fecha real (03-12-2026) esas fechas son pasadas y el servidor las rechazaría.
- **Contexto de React.** Citas médicas lee el estado de navegación, así que sus pruebas se montan con `MemoryRouter`. Las pruebas de Caja simulan el servicio de cierres.

### Verificación de la API
**56/56** comprobaciones contra el backend aislado (`resultados/integracion-71/api71.json`):
- contratos y paginación;
- los 5 motivos de rechazo del horario de atención y el 409;
- permisos de la asistente, incluidos los hallazgos H-1 a H-3;
- flujo completo de notificaciones: solicitud del paciente por API, consumidor de la cola, notificación compartida, leída para ambos roles, 404, paciente sin acceso, cancelación y borrado de la notificación;
- cierres coherentes con la base (ingresos 40,00, egresos 15,00 y saldo 25,00 del día ficticio);
- caducidad simulada (token de 721 min → 401) y logout.

Una comprobación se corrigió por un error del guion: `/caja` no existe y la ruta real es `/reportes/caja`, que da 403 a la asistente. El JSON lo deja anotado.

<!-- E2E71 -->

## 6. Limitaciones

- Las subidas de evidencias no se probaron con este backend: no hay servidor FTP local en el contenedor.
- WebKit no es Safari real (ver `CIERRE_ETAPA_7.md`).
- La app del paciente es la aplicación móvil: su parte del flujo se hizo por API.
- Las notificaciones no se pueden borrar ni marcar en bloque porque el backend no lo permite. No se inventó ninguna de las dos acciones.
- La caducidad de 720 min se simuló envejeciendo el token en la base desechable. No se esperaron 12 horas reales.

## 7. Evidencias

`resultados/integracion-71/`: verificación de la API, E2E por navegador, capturas y build.

Sin credenciales: las rutas están anonimizadas y la ausencia de secretos se verificó con `sanear.py`.

## 8. Estado

<!-- ESTADO -->
