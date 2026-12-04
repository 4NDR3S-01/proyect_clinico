# Compilación Android del Portal del Paciente

El manifiesto de Expo declara `ec.proyectclinico.paciente`, versión 1.1.0 y código 2. El APK usa la misma clave de pruebas de la versión 1.0.0.

## Preparación

- Usar Node.js 24, JDK 21, el Android SDK, NDK 27.1.12297006 y CMake 3.22.1. Gradle 9.4.1 se descarga con el wrapper generado por Expo. En Windows conviene copiar el código a una ruta local corta antes de instalar dependencias.
- Ejecutar `npm ci --legacy-peer-deps` desde `frontend/`. Conservar el lockfile publicado.
- Definir `EXPO_PUBLIC_API_URL` como `https://gestion-proyect.onrender.com/api` en el proceso de compilación. Metro incorpora ese valor al binario. Consultar `/api/health` con HTTPS antes de compilar.
- Generar Android con `npx expo prebuild --platform android --no-install` en la copia de compilación. Comprobar que el identificador, la versión y el código de versión generados correspondan a `app.json`.

## Generar el APK

Desde el directorio generado `android/` en Windows.

```powershell
.\gradlew.bat :app:assembleRelease '-PreactNativeArchitectures=arm64-v8a,x86_64' '-Pkotlin.compiler.execution.strategy=in-process' --console=plain --max-workers=2
```

En sistemas Unix usar `./gradlew` con los mismos argumentos. La salida está en `android/app/build/outputs/apk/release/app-release.apk`.

Si Ninja alcanza el límite de ruta en Windows, reservar una carpeta corta para el módulo `app` y configurar su ruta en el `app/build.gradle` generado. El ajuste se aplica a la copia de compilación.

```groovy
android {
    externalNativeBuild {
        cmake {
            buildStagingDirectory = file("C:/portal-cxx")
        }
    }
    defaultConfig {
        externalNativeBuild {
            cmake {
                arguments "-DCMAKE_OBJECT_PATH_MAX=180"
            }
        }
    }
}
```

## Verificar la salida

Ejecutar `apksigner verify --verbose --print-certs`, `aapt dump badging` y `Get-FileHash -Algorithm SHA256` sobre el mismo archivo que se va a entregar. Comparar el certificado con el de la instalación anterior y probar la actualización con `adb install -r`. Un certificado de distribución requiere una clave autorizada. Configurar la firma fuera del repositorio cuando el equipo tenga esa clave disponible.

La compilación QA conectada a Laravel aislado utiliza un identificador distinto. El APK entregado usa exclusivamente la configuración HTTPS del proyecto.

## Resultado de la fase 2

| Comprobación | Resultado |
| --- | --- |
| Ruta local | `C:\Users\hache\Desktop\cur\proyect_clinico\frontend\dist\portal-del-paciente-1.1.0.apk` |
| Tamaño | 62.073.718 bytes |
| SHA-256 | `229c0d445e5b21cae3b6c26e169deeaaa6a96fb75b690861a3b5b106011d2efd` |
| Identificador y versión | `ec.proyectclinico.paciente`, 1.1.0, código 2 |
| Arquitecturas | `arm64-v8a`, `x86_64` |
| SDK | Mínimo 24, objetivo 36 |
| Firma | APK v2, certificado Android Debug idéntico al de 1.0.0 |
| API incluida | `https://gestion-proyect.onrender.com/api`, verificada en el bundle Hermes del APK |
| Instalación | `adb install -r` actualizó 1.0.0 a 1.1.0 en Android API 36. El acceso abrió con el sistema en modo oscuro y el portal mantuvo su tema claro. |
