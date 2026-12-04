# Integración móvil con Laravel

La referencia oficial al 4 de diciembre de 2026 es `origin/backend` en `7afd3241d6cfe95d84847fdcc47607a79d47e2af`. La base móvil de esta intervención es `24147e97e2ea7379e448e227c3d2a8ecd6f3a793`. La revisión abarca rutas, controladores, servicios, modelos, middleware, validaciones y tareas programadas.

## Configuración y seguridad

Configurar `EXPO_PUBLIC_API_URL` en `.env.local`, incluyendo `/api`, con el servidor o balanceador oficial accesible desde el dispositivo. En esta revisión la URL configurada respondió 200 en `/api/health` y 401 en `/api/user` sin sesión.

Producción rechaza HTTP; desarrollo admite HTTP para la red local autorizada. No incluir contraseñas, tokens ni datos clínicos en variables públicas. El cliente restringe las rutas autenticadas al origen y prefijo configurados, rechaza escapes y redirecciones y aplica timeout. La fotografía oficial también se descarga mediante el cliente autenticado, incluso en Web, donde los headers de `<Image>` no son fiables.

El token Sanctum se guarda en SecureStore nativo. Web lo conserva solo en memoria: recargar exige iniciar sesión de nuevo. No se persisten perfiles ni historiales. Se descartan respuestas de sesiones anteriores, incluido un 401 antiguo, y una autenticación tardía no reactiva una sesión cerrada. Las operaciones sobre SecureStore están serializadas. Ante falta de red, 429 o 5xx al restaurar se conserva el token sin mostrar rutas privadas y se ofrece reintentar o cerrar la sesión local. Una identidad no paciente, inactiva, sin vínculo o sin verificar se rechaza y activa la limpieza coordinada.

Los errores conservan `status`, `fieldErrors`, `Retry-After` y la señal de verificación de Laravel. Los formularios muestran las validaciones específicas y conservan sus entradas ante errores recuperables. Se controlan 401, 403, 404, 409, 422, 429, 5xx, respuestas inválidas, desconexión y timeout. No hay renovación de tokens inventada.

## Matriz de contratos

Las rutas siguientes son relativas a `/api`. **P** = Sanctum y `role:paciente`; **S** = Sanctum. El cliente exige además paciente activo, vinculado y verificado. La autorización definitiva y la pertenencia de cada registro corresponden a Laravel. `data` significa el sobre JSON del servidor; ninguna ausencia de red se convierte en una lista vacía exitosa.

