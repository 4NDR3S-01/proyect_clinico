# Etapa 5.6 · Evaluación de mejoras adicionales

Fecha: 01-12-2026 · Rama `frontend-web` · Solo frontend y contratos existentes.

## 1. Implementadas en esta etapa (frontend, contratos actuales)

Mejoras pequeñas con beneficio directo en el trabajo diario, detectadas al recorrer el sistema con Playwright sobre Chrome.

| Mejora | Dónde | Por qué |
|---|---|---|
| Enlace «Expediente» en cada cita de **Agenda de hoy** | Dashboard | Es la pantalla de inicio. Antes, para abrir el expediente del paciente de la próxima cita había que ir a Pacientes y buscarlo |
| Enlace «Expediente» en las filas de **Actividades** con paciente registrado | Actividades (doctora y asistente) | Mismo motivo; las reservas sin registro no muestran enlace |
| Enlace «Expediente» en el **detalle de una cita médica** | Citas médicas | Permite pasar de la cita al historial clínico sin buscar |
| «Ver en agenda» desde **Próximas citas** del resumen | Resumen del paciente | Abre la vista diaria de la Agenda en la fecha de la cita |

Todas son un único componente reutilizado (`PatientRecordLink`), solo navegan y respetan los permisos de la ruta `/pacientes/:id`.

## 2. Descartadas o aplazadas (sin autorización o sin beneficio claro)

- **Arrastrar y soltar citas en la Agenda.** No se implementa. El backend valida los cruces solo al guardar (`PUT /agenda/{id}`), y el flujo actual de reprogramación tiene confirmación y avisos de cruce. Un arrastre exigiría duplicar esa lógica o confirmar cada movimiento, sin garantía de respetar los contratos.
- **Clic en una franja vacía para agendar a esa hora.** Insinúa disponibilidad que el sistema no define (no hay horario laboral en el backend). Se usa «+» por día, y la hora se elige en el formulario existente, que ya avisa de cruces.
- **Carga diferida del diálogo de la paleta de comandos.** Reduciría unos 12 kB del paquete principal. Es una optimización menor que queda para la Etapa 6, junto con el resto de dependencias.

## 3. Propuestas que requieren cambios en el backend (no implementadas)

| # | Propuesta | Motivo | Situación actual en el frontend |
|---|---|---|---|
| B-1 | `GET /agenda?desde=AAAA-MM-DD&hasta=AAAA-MM-DD` | Una semana que cruza dos meses obliga a pedir los dos meses completos | Se piden ambos meses con la caché compartida (sin duplicados) |
| B-2 | `GET /pacientes/{id}/citas` (citas de un paciente) | El resumen, la impresión y Diagnósticos descargan **todas** las citas médicas (`/agenda?tipo=cita_medica`) y las filtran en el navegador | Una sola consulta compartida en caché, solo para la doctora y solo al abrir esas vistas |
| B-3 | Horario laboral y duración estándar de las citas | Mostrar disponibilidad real y proponer huecos libres | No se inventan horarios: la franja visible se deriva de los registros consultados |
| B-4 | Resumen clínico agregado por paciente (`GET /pacientes/{id}/resumen`) | Hoy el resumen necesita hasta 5 consultas, en dos fases | Carga en dos fases y caché por sección |
| B-5 | Registro de auditoría de impresiones del expediente | Trazabilidad de quién imprimió datos clínicos y cuándo | El documento impreso incluye fecha, hora y usuario, pero no queda registro en el servidor |
| B-6 | Búsqueda global de pacientes con más campos (teléfono) y relevancia | Mejores resultados en la paleta de comandos | Se usa `GET /pacientes?buscar=` (nombre, código o cédula) |
| B-7 | Alergias y alertas clínicas estructuradas | Hoy solo existen como texto libre en «Antecedentes de enfermedades» | No se generan alertas: el resumen indica que no incluye interpretaciones ni alertas automáticas |
| B-8 | Firma o sello profesional verificable para el expediente | Documento con validez formal | El PDF indica expresamente que no incluye firma ni sello y que no sustituye un certificado médico |

Ninguna de estas propuestas se implementó ni se simuló en el frontend.
