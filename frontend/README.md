# Portal móvil del paciente

Aplicación React Native / Expo 58 para pacientes de la clínica. Incluye verificación de correo, recuperación y cambio de contraseña, citas, notificaciones, catálogo, historial y archivos clínicos.

## Desarrollo

1. Desde `frontend/`, ejecutar `npm ci --legacy-peer-deps`. El flag conserva Testing Library 13 frente al peer opcional de Expo Router; ver la documentación de integración.
2. Crear `.env.local` con `EXPO_PUBLIC_API_URL` apuntando al balanceador/API Laravel, incluyendo `/api`.
3. Ejecutar `npx expo start` y abrir una compilación de desarrollo compatible con los módulos nativos de SDK 58. Para Web: `npm run web`.

En dispositivos físicos, localhost apunta al teléfono. Si se utiliza la red privada del equipo, el teléfono debe tener acceso a esa red (por ejemplo, Tailscale). HTTP se permite solo en desarrollo; las exportaciones de producción requieren HTTPS.

## Verificación

```text
npm run lint
npm test
npx tsc --noEmit
npx expo-doctor
npx expo export --platform all --max-workers 2
git diff --check
```

Las exportaciones Android/iOS no reemplazan probar cámara, archivos, notificaciones y permisos en dispositivos. Web conserva el token solo en memoria y requiere login tras recargar. No hay modo sin conexión ni datos clínicos de demostración.

## APK Android

Con JDK y el SDK de Android instalados, generar el proyecto nativo con `npx expo prebuild --platform android --no-install`. Desde `android/`, ejecutar `gradlew.bat :app:assembleRelease` en Windows o `./gradlew :app:assembleRelease` en Linux/macOS. Para producción, configurar la firma de distribución. El APK queda en `android/app/build/outputs/apk/release/`. Si Windows alcanza el límite de longitud de CMake/Ninja, usar una copia de ruta corta y configurar `externalNativeBuild.cmake.buildStagingDirectory` en el Gradle generado.

[Compilación y verificación Android](docs/BUILD_ANDROID.md) · [Matriz de contratos, reglas y límites](docs/mobile-integration.md) · [Estado y pruebas de la intervención](docs/ESTADO_DEL_TRABAJO.md)
