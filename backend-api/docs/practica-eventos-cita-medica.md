# Práctica: arquitectura reactiva y orientada a eventos — cita médica

Guía para preparar y hacer la demostración en una sola laptop, con Postman.

---

## 1. El problema y la solución

### El problema

Cuando cambiaba una cita, cada efecto secundario (avisar al paciente, avisar a la
doctora, dejar registro) tendría que programarse dentro de cada caso de uso:

- el código de las citas crece y se acopla a todo lo que "debe pasar después";
- el usuario espera a que terminen tareas que no son urgentes;
- si una de esas tareas falla, puede fallar la operación completa;
- agregar una reacción nueva obliga a tocar el código de las citas.

### La solución

Cada cambio de la cita **publica un evento** («cita creada», «cita cancelada»…), y cada
interesado **reacciona por su cuenta**, en segundo plano:

| Problema | Qué se hizo | Dónde está |
|---|---|---|
| Hay que enterarse de cada cambio de la cita | Cada cambio genera el evento `CitaCambioEstado` | `app/Observers/AgendaObserver.php`, `app/Events/CitaCambioEstado.php` |
| Avisar de una cita que al final no se guardó | El evento sale **solo después del COMMIT** | `ShouldHandleEventsAfterCommit` en `AgendaObserver.php` |
| El usuario espera tareas no urgentes | Los consumidores van por una **cola** y los procesa un worker | `implements ShouldQueue` en cada listener, `php artisan queue:work` |
| Agregar una reacción obliga a tocar las citas | **Publicar/suscribir**: cada consumidor se registra por su cuenta | `Event::listen` en `app/Providers/AppServiceProvider.php` |
| Un reintento de la cola podría duplicar avisos | **Idempotencia**: `evento_id` es único en las notificaciones | `createOrFirst` en los listeners |
| No se sabe qué petición originó cada evento | **Correlación**: cada evento lleva `correlation_id` | Header `X-Correlation-ID`, en `CitaCambioEstado.php` |

### Los tres consumidores

| Consumidor | Cuándo actúa | Efecto |
|---|---|---|
| `RegistrarEventoDeCita` | Siempre | Escribe el evento en `storage/logs/eventos.log` |
| `NotificarPacienteCambioDeCita` | Cuando **la clínica** cambia la cita (crear, programar, reprogramar, cancelar o completar) | Crea una notificación para el paciente |
| `NotificarDoctoraSolicitudDeCita` | Cuando **el paciente** solicita una cita; si la cancela estando pendiente, borra el aviso | Crea una notificación para la doctora y la asistente |

### Cómo se conecta todo

```
 Doctora / Paciente (Postman o app)
      │ POST /api/agenda/cita-medica  (o solicitar-cita, cancelar...)
      ▼
   Backend ── guarda la cita en PostgreSQL ── COMMIT
      │
      └─► AgendaObserver publica CitaCambioEstado
              │
              ▼  cola "eventos" (tabla jobs)  ──►  worker (queue:work)
                    ├─► RegistrarEventoDeCita ...........► eventos.log
                    ├─► NotificarPacienteCambioDeCita ...► notificaciones (paciente)
                    └─► NotificarDoctoraSolicitudDeCita .► notificaciones_clinica (doctora)

   Paciente:  GET /api/paciente/notificaciones
   Doctora:   GET /api/notificaciones
```

### Contrato del evento

Lo que reciben los consumidores y queda en la bitácora (`CitaCambioEstado::aArreglo()`):

```json
{
  "evento_id": "f4b9e280-fc18-4637-9605-31b729db4d52",
  "correlation_id": "prueba-001",
  "tipo": "creada",
  "cita_id": "01a238d7-878a-71a2-84d8-08e007210198",
  "paciente_id": "01a137c1-9d66-72b6-8d63-8e1610d40efc",
  "paciente_nombre": "Ana Pérez",
  "estado_anterior": null,
  "estado": "programada",
  "actor": "doctora",
  "fecha": "2026-12-10",
  "hora_inicio": "09:00",
  "instancia": "backend1",
  "ocurrido_en": "2026-12-02T18:19:40-05:00"
}
```

| Campo | Para qué |
|---|---|
| `evento_id` | Identifica el evento; evita notificaciones duplicadas si la cola reintenta |
| `correlation_id` | Identifica la petición que lo originó (header `X-Correlation-ID` o UUID automático) |
| `tipo` | `solicitada`, `creada`, `programada`, `reprogramacion_solicitada`, `reprogramada`, `cancelada`, `completada`, `actualizada` |
| `estado_anterior` / `estado` | El cambio de estado real |
| `actor` | Quién lo hizo: `doctora`, `asistente`, `paciente` o `sistema` |
| `instancia` | Qué instancia del backend atendió la petición |