| Método y endpoint | Permiso | Entrada y validación oficial | Respuesta oficial y errores relevantes | Integración móvil |
| --- | --- | --- | --- | --- |
| POST `/auth/login` | Público; throttle | `username`, `password`, strings requeridos | `message`, `token_type`, `access_token`, `user`; 422 por credenciales/inactivo/sin verificar, 429 | Cédula como username; sesión paciente validada; redirección a verificación usando el email devuelto |
| POST `/auth/register-paciente` | Público; throttle | `nombres` ≤255, `cedula` ≤20, `email` único ≤255, `telefono` ≤20, `direccion` ≤255, fecha no futura; password ≥8 y confirmación | 201, `requires_verification:true`, `codigo_enviado`, `email`, `user`; 422 duplicados/validación | Si falla el correo y la cuenta se creó, se abre la pantalla de verificación con acceso a reenvío |
| POST `/auth/verify-email` | Público | `email` válido; `code` string de 6 caracteres | Bearer y `user`; 422 inválido/expirado/intentos | Código de seis dígitos; aceptación de identidad validada |
| POST `/auth/resend-verification-code` | Público | `email` válido | `message`; 422 si no puede enviarse o debe esperar | Reenvío con exclusión mutua respecto a verificar; conserva mensaje real |
| POST `/auth/forgot-password` | Público; throttle | `email` requerido válido ≤254 | Mensaje genérico sin revelar existencia de cuenta; 422/429 | Solicitud y acceso al formulario de restablecimiento |
| POST `/auth/reset-password` | Público; throttle | `email` ≤254, `code` seis dígitos, password 8–72 caracteres y ≤72 bytes; confirmación | `message`; 422 código/validación, 429 | Validación previa, bloqueo tras confirmar y acceso a login |
| POST `/auth/logout` | S | Sin body | `message`; revoca token actual | Revocación local inmediata aunque falle la llamada remota; limpia archivos y recordatorios propios |
| GET `/user` | S | Bearer | Usuario directo: id, nombre, username, email, role, activo, paciente_id, email_verified_at, foto_perfil_url; 401 | Restaura y valida identidad; error transitorio separado de sesión inválida |
| GET `/agenda/mis-citas` | P | Sin parámetros | `data:Agenda[]`; 422 sin vínculo | Inicio, lista y recordatorios; foco y gesto; publicación protegida frente a consultas anteriores a una mutación |
| POST `/agenda/solicitar-cita` | P | Sin fecha/horas ni body | 201 `message,data`; 409 solicitud pendiente; 422 sin vínculo | Bloquea duplicados; confirma la escritura antes de recargar |
| PUT `/agenda/mis-citas/{id}/cancelar` | P, registro propio | ID de solicitud pendiente o cita programada con al menos 24 h de anticipación | `message,data`, 404 si no existe o no pertenece, 409 si el estado o el plazo no permite cancelar, 422 sin vínculo | Confirmación nativa y Web, validación en la hora del consultorio, refresco posterior |
| GET `/paciente/notificaciones` | P | Sin parámetros | `data` con los 50 avisos más recientes y `no_leidas` con el total, 422 sin vínculo | Bandeja accesible desde Inicio con lectura y actualización |
| PUT `/paciente/notificaciones/{id}/leida` | P, registro propio | UUID del aviso | `data` con `leida_en`, 404 si no existe o no pertenece, 422 sin vínculo | Actualiza solo el aviso solicitado y refresca el total |
| GET `/categorias-servicios/activas` | P | Sin parámetros | `data:CategoriaServicio[]` | Categorías reales, filtros y reintento |
| GET `/servicios-consultorio/activos` | P | Sin parámetros | `data:ServicioConsultorio[]`, categoría, descripción, imagen, precio decimal y duración | Diseño de Jordy conservado; búsqueda por nombre/descripción; modal, imágenes, gesto; «Consultar precio» cuando falta |
| GET `/paciente/mi-historial` | P | Sin parámetros | `data` con id, paciente_id, sexo, lugar_nacimiento, antecedentes_enfermedades, cirugias, medicacion_actual; 404 sin historial o sin vínculo con mensajes distintos | Solo lectura; comprueba paciente_id; solo el 404 oficial de ausencia de historial es estado vacío; acceso a archivos |
| GET `/paciente/mis-evidencias` | P | Sin parámetros | `data:EvidenciaClinica[]`; 422 sin vínculo | Tipos rx/documento/caso_clinico; nombre, tipo, MIME, tamaño, fecha, descripción y autor cuando conste |
| POST `/paciente/mis-evidencias` | P | Multipart con `tipo` rx/documento/caso_clinico, `archivo` JPG/JPEG/PNG/WebP/PDF ≤20480 KB y descripción opcional ≤1000 | 201 `message,data`, 422, 401, errores de almacenamiento | Galería, cámara o selector, categoría editable antes de subir y verificación de sesión |
| GET `/paciente/mis-evidencias/{id}/archivo` | P; registro propio | ID; Bearer por header | Binario con MIME/nombre; 404 si no pertenece o no existe | Descarga autenticada; vista previa de imágenes; abrir/exportar PDF mediante hoja de compartir nativa o descarga Blob Web; sin URLs públicas ni tokens en enlaces |
| GET `/paciente/mi-perfil` | P | Sin parámetros | `data`: foto_perfil_url, codigo_paciente, nombres, cedula, telefono, direccion, fecha_nacimiento; 404 sin vínculo/expediente | Datos solo lectura; correo de `user.email`; fecha española conservada |
| POST `/perfil/foto` | S | Multipart `foto`, imagen JPG/JPEG/PNG/WebP ≤5120 KB | `message,data` con URL y metadatos; 422 | Galería con validación de MIME/tamaño; mensaje real; nueva consulta obligatoria tras guardar |
| DELETE `/perfil/foto` | S | Sin body | `message,data` con foto null | Confirmación multiplataforma; mensaje real y refresco sin repetir escritura |
| PUT `/perfil/password` | S, throttle | `password_actual`, `password` de al menos 8 caracteres y hasta 72 bytes, `password_confirmation` | `message`, 422 por contraseña actual incorrecta, nueva igual o validación, 429 | Formulario privado. Laravel conserva la sesión actual y revoca las demás |
| GET `/usuarios/{usuario}/foto` | S; propia para paciente | URL oficial devuelta por Laravel | Binario; 403 si no autorizada, 404 sin foto; private/no-store | Fetch autenticado, límite de 5 MB, URL temporal, eliminación al desmontar/cerrar sesión; nunca URL con bearer |

