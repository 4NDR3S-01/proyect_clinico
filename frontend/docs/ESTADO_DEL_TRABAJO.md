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

## Fase 2 · 4 de diciembre de 2026

- A. `frontend` local y remoto parten de `a3d5bd075458a812b567d543051f03e11630e734`. Fetch confirmó `master` en `abea033` y `backend` en `7afd324`. Se revisaron la matriz de contratos, el cierre anterior y el README.
- F. Se comprobó que ambas APK incluyen `https://gestion-proyect.onrender.com/api`. Desde el equipo, `/api/health` respondió 200 e informó base de datos y almacenamiento operativos. Una consulta agotó el límite de 20 s y el reintento respondió 200 en 2,47 s. `/api/user` respondió 401 sin sesión. Las pruebas autenticadas se ejecutaron con datos sintéticos en Laravel aislado. Queda pendiente una cuenta autorizada para aceptación autenticada en el despliegue.
- B. Se registraron las trece pantallas y el teclado en el AVD API 36. La navegación privada usó la cuenta sintética y el catálogo, historial, citas, archivos y avisos de PostgreSQL aislado.
- C–E. Se ajustaron marca, tipografía, separación, contraste, estados de carga y navegación. El diseño usa el esquema claro en el dispositivo. Las transiciones discretas respetan movimiento reducido. Una lectura de agenda en curso se comparte con recordatorios. La bandeja virtualiza filas y el catálogo precalcula las búsquedas normalizadas.
- G. Se documentó y repitió PHPUnit con GD y entorno aislado. El resultado actualizado es de 12 errores, 12 fallos y 4 omitidas en 185 pruebas. Ver [hallazgos de Laravel](FASE_2_BACKEND.md).
- H. APK 1.1.0, código 2, instalada sobre la 1.0.0 con el mismo certificado de pruebas. Se verificaron el acceso y el tema claro con el sistema en modo oscuro. Los detalles y el hash están en [compilación Android](BUILD_ANDROID.md).
- I. Lint y TypeScript aprobados. 157 pruebas en 29 suites, Expo Doctor 20/20. Auditoría de dependencias de producción con 3 avisos moderados y ninguno alto o crítico. Expo exportó Android, iOS y Web. `git diff --check` pasó.
- J. Cambios de la APK 1.1.0 publicados en `origin/frontend` en `ad8b5ecb8d989bf3521cd5bce7127ee0c6e60331`. GitHub confirmó a `andriw4452R` como autor y committer. Se restauró `jerenyvera09` como cuenta activa de GitHub CLI. `master` y `backend` conservaron sus referencias.

### Mediciones Android

Se usó el AVD API 36 x86_64 a 384 × 800 con la misma cuenta sintética. Se tomaron cinco muestras por modalidad de arranque. El tiempo en frío es `TotalTime` de `am start -W`. El regreso desde segundo plano se registró con `WaitTime`, ya que Android informó estado de arranque indeterminado. La muestra de memoria PSS se tomó al terminar el recorrido y la fluidez se midió con `dumpsys gfxinfo`. Los resultados dependen del emulador y de la carga del equipo.

| Medición | Antes | Después de reducir transiciones simultáneas |
| --- | ---: | ---: |
| Arranque en frío, mediana | 655 ms | 651 ms |
| Regreso desde segundo plano, mediana | 28 ms | 16 ms |
| Cuadros irregulares durante el recorrido | 29 / 358 (8,10 %) | 34 / 407 (8,35 %) |
| Percentil 90 de duración de cuadros | 29 ms | 34 ms |
| Memoria PSS al terminar | 109 MiB | 131 MiB |

La primera versión de las transiciones tuvo 86 cuadros irregulares en 527. Con menos transiciones simultáneas, el resultado volvió cerca de la línea de partida en esa métrica. La memoria y el percentil 90 aumentaron respecto a la base. La prueba no acredita 60 FPS sostenidos.

En Laravel aislado se comprobó la solicitud y cancelación desde Android, la lectura de un aviso y la actualización del contador. Al cerrar la conexión TLS durante la restauración, la app conservó la sesión protegida y ofreció reintentar. La restauración se completó tras reabrir la conexión con 1,8 s de latencia inducida. Las capturas comparativas se guardaron en `dist/fase-2/comparativo.html`.