---

## 2. Preparación (una vez, antes de presentar)

### 2.1 Configuración del backend

En `backend-api/.env`:

```ini
QUEUE_CONNECTION=database
BROADCAST_CONNECTION=log
```

Luego:

```
php artisan config:clear
php artisan migrate
```

### 2.2 Cuentas para la demostración

Necesitas:

| Rol | Usuario | Requisito |
|---|---|---|
| Doctora | `doctora` | Cuenta activa |
| Paciente | por ejemplo `ana` | Cuenta activa, correo verificado y vinculada a un paciente con `codigo_paciente` |

### 2.3 Postman

- Variable de entorno `base_url` = `http://localhost:8000/api`.
- En todas las peticiones, el header `Accept: application/json`.
- Haz login con las dos cuentas (`POST {{base_url}}/auth/login`) y guarda los dos
  `access_token`.

### 2.4 Fechas válidas

Las citas solo se aceptan de **lunes a viernes, de 08:00 a 18:00, desde hoy hasta fin
del mes actual**. Elige para la demo una fecha que cumpla esto.

### 2.5 Ensayo

Haz los pasos de la sección 3 completos una vez. Si algo falla, revisa la sección 5.

---

## 3. Demostración en vivo, paso a paso (≈10 minutos)

Ventanas abiertas:

| Ventana | Para qué |
|---|---|
| **Terminal 1 — Servidor** | `php artisan serve` |
| **Terminal 2 — Worker** | El consumidor de la cola. Lo enciendes en el paso 1 |
| **Terminal 3 — Bitácora** | Muestra `eventos.log` en vivo |
| **Postman** | Doctora y paciente |

Cada paso tiene: **Haz**, **Qué pasa**, **Qué se hizo** y **Explica**.

---

### Paso 0 — Bitácora en vivo

**Haz** (Terminal 3, en `backend-api`):
```
Get-Content storage\logs\eventos.log -Wait -Tail 5
```
Si el archivo no existe todavía, se crea con el primer evento.

**Explica:**
> «Aquí vamos a ver cada evento en el momento en que se procesa.»

---

### Paso 1 — Encender el consumidor de la cola (worker)

**Haz** (Terminal 2):
```
php artisan queue:work --queue=eventos,default
```

**Qué pasa:** la terminal queda esperando trabajos.

**Qué se hizo:** los tres consumidores tienen `implements ShouldQueue`. No se ejecutan
durante la petición del usuario: se guardan en la cola (tabla `jobs`) y los procesa este worker.

**Explica:**
> «Este proceso atiende lo que no es urgente. Nadie espera a que se escriba la bitácora o
> se cree una notificación.»

---

### Paso 2 — La doctora crea una cita ⭐ (el paso central)

**Haz** (Postman, token de la doctora):

`POST {{base_url}}/agenda/cita-medica`

Header: `X-Correlation-ID: prueba-001`

```json
{
  "codigo_paciente": "0001",
  "fecha": "2026-12-10",
  "hora_inicio": "09:00",
  "hora_fin": "09:30"
}
```

**Qué pasa**, en este orden:
1. **Postman:** `201 Created`. Guarda el `id` de la cita.
2. **Terminal 2 (worker):** tres líneas `DONE`, una por consumidor:
   `RegistrarEventoDeCita`, `NotificarPacienteCambioDeCita` y `NotificarDoctoraSolicitudDeCita`.
3. **Terminal 3 (bitácora):** aparece `cita.creada` con `"correlation_id":"prueba-001"`,
   `"estado_anterior":null` y `"estado":"programada"`.

**Qué se hizo:**
- El backend guarda la cita como siempre: el código del caso de uso no cambió.
- `AgendaObserver` vigila las citas y, **después del COMMIT**, publica `CitaCambioEstado`.
- Los tres consumidores reciben el mismo evento y cada uno decide si actúa. El de la
  doctora no hace nada aquí, porque el actor no es el paciente.

**Explica:**
> «Hubo **una** petición y **un** evento. Tres consumidores lo recibieron por su cuenta. La
> doctora no sabe que existen. Eso es el desacoplamiento de publicar/suscribir.»

---

### Paso 3 — El paciente ve su notificación

**Haz** (Postman, token del paciente):

`GET {{base_url}}/paciente/notificaciones`