Fuentes principales: `backend-api/routes/api.php`; `AuthController`, `PasswordController`, `AgendaController`, `PacienteController`, `HistorialClinicoController`, `EvidenciaClinicaController`, `UsuarioController`, controladores de catálogo; sus servicios y modelos; `RegisterPacienteRequest` y `RoleMiddleware` de la revisión indicada.

## Comportamiento por módulo

- **Inicio:** conserva tarjetas, accesos y panel de recordatorios de Jordy. Próxima cita real, estados pendiente/programada y errores separados. Mis archivos queda visible; Perfil sigue accesible en cabecera y pestaña inferior. Vuelve a consultar en foco y tras mutaciones.
- **Citas.** Las solicitudes pendientes sin horario se pueden cancelar. Las citas programadas requieren al menos 24 horas de anticipación, según la comparación de minutos en `AgendaService`. Los cambios de fecha y hora se gestionan con el consultorio desde que Laravel retiró la ruta de reprogramación del paciente. La zona de la agenda es `America/Guayaquil`, según el ejemplo de backend.
- **Mutaciones:** se muestra la confirmación de Laravel por separado de un fallo de lectura posterior. Solo se reintenta la consulta; se invalidan las lecturas anteriores a la escritura. Un 409 bloquea la acción obsoleta hasta una consulta aceptada. Una solicitud que la clínica ya programó deja de bloquear al recibir datos nuevos.
- **Servicios:** catálogo real y solo lectura; filtros, búsqueda, detalles y estados vacíos/errores. No hay precios, imágenes ni especialidades inventadas.
- **Historial:** todos los campos que expone el contrato actual, solo lectura y sin inventar diagnósticos. Valores null se muestran como no registrados.
- **Archivos:** borrador con descripción antes de subir, vista previa local, validación de formato y tamaño comprobable; no se presupone JPEG ante formato desconocido. Los copiados por los selectores se liberan al descartar, sustituir, subir o salir. Las descargas usan el directorio de caché exclusivo de la app o Blob Web; se liberan al cerrar la vista/compartir y al cerrar sesión. Únicamente una exportación explícita deja una copia elegida por el paciente fuera de la app. No se agregaron edición ni borrado remoto.
- **Perfil:** conserva correo y fecha de nacimiento aportados por Andriww. Foto con confirmaciones, validación y protección entre cuentas; refresco forzado tras escritura. Los datos demográficos siguen de solo lectura.
- **Recordatorios.** El dispositivo programa avisos locales a 24 y 2 horas y retira los de una cita cancelada. Laravel genera un aviso de bandeja dentro de las próximas 24 horas mediante su tarea horaria. Los cambios de cita de la clínica generan avisos mediante la cola de Laravel. La bandeja consulta el servidor al abrirse y al actualizarla.
- **Autenticación:** registro, verificación, reenvío, recuperación/restablecimiento, login y logout mantienen Sanctum. Formularios con bloqueo síncrono de envío y mensajes específicos. Expo Web usa un input de fecha soportado; Android/iOS mantienen el selector nativo.
- **Navegación:** pestañas Inicio/Citas/Servicios/Perfil, con espacio suficiente para etiquetas y texto accesible. Historial y archivos son secundarios accesibles. En SDK 58, `href:null` redirige y bloquea esas pantallas: se oculta exclusivamente su botón mediante `tabBarButton` y `tabBarItemStyle`, manteniendo la ruta autorizada. La navegación completa tiene una prueba con Expo Router real. Recetas y plantillas retiradas del backend no tienen servicios ni rutas móviles activas.

