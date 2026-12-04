# Estado del trabajo móvil

## 4 de diciembre de 2026

- Rama `frontend`, base `24147e97e2ea7379e448e227c3d2a8ecd6f3a793`. Contratos `origin/backend` en `7afd3241d6cfe95d84847fdcc47607a79d47e2af`. Aporte visual `origin/master` en `abea033ed0ee8c2575e29911348643f3ec4e6b40`.
- GitHub confirma el autor y committer de la base como `andriw4452R`. Ambas cuentas CLI están registradas. La cuenta inicial activa es `jerenyvera09`.
- Se revisaron los contratos de [integración móvil](mobile-integration.md) y las diferencias contra las dos ramas de referencia. De `master` se recuperaron el monograma, la composición del splash y el timeout de 60 s de la foto. La transición del arranque respeta el ajuste de movimiento reducido.
- Se alinearon citas con la ventana de cancelación de Laravel. Se agregaron la bandeja de avisos y el cambio de contraseña. El formulario de archivos permite seleccionar los tres tipos aceptados y el registro incorpora el aviso de fallo de entrega de correo.
- Se retiraron recursos y componentes de plantilla sin consumidores. Expo pasó a 58.1 y se actualizaron las dependencias transitivas con avisos altos o críticos.
- Las primeras verificaciones completas dieron 154 pruebas móviles aprobadas en 29 suites, lint y TypeScript sin errores, Expo Doctor 20/20 y exportación Android/iOS/Web. `npm audit --omit=dev` reportó 3 moderados, 0 altos y 0 críticos.
- La API configurada respondió HTTP 200 en `/api/health` y 401 en `/api/user` sin sesión. Los flujos autenticados se probaron con datos ficticios en una copia de solo desarrollo de Laravel `7afd324`, PostgreSQL y FTP locales. Se confirmó alta con correo no disponible, verificación con código de prueba, sesión, perfil, historial sin expediente, catálogo, creación y cancelación de solicitud, rechazo por duplicado y por ventana menor a 24 h, lectura de aviso, subida y descarga del mismo PDF de caso clínico, cambio de contraseña que preserva la sesión actual y revoca otra sesión, y cierre de sesión.
- En Chromium, a 360 × 800 y 768 × 1024, se comprobaron el inicio de sesión, la lectura de una notificación, el cambio de contraseña, la carga y listado de un PDF de caso clínico y la restricción de cancelación. El archivo completo se envió a Laravel y FTP a través de un proxy HTTPS local.
- Se verificó también la subida de foto de perfil, la descarga autenticada del mismo binario y el borrado confirmado en Laravel y FTP aislados.
- Android usa el identificador `ec.proyectclinico.paciente`. `:app:assembleRelease` generó `dist/portal-del-paciente-1.0.0.apk` para arm64-v8a y x86_64 a partir de SDK 24. La firma v2 de pruebas se verificó con `apksigner`. La compilación se ejecutó en una copia de ruta corta con espacio de trabajo de CMake independiente. La APK se conserva fuera del historial.
- En el emulador Android API 36 se verificaron la instalación, el arranque en frío, la validación del acceso sin datos, la navegación a recuperación y registro, y la redirección al acceso desde un enlace a una ruta privada. El proceso se mantuvo activo sin errores fatales de Android ni React Native.

## Hallazgos del backend

| Ubicación | Causa e impacto | Propuesta |
| --- | --- | --- |
| `NotificacionController::misNotificaciones` | La respuesta se limita a 50 avisos ordenados por fecha y cuenta todos los no leídos. Si un aviso sin leer queda fuera de esos 50, el total incluye registros a los que el paciente todavía no puede acceder. | Paginar por fecha e identificador y permitir consultar los avisos sin leer. |
| `AgendaController::cancelarMiCita` y `AgendaService::faltanMenosDe24Horas` | El mensaje dice «más de 24 horas», mientras el servicio permite la cancelación a exactamente 24 horas. La interfaz aplica la comparación efectiva del servicio. | Alinear la literal del mensaje, la comparación y una prueba específica en el límite. |
| `tests/Feature/AuditoriaTransaccionesTest.php`, `CitasPacienteTest.php`, `ConsultaCajaTest.php` y `NotificacionesPacienteTest.php` | La suite propia, con SQLite en memoria y PostgreSQL auxiliar de concurrencia, reportó 185 pruebas con 17 errores, 11 fallos y 4 omitidas. Entre las causas observadas figuran esquemas de prueba sin tablas que ahora consumen los observadores, como `cierres_caja` y `notificaciones_clinica`, y pruebas de agenda con expectativas previas al nuevo horario. | Completar o centralizar las migraciones del entorno de pruebas. Ajustar fechas y expectativas al nuevo contrato. Separar los casos que requieren PostgreSQL del respaldo SQLite. |
