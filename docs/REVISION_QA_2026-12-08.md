# Revisión QA del sistema · 8 de diciembre de 2026

Revisión del backend (`backend-api`) y de la web (`frontend-web`) desde la carpeta local
(rama `frontend-web`, con los cambios sin commit que ya había en ella). Las pruebas de escritura
se hicieron contra un **entorno local desechable**: PostgreSQL 17 en `127.0.0.1:55432`, backend en
`127.0.0.1:8010` y Vite en `127.0.0.1:5180`. **No se escribió nada en la base compartida.**

## 1. Resultado de las suites

| Suite | Antes | Después |
|---|---|---|
| Backend (SQLite) | **25 fallos**, 137 OK, 23 omitidas | **199 OK** (14 nuevas), 23 omitidas (requieren PostgreSQL) |
| Backend con PostgreSQL (`AGENDA_TEST_PGSQL_URL` / `CLINICA_TEST_PGSQL_URL`) | 3 fallos más | **199 OK**, 4 omitidas (requieren la extensión `pgsql`) |
| Web: Vitest | 747/748 | **757/757** (10 nuevas) |
| Web: `tsc -b` / `oxlint` | OK / 1 aviso | OK / 1 aviso (sin cambios, en `scripts/escuchar-eventos.mjs`) |

Causas de las pruebas rotas (no eran fallos de la app, salvo la última):

- Las pruebas cargan las migraciones a mano y **no se añadieron** las de `notificaciones_clinica`,
  `cierres_caja`, `egresos` y `nombre_reserva` cuando se crearon esas funciones.
- **Bombas de tiempo**: `AgendaHorariosTest` y `AgendaConcurrenciaTest` usan fechas fijas de octubre
  de 2026; al pasar esas fechas la regla «no se agenda en fechas pasadas» las rompía. Ahora congelan
  el reloj (`travelTo`).
- 5 pruebas necesitan la extensión **GD** de PHP para generar imágenes falsas (ver §5).
- Una sí era un fallo real: ver H-8.

## 2. Fallos corregidos en el backend

| Id | Fallo (reproducido contra el backend local) | Corrección |
|---|---|---|
| **H-0** | En un despliegue nuevo **la doctora no puede iniciar sesión**: el seeder no marca `email_verified_at` y el login lo exige a todos. Lo mismo para cada asistente nueva. | El login exige correo verificado **solo al paciente** (el único con ese flujo). El seeder y `crearAsistente` marcan la verificación. |
| **H-1** | La asistente hacía `PUT /agenda/{id}` sobre un evento personal de la doctora: lo modificaba y la respuesta le revelaba la descripción que normalmente se le oculta como «Ocupado». | 403 «Solo la doctora puede editar sus actividades personales.» |
| **H-2** | `GET /agenda` y `/agenda/{id}` entregaban diagnóstico, tratamiento y observación a la asistente. | Para la asistente esos campos van en `null` (mismo formato, el parser de la web no cambia). También en crear, programar, reprogramar y cancelar. |
| **H-4** | Reenviar la misma fecha/hora (sin cambiarlas) activaba las reglas de horario y bloqueaba corregir la descripción de una cita pasada. | Solo cuenta como cambio de horario si el valor es distinto del guardado. |
| **H-5** | El login no decía cuándo caduca el token. | Respuesta con `expires_at` (según `SANCTUM_EXPIRATION`). |
| **H-8** | El paciente podía subir archivos de tipo `caso_clinico` (material clínico de la doctora). La app móvil solo envía `rx` y `documento`. | Se restaura la regla `in:rx,documento`. |
| **H-9** | `GET /agenda?fecha=xyz` respondía **500 con la consulta SQL en el mensaje**. | Filtros validados (`fecha`, `mes`, `anio`, `tipo`, `estado`) → 422 con mensajes en español. |
| **H-10** | **Cualquiera con la cédula de otra persona podía registrarse y quedar vinculado a su expediente clínico** (solo verificaba el correo del que se registra). | Si el expediente ya existe, la fecha de nacimiento debe coincidir; si la clínica no la tiene registrada, no se vincula y se pide acudir al consultorio. |

H-3 (horario de atención al programar solicitudes) ya estaba corregido en el backend actual;
el documento `frontend-web/docs/auditoria-2026/etapa7/INTEGRACION_BACKEND.md` está desactualizado en ese punto.

Todas tienen prueba en `backend-api/tests/Feature/RevisionQaTest.php`.

## 3. Función nueva en la web

**Cambiar mi contraseña** (doctora y asistente). El endpoint `PUT /perfil/password` existía, pero
ninguna interfaz lo usaba: el personal no podía cambiar su propia contraseña.

- Menú de perfil → «Cambiar contraseña» (`OwnPasswordForm`, `ownPasswordService`).
- Valida en el navegador: contraseña actual, mínimo 8, máximo 72 bytes, distinta de la actual y confirmación.
- Muestra el error del servidor en el campo (p. ej. «La contraseña actual no es correcta.») y
  avisa que se cierran las demás sesiones.
- Probado de punta a punta en el navegador contra el backend local.

Además: un color suelto en `LiveAppointments.tsx` se cambió por el token `--ds-blue-200`
(regla del sistema de diseño que tenía una prueba fallando).

## 4. Recorrido en el navegador (doctora, entorno local)

Inicio de sesión en un despliegue desde cero, panel, agenda, citas médicas, pacientes, actividades,
caja, reportes, usuarios, configuración y servicios: todas cargan sin errores de consola y todas las
llamadas al API responden 200.

## 5. Pendiente / recomendado

- **Notificaciones (H-6)**: siguen limitadas a 50 sin paginación ni «marcar todas como leídas».
- **Propuestas del equipo web sin hacer** (`etapa5/PROPUESTAS_5.6.md`): `GET /agenda?desde&hasta` (B-1),
  `GET /pacientes/{id}/citas` (B-2), resumen clínico agregado (B-4), alergias estructuradas (B-7).
- **Perfil del paciente**: no hay `PUT /paciente/mi-perfil` para que actualice su teléfono o dirección.
- **Cédula sin validar**: se acepta cualquier texto de hasta 20 caracteres (incluido el registro, donde
  la cédula es el usuario). Conviene validar el dígito verificador ecuatoriano permitiendo pasaporte.
- **`APP_DEBUG=true` en `.env.example`**: en producción expone trazas y SQL en los errores 500.
- **Entorno de pruebas**: activar `extension=gd` en el `php.ini` de quien corra las pruebas, o ejecutar
  `php -d extension=gd vendor/phpunit/phpunit/phpunit` (`php artisan test` no pasa el `-d` al proceso hijo).
- Para no repetir lo de las migraciones olvidadas, sería mejor que las pruebas compartan un único
  listado de migraciones compatibles con SQLite en lugar de copiarlo en cada archivo.