## Dependencias y limpieza

Se añadieron módulos oficiales compatibles con SDK 58: `expo-document-picker` (selector de PDF), `expo-file-system` (tamaño y caché temporal privada), `expo-sharing` (abrir/exportar en Android e iOS). Se habilitó el permiso de cámara, antes configurado como false.

El proyecto usa Expo 58.1 y React Native 0.88.1. Se alinearon los módulos con Expo Doctor. Se retiraron las pantallas, componentes, recursos y dependencias de plantilla sin consumidores y se incorporaron el monograma y la composición gráfica del splash de `master`.

La herramienta de pruebas existente `@testing-library/react-native@13.3.3` contradice un peer **opcional** de Expo Router (`>=14`). Se conserva su API y se instala con `npm ci --legacy-peer-deps`; no usar `--force`. Expo Doctor y las exportaciones verifican la compatibilidad de producción. Una migración de Testing Library 14 requiere adaptar sus APIs de prueba y queda fuera de este cierre.

Se actualizaron `cross-spawn`, `ws` y `terser` en el lockfile. Los avisos moderados restantes incluyen `minimatch` en la cadena de herramientas de Expo. Su resolución requiere compatibilidad del proveedor con una versión mayor.

Se retiraron el servicio/pantalla de recetas y su entrada en tabs, más los dos componentes `app-tabs` de la plantilla sin consumidores. Se corrigieron una propiedad de estilo duplicada y tipos de ColorScheme/ColorValue previos que impedían TypeScript. Los mocks de las pruebas se conservan; no se añadieron datos simulados a la aplicación.

## Validación, límites y entrega

Los resultados actuales y los hallazgos del servidor se registran en [ESTADO_DEL_TRABAJO.md](ESTADO_DEL_TRABAJO.md). El [informe de noviembre](mobile-closure-results.md) conserva la evidencia de la intervención anterior.

Se requieren para la aceptación en un entorno real: API Laravel accesible y configurada, CORS para Expo Web, correo de verificación/recuperación operativo, almacenamiento FTP y límites PHP/NGINX de 20 MB, cuenta de prueba activa y base aislada. No se realizaron escrituras contra datos clínicos reales.

El backend no expone al paciente escritura demográfica, CRUD de servicios, edición/borrado de evidencias ni lectura autorizada de odontograma y datos clínicos de la cita mediante sus endpoints de agenda. No se añadieron esas funciones. El acceso de evidencias usa exclusivamente `/paciente/mis-evidencias`, no la ruta alternativa con límite y tipos diferentes.

Limitación de servidor detectada: el middleware de rol solo comprueba `role`; la desactivación/vinculación se valida al autenticar/restaurar. La revocación continua de tokens al desactivar una cuenta debe garantizarla Laravel; la aplicación no puede sustituir esa autorización. También `GET /user` no demuestra por sí solo que el expediente siga existiendo: los endpoints de perfil/agenda informan la ausencia y no habilitan acciones con datos faltantes.
