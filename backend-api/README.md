# Backend — Sistema de gestión de consultorio odontológico

API REST en Laravel 12 para la gestión de un consultorio odontológico: pacientes,
agenda de citas, historial clínico, odontograma, evidencias (fotos y radiografías),
caja, reportes y auditoría. La consumen el frontend web (doctora y asistente) y la
app móvil (pacientes).

## Roles

| Rol | Acceso |
|---|---|
| **Doctora** | Todo el sistema: usuarios, clínica, caja, reportes y auditoría |
| **Asistente** | Pacientes, agenda (crear, programar, editar y cancelar citas) y consulta de información clínica |
| **Paciente** | Su perfil, sus citas, su historial, sus evidencias y sus notificaciones |

## Módulos

- **Autenticación:** login con token (Sanctum, vence en 12 h), registro de pacientes con verificación por correo (Brevo), recuperación de contraseña y límites de intentos.
- **Agenda:** solicitud, programación, reprogramación, cancelación y cierre de citas. Horario de atención de lunes a viernes, de 08:00 a 18:00, dentro del mes actual. No permite citas superpuestas.
- **Clínica:** historial clínico, odontograma y evidencias guardadas en un servidor FTP.
- **Caja:** actividades (ingresos) y egresos, con cierres automáticos por día, semana, mes y año.
- **Reportes:** clínicos, económicos, financieros, de caja y un panel general.
- **Auditoría:** acciones, sesiones e historial de cambios (valor anterior y nuevo) mediante triggers de PostgreSQL.

## Arquitectura orientada a eventos

Cuando cambia una cita, `AgendaObserver` publica el evento `CitaCambioEstado`
después de confirmar la transacción. Tres consumidores independientes lo procesan
por la cola `eventos`:

| Consumidor | Efecto |
|---|---|
| `RegistrarEventoDeCita` | Escribe el evento en `storage/logs/eventos.log` |
| `NotificarPacienteCambioDeCita` | Notifica al paciente los cambios que hace la clínica |
| `NotificarDoctoraSolicitudDeCita` | Notifica a la doctora las solicitudes de cita |

Cada evento lleva `evento_id` (idempotencia) y `correlation_id` (header `X-Correlation-ID`).
Detalle en `docs/practica-eventos-cita-medica.md`.

## Requisitos

- PHP 8.2 o superior, con las extensiones `pdo_pgsql` y `ftp`
- Composer
- PostgreSQL
- Servidor FTP para las evidencias
- Cuenta de Brevo para el envío de correos

## Instalación

```bash
composer install
cp .env.example .env
php artisan key:generate
# Configurar en .env: base de datos, FTP_*, BREVO_API_KEY y MAIL_FROM_*
php artisan migrate
php artisan db:seed
```

## Ejecución

En Windows, desde `despliegue/`:

```powershell
.\iniciar.ps1
```

Abre 4 procesos:

| Proceso | Comando |
|---|---|
| Instancia 1 del backend | `instancia.ps1 -Numero 1` |
| Instancia 2 del backend | `instancia.ps1 -Numero 2` |
| Worker de la cola | `php artisan queue:work --queue=eventos,default` |
| Programador de tareas (cierres de caja) | `php artisan schedule:work` |

El worker y el programador deben correr una sola vez, no uno por instancia.
Ver `despliegue/README.md`.

En desarrollo, sin scripts:

```bash
php artisan serve
php artisan queue:work --queue=eventos,default
php artisan schedule:work
```

## Pruebas

```bash
php artisan test
```

Las pruebas de concurrencia y de esquemas necesitan PostgreSQL. Para ejecutarlas,
define `AGENDA_TEST_PGSQL_URL` y `CLINICA_TEST_PGSQL_URL`.

## Esquemas PostgreSQL

La conexión PostgreSQL usa `DB_SEARCH_PATH=public,private` por defecto para acceder
a las tablas existentes de ambos esquemas. Se espera que `users`, `pacientes`,
`password_reset_tokens` y `personal_access_tokens` estén en `private`, y las demás
en `public`. El nombre de la tabla de usuarios sigue siendo `users`.

El usuario de conexión necesita acceso a ambos esquemas y a sus tablas.
Si existen tablas con el mismo nombre en ambos esquemas, `public` tiene prioridad.
Esta configuración no mueve tablas: las migraciones que crean tablas sin indicar
esquema siguen creándolas en `public`. Está destinada a la base ya reorganizada.
Después de cambiar la configuración en un despliegue, ejecuta `php artisan config:clear`.

## Documentación

- `docs/practica-eventos-cita-medica.md`: arquitectura orientada a eventos
- `docs/consulta-caja.md`: caja y actividades
- `docs/password-recovery.md`: recuperación de contraseña
- `despliegue/README.md`: despliegue en varias laptops