**Qué pasa:** aparece «Nueva cita agendada», con `"leida_en": null`, y `no_leidas` sube en 1.

**Qué se hizo:** es el efecto del consumidor `NotificarPacienteCambioDeCita`.

**Explica:**
> «El paciente se entera sin que la doctora haya programado ningún aviso.»

---

### Paso 4 — La doctora cancela

**Haz** (Postman, token de la doctora):

`PUT {{base_url}}/agenda/{id}/cancelar`

Header: `X-Correlation-ID: prueba-002`

**Qué pasa:**
- Bitácora: `cita.cancelada` con `"estado_anterior":"programada"`, `"estado":"cancelada"`
  y `"correlation_id":"prueba-002"`.
- Paciente: `GET /paciente/notificaciones` muestra «Cita cancelada».

**Qué se hizo:** en el observador, un `match` traduce cada cambio de estado en su tipo de evento.

**Explica:**
> «Otro cambio de estado, otro evento. El estado anterior queda registrado.»

---

### Paso 5 — El paciente solicita una cita: ahora se entera la doctora

**Haz** (Postman, token del paciente):

`POST {{base_url}}/agenda/solicitar-cita` (sin body)

Luego, con el token de la doctora:

`GET {{base_url}}/notificaciones`

**Qué pasa:** la doctora tiene «Nueva solicitud de cita: Ana Pérez solicitó una cita».
El paciente **no** recibe una notificación, porque fue él quien lo hizo.

**Qué se hizo:** el tercer consumidor, `NotificarDoctoraSolicitudDeCita`, solo actúa cuando
el actor es el paciente. Se agregó con **una línea** en `AppServiceProvider`, sin tocar el
código de las citas.

**Explica:**
> «Agregar una reacción nueva fue registrar un consumidor más. El productor no cambió.»

---

### Paso 6 — Idempotencia y lectura

**Haz** (Postman, token del paciente):

`PUT {{base_url}}/paciente/notificaciones/{id}/leida`

**Qué pasa:** `leida_en` deja de ser `null` y `no_leidas` baja.

**Explica:**
> «Cada notificación tiene el `evento_id` único: si la cola reintenta un evento, no se duplica.»

---

### Paso 7 — Resiliencia: se cae el worker

**Haz:**
1. En la **Terminal 2**, presiona `Ctrl + C` para apagar el worker.
2. La doctora crea otra cita (paso 2, con otra hora y `X-Correlation-ID: prueba-003`).
3. El paciente consulta `GET /paciente/notificaciones`.
4. Enciende el worker otra vez:
   `php artisan queue:work --queue=eventos,default`

**Qué pasa:**
- La cita respondió **`201 Created`**: se guardó igual.
- Con el worker apagado, la notificación **no aparece** y la bitácora no cambia: el evento
  está esperando en la tabla `jobs`.
- Al encender el worker, procesa lo pendiente (`DONE`), y aparecen la notificación y la
  línea `prueba-003` en la bitácora.

**Qué se hizo:** los consumidores están separados de la petición por la cola. Si el
worker se cae, los eventos esperan y se procesan cuando vuelve, con hasta 3 reintentos.

**Explica:**
> «Falló el procesamiento en segundo plano, no el negocio. Nada se perdió y el sistema
> se puso al día solo.»

---

### Paso 8 — Sin COMMIT no hay evento

**Haz:** repite el paso 2 con el **mismo horario** de una cita ya programada.

**Qué pasa:** `409` «Ese horario ya se encuentra ocupado». No aparece ningún evento en la
bitácora ni en el worker.

**Explica:**
> «Si la operación no se guarda, no se publica nada.»

---

## 4. Mostrar el código (2 minutos)

| # | Archivo (`backend-api/`) | Qué señalar |
|---|---|---|
| 1 | `app/Observers/AgendaObserver.php` | `implements ShouldHandleEventsAfterCommit`. El `match` que traduce el cambio de estado en el tipo de evento. |
| 2 | `app/Events/CitaCambioEstado.php` | El contrato: `evento_id`, `correlation_id`, `estado_anterior`, `actor`. |
| 3 | `app/Providers/AppServiceProvider.php` | Los tres `Event::listen(...)`. Agregar una reacción es una línea. |
| 4 | `app/Listeners/RegistrarEventoDeCita.php` | `implements ShouldQueue` y la cola `eventos`. |
| 5 | `app/Listeners/NotificarPacienteCambioDeCita.php` | Solo actúa si el actor no es el paciente. `createOrFirst` por `evento_id`. |
| 6 | `app/Listeners/NotificarDoctoraSolicitudDeCita.php` | Solo actúa si el paciente solicita, y limpia el aviso si cancela. |

