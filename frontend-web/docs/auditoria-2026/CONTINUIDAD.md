# Continuidad — Etapa 5 cerrada

Actualizado: 01-12-2026 (cierre de la Etapa 5) · Rama `frontend-web` · HEAD `f6987fa` · sin commits ni push

## Estado
- [x] Etapas 0 a 4.7: cerradas (ver AVANCE.md y los cierres de cada etapa).
- [x] Etapa 5 (5.1 a 5.6): **CERRADA**. Ver `etapa5/CIERRE_ETAPA_5.md` y `etapa5/PROPUESTAS_5.6.md`.
- [ ] Etapa 6: **no iniciar sin autorización**.

## Resultados vigentes (código definitivo de la Etapa 5)
- lint 0 · tsc 0 · build OK.
- Vitest **676/676** ×2 (642 de la línea base + 34 de la Etapa 5).
- E2E:
  - clínico 34/34;
  - Actividades 23/23;
  - Pacientes 43/43;
  - Caja y Reportes 51/51;
  - Administración 50/50;
  - regresión 36/36;
  - Etapa 5 50/50 ×2.
- Evidencia en `etapa5/resultados/` (rutas anonimizadas, sin contraseñas ni tokens) y `etapa5/capturas/`.
- Si se cambia código, repetir lo afectado. Si no, estos resultados siguen siendo válidos: comprobarlo con las marcas de tiempo de las ediciones frente a las de las ejecuciones.

## Entorno aislado (reactivar)
- Variables: `source <scratchpad sesión d33fbc50>/env.sh` (QA_PASSWORD, E2E_BACKEND_DIR, E2E_PSQL).
- **PostgreSQL:** `pg_ctl -D <scratchpad d33fbc50>/pgdata -o "-p 55432" -l <…>/pg.log start`.
  - Base `clinica_e2e_desechable`.
  - `pg_ctl` no devuelve el control en Git Bash: lanzarlo en segundo plano y comprobar el puerto.
- **Backend:** desde `backend/backend-api/public` de la copia aislada, ejecutar `PHP_INI_SCAN_DIR=<…>/phpini php -S 127.0.0.1:8010 ../vendor/laravel/framework/src/Illuminate/Foundation/resources/server.php`.
  - **Ojo:** la ruta del script es la de `vendor/`. `../server.php` da error 500.
- **Frontend:** `VITE_API_BASE_URL=http://127.0.0.1:8010/api npx vite --port 5180 --strictPort --host 127.0.0.1`.
- **Rendimiento:** el servidor PHP atiende una petición a la vez. Las vistas con varias consultas, como el resumen del paciente, tardan unos segundos.
- **No ejecutar E2E mientras se edita código.**
- En el equipo hay otros procesos ajenos (otra herramienta con servidores MCP, otro Vite de `frontend-web` en `0.0.0.0`). No detenerlos. Pueden ralentizar Vitest: si falla por tiempo de espera, comprobar primero la prueba aislada.

## Decisiones de la Etapa 5
- **Expediente:** mantiene **exactamente 3 secciones** (garantía de la línea base). Resumen e Imprimir son acciones del encabezado (rutas `resumen` e `imprimir`). El índice sigue llevando al historial.
- **Contexto en memoria:** solo se usa `clinicalViewState`, ampliado con `setClinicalViewState` y `takeClinicalViewState`. Nunca `localStorage` ni el estado del historial del navegador para datos de pacientes.
- **Acciones rápidas:** reutilizan `dashboardAction`, así que solo abren formularios existentes.
- **Agenda:**
  - la franja visible se deriva de los registros (no hay horario laboral en el backend);
  - un día no consultado nunca aparece como libre;
  - no hay arrastrar y soltar.
- **Citas de un paciente:** servicio compartido `patients/patientAppointments.ts` (misma clave de caché en Diagnósticos, Resumen e Impresión).

## Pendiente
- **Externos:**
  - rotar las credenciales del backend (C-1);
  - rotar la contraseña de QA, que consta en el historial de Git (`etapa2/resultados/verify.cjs` en `f6987fa`).
- **Etapa 6 (con autorización):**
  - `react-router-dom` 7.18.5 o posterior;
  - carga diferida del diálogo de la paleta (−12 kB en el paquete principal);
  - aviso de chunk > 500 kB.
- **Backend:** propuestas B-1 a B-8 de `etapa5/PROPUESTAS_5.6.md`, sin implementar.

## Respaldos
- `respaldos-frontend-web/2026-12-01-pre-etapa5` (estado final de la Etapa 4).
- `respaldos-frontend-web/2026-12-01-post-etapa5` (estado final de la Etapa 5).
- Ambos están fuera del repositorio, con `SHA256SUMS` y sin credenciales.
