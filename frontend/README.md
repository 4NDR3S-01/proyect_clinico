# Portal móvil del paciente

Aplicación React Native / Expo 58 para pacientes de la clínica. Incluye verificación de correo, recuperación y cambio de contraseña, citas, notificaciones, catálogo, historial y archivos clínicos.

## Desarrollo

1. Desde `frontend/`, ejecutar `npm ci --legacy-peer-deps`. El flag conserva Testing Library 13 frente al peer opcional de Expo Router; ver la documentación de integración. Repetirlo después de cada `git pull` que cambie `package.json`.
2. Copiar `.env.example` a `.env.local` y dejar activa la URL que corresponda: el servidor publicado, el balanceador del equipo (Tailscale o aula) o un backend en la propia PC. Siempre termina en `/api`.
3. Ejecutar `npx expo start` y abrir la app en **Expo Go**: escanear el QR, o presionar `a` con el celular conectado por cable. Para Web: `npm run web`.

En dispositivos físicos, `localhost` apunta al teléfono, no a la PC. Si se usa la red del equipo, el teléfono debe tener **Tailscale** conectado. HTTP se permite solo en desarrollo; las exportaciones de producción requieren HTTPS.

### Si el celular no se conecta

| Síntoma | Causa y solución |
|---|---|
| Expo Go: `Failed to download remote update` | El celular no llega a Metro (puerto 8081). El firewall de Windows lo bloquea o el celular está en otra red. Usar el cable (abajo), `npx expo start --tunnel`, o permitir el puerto en una PowerShell de administrador: `New-NetFirewallRule -DisplayName "Expo Metro 8081" -Direction Inbound -Protocol TCP -LocalPort 8081 -Profile Private -Action Allow` |
| La app abre pero dice "No fue posible conectar con el servidor" | No llega a la API. Revisar `EXPO_PUBLIC_API_URL`, que Tailscale esté conectado en el celular y que `http://…/api/health` responda en el navegador del celular. Reiniciar con `npx expo start -c` después de cambiar `.env.local` |
| Registro: "servicio de correo no disponible" | El backend no tiene `BREVO_API_KEY`. La cuenta sí se crea; quien administra el backend debe configurar Brevo o verificar la cuenta |

**Por cable USB** (sin depender de la red ni del firewall): activar la *Depuración USB* en el celular, conectarlo y ejecutar:

```powershell
$adb = "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe"
& $adb reverse tcp:8081 tcp:8081   # Metro
& $adb reverse tcp:8000 tcp:8000   # solo si el backend corre en esta PC
```

El túnel se pierde al desconectar el cable o al reiniciar `adb`; en ese caso se vuelve a ejecutar.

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