---

## 5. Si algo falla

| Síntoma | Causa probable | Solución |
|---|---|---|
| La bitácora y las notificaciones no cambian | El worker no está corriendo | Revisa la Terminal 2. Debe tener `--queue=eventos,default`. |
| Cambié código y no se nota | El worker sigue con el código viejo | `Ctrl + C` y vuelve a ejecutar `queue:work`. |
| No existe `eventos.log` | Aún no se procesó ningún evento, o el worker corre en otra carpeta | Haz una prueba con el worker encendido. Revisa `LOG_EVENTOS_PATH` en `.env`. |
| `422` al crear la cita | Fecha u hora fuera del horario de atención | Lunes a viernes, de 08:00 a 18:00, dentro del mes actual y no en el pasado. |
| `409` al crear la cita | Horario ocupado | Usa otra hora. |
| `409` al solicitar cita | El paciente ya tiene una solicitud pendiente | Cancélala con `PUT /agenda/mis-citas/{id}/cancelar`. |
| `401` | Token mal copiado o vencido (12 h) | Vuelve a hacer login. |
| `403` | Token del rol equivocado | Doctora para `/agenda/...` y `/notificaciones`; paciente para `/paciente/...`. |
| `correlation_id` es un UUID y no tu etiqueta | No enviaste el header | Agrega `X-Correlation-ID` en la pestaña Headers. |

---

# Anexos

## Anexo A — Despliegue con varias instancias

`despliegue/iniciar.ps1` abre las dos instancias del backend y ejecuta `eventos.ps1`, que
abre **una sola vez** el worker de la cola y el programador de tareas. Las dos instancias
publican en la misma cola (tabla `jobs` en PostgreSQL), así que un único worker procesa
los eventos de ambas. El campo `instancia` del evento muestra cuál atendió la petición.

## Anexo B — Principios reactivos que se cumplen

- **Responsivo:** el usuario recibe su respuesta sin esperar a los consumidores.
- **Resiliente:** si el worker se cae, las citas se guardan igual y los eventos esperan en la cola (paso 7).
- **Elástico:** varias instancias del backend publican en la misma cola (Anexo A).
- **Orientado a mensajes:** las piezas se comunican con eventos asíncronos, sin conocerse entre sí.

## Anexo C — Pruebas automatizadas

```
php artisan test --filter=EventosCitaTest
php artisan test --filter=NotificacionesPacienteTest
```

Comprueban que cada cambio de estado publica su tipo de evento, que sin COMMIT no hay
evento, que los consumidores van por la cola y que las notificaciones no se duplican.

## Anexo D — Preguntas probables

**¿Qué diferencia hay entre un evento y una petición?**
Una petición pide algo y espera respuesta («créame una cita»). Un evento informa algo que
ya pasó («se creó una cita») y no espera nada de quien lo escucha.

**¿Por qué una cola y no ejecutar todo en la petición?**
La bitácora y las notificaciones no son urgentes. La cola las separa de la petición: el
usuario responde rápido, y si un consumidor falla se reintenta sin afectar la operación.

**¿Qué pasa si se cae el worker?**
Los eventos quedan en la tabla `jobs` y se procesan cuando vuelve. No se pierden.

**¿Y si la cola reintenta un evento ya procesado?**
No se duplica la notificación: `evento_id` es único y el consumidor usa `createOrFirst`.

**¿Se podría avisar de una cita que al final no se guardó?**
No. El observador publica solo después del COMMIT (`ShouldHandleEventsAfterCommit`).

**¿Para qué sirve el `correlation_id`?**
Para seguir una petición en los logs: el mismo valor del header `X-Correlation-ID` aparece
en el evento que produjo.

**¿Por qué las notificaciones se consultan y no se envían por WebSocket?**
Para una clínica, unos segundos de retraso son aceptables, y consultar funciona sin
servicios extra detrás del balanceador. Si se necesitara tiempo real, bastaría con agregar
otro consumidor que envíe por WebSocket, sin cambiar el productor.

**¿Por qué no Kafka o RabbitMQ?**
La cola de Laravel con PostgreSQL alcanza para el volumen de una clínica y no necesita
servicios extra. Si creciera, la cola podría pasar a Redis o RabbitMQ sin cambiar el
productor ni los consumidores.

**¿Qué se podría agregar?**
Un consumidor que envíe recordatorios de cita el día anterior, y avisos a la doctora
cuando el paciente reprograma o cancela una cita ya programada.
