# Cierre de la Etapa 7 — Compatibilidad, accesibilidad, casos adversos y barrera de red

Fecha de cierre: 03-12-2026 · Rama `frontend-web` · sin commits ni push.

## Alcance y validez

| Elemento | Valor |
|---|---|
| Frontend probado | commit `159739e8f48710d4fdf0af1f61850213fb0185f6` + cambios locales de las Etapas 6 y 7, build **`dist-final`** (`vite preview` en 4181; API `127.0.0.1:8010`, 0 hosts remotos) |
| Backend probado | `origin/backend@7ea26c5` (copia aislada en Docker, PostgreSQL desechable) |
| Navegadores | Chrome 158, Edge 158 y Firefox 159 (locales). **WebKit**: motor de Playwright 1.65.1 en contenedor (`ws://127.0.0.1:3010/`) |

**Validez.** Los resultados de este documento corresponden a `dist-final` con el backend `7ea26c5`. **No son válidos para el backend `3a383c2`**: la Etapa 7.1 se valida por separado (`INTEGRACION_BACKEND.md`) y los resultados de los dos backends no se mezclan.

> **WebKit no es Safari.** WebKit en Linux (Playwright) comparte el motor de renderizado y JavaScript, pero no es Safari de macOS o iOS. No incluye las fuentes del sistema, el desplazamiento elástico, la gestión de memoria de iOS, el teclado virtual ni la «barra de pestañas» de Safari. **Queda pendiente una verificación manual en Safari real (macOS e iOS).**

## Matriz E2E (dist-final + backend 7ea26c5)

| Guion | Chrome | Edge | Firefox | WebKit |
|---|---|---|---|---|
| Pacientes | 43/43 | — | — | — |
| Clínico | 34/34 | — | — | — |
| Actividades | 23/23 | — | — | — |
| Regresión general | 36/36 | — | — | — |
| Caja y Reportes | 51/51 | — | — | — |
| Administración | 50/50 | — | — | — |
| Etapa 5 | 50/50 | — | — | — |
| **Compatibilidad** (nuevo: ambos roles, todos los módulos, 6 anchos, CSV, impresión, teclado) | 129/129 | 129/129 | 129/129 | 129/129 |
| **Accesibilidad** (nuevo: Axe, foco, teclado, texto al 200 %) | 22/22 | <!-- A11Y-EDGE --> | 22/22 | 22/22 |
| **Adversos** (nuevo) | 28/28 | 28/28 | <!-- ADV-FF --> | <!-- ADV-WK --> |
| Barrera de red (`barrera-red.cjs`) | 7/7 | 7/7 | 7/7 | 7/7 |

Los 7 guiones previos se ejecutaron en Chrome. En los demás navegadores, su cobertura funcional (cada módulo para cada rol a 375–1920 px, formularios, CSV e impresión) la aporta el guion de compatibilidad.

Evidencias:
- `resultados/e2e-chrome/`: los 10 guiones en Chrome;
- `resultados/matriz/`: compatibilidad, accesibilidad y adversos por navegador;
- `resultados/barrera-red/`.

### Intentos fallidos y su causa (transparencia)

En la primera pasada de la matriz (`resultados/matriz/primera-pasada/`) hubo cinco fallos:

1. **Edge, compatibilidad.** 129 comprobaciones correctas, pero la barrera de red contó 60 accesos a páginas internas `edge://`.
   - Causa: falso positivo del arnés.
   - Corrección: se añadió `edge:` a `INTERNAL_SCHEMES` en `e2e/lib.cjs`.
   - Repetición: 129/129 sin bloqueos.
2. **Firefox, compatibilidad.** Se agotó la espera del inicio de sesión porque el backend limita los intentos (throttle `auth-login`, error 429).
   - Corrección: `login()` respeta `Retry-After` ante un 429 real. No oculta ningún otro error.
   - Repetición: 129/129.
3. **WebKit, compatibilidad.** Se agotó la espera del botón «Semana» de la Agenda (motor remoto, primera carga en frío).
   - Repetición: 129/129.
4. **Firefox, accesibilidad: 21/22.** La prueba de Shift+Tab partía del cuerpo de la página.
   - Era un defecto del guion, no de la aplicación.
   - Ahora parte del botón «Iniciar sesión» y exige exactamente el orden inverso.
   - Repetición: 22/22.
5. **WebKit, accesibilidad: 18/18.** El guion contaba menos comprobaciones porque buscaba el botón «Editar datos» con `count()` sin esperar.
   - Ahora usa `waitFor`.
   - Repetición: 22/22.

## Barrera automática contra la API remota

### Ataque simulado
`barrera-red.cjs` comprueba siete puntos:
- el destino efectivo de la API;
- el proxy de bloqueo (`127.0.0.1:9`);
- que se rechacen la API remota y los servicios externos, sin filtrar el token;
- que funcione en los 4 navegadores.

### Caso del incidente reproducido
- Un build sin `VITE_API_BASE_URL` toma la URL de Render de `.env.local`.
- La barrera lo bloquea antes de enviar ninguna petición (`barrera-red-incidente-*.json`, 0/1 esperado: el E2E se niega a ejecutarse).

### Comprobación de cada build E2E
- Cada build E2E se verifica con `build-e2e.cjs` (`--solo-verificar`).

### Vitest (Etapa 7.1)
- `.env.local` también se cargaba en modo test, así que la URL base de las pruebas apuntaba a Render. Se corrigió:
  - `vite.config.ts` fija `VITE_API_BASE_URL=http://127.0.0.1:9/api` para las pruebas;
  - `src/test/setup.ts` rechaza `XMLHttpRequest` y `fetch` hacia cualquier destino que no sea de bucle local.
- No se observó tráfico remoto. Antes de la 7.1, todas las llamadas de las pruebas estaban simuladas. El riesgo aparecía con la campana de notificaciones.

## Correcciones de la etapa

- **Cabecera con texto al 200 %**: `.admin-header-context { flex: 1 1 0; min-width: 68px }` sustituye a `flex-shrink: 10000`. La medición con `cabecera.cjs` (Chrome, `/actividades`, de 768 a 1920 px, al 100 % y al 200 %) da:

  | Build | Desborde horizontal al 200 % | Solapamiento fecha/perfil | Fecha al 200 % |
  |---|---|---|---|
  | `dist-antes` | **sí**: 768, 1024, 1280 (cabecera y documento) y 1440 (documento) | no | completa, empuja el diseño |
  | `dist-final` | **no** en ningún ancho | no | se recorta con puntos suspensivos; la fecha completa queda en `title` |

  Al 100 % no hay ninguna diferencia. Capturas: `resultados/cabecera/`.
- Enlace «Saltar al contenido» (WCAG 2.4.1), foco inicial de los diálogos en `useLayoutEffect` y límite de error de rutas (compartido con la Etapa 6).

## Rendimiento

La medición antes/después está en `../etapa6/CIERRE_ETAPA_6.md`.
