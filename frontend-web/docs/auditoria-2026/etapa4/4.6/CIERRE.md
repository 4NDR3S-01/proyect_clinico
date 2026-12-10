# Cierre — Etapa 4.6: Servicios, Usuarios y Configuración

Fecha: 01-12-2026 · Rama `frontend-web` · HEAD `f6987fa` · Sin commits ni push · Autorizada en el Bloque B

| Validación | Resultado |
|---|---|
| Vitest (módulos de la etapa) | Catálogo 9/9, Usuarios 38/38, Auditoría 13/13 (pruebas existentes **sin cambios**) y **9 nuevas** en `stage46Admin.test.tsx`. El total del bloque está en el cierre de la 4.7 |
| `tsc -b` · oxlint | 0 errores · 0 avisos |
| E2E real `npm run e2e:administracion` | **50/50** en dos ejecuciones (`resultados/administracion-*.json`), código de salida 0 |
| Axe + desbordamiento | Servicios, Usuarios y Configuración en 375, 768, 1024, 1280, 1440 y 1920 px, más el diálogo de servicio y la vista de auditoría a 375 y 1440: **0 violaciones y sin scroll horizontal** |

## 1. Inspección inicial

- **Contratos (backend aislado, solo lectura):**
  - **Categorías:** crear, editar, activar y desactivar (`nombre` único). El frontend no ofrece eliminarlas porque ese borrado no es fiable.
  - **Servicios:** CRUD con activar y desactivar. Validación: `categoria_id` uuid; `nombre` ≤ 255; `descripcion` obligatoria; `imagen` ≤ 500; `precio` numérico ≥ 0; `duracion_minutos` entero ≥ 1. Devuelve 409 si la categoría está inactiva.
  - **Asistentes:** listar, crear, activar y desactivar, cambiar la contraseña (mínimo 8) y eliminar.
  - **Auditoría:** acciones y sesiones por fecha, **sin límite**; cambios con un máximo de 200 en el servidor.
  - Todo es exclusivo de la doctora.
- **Antes** (`capturas/antes/`):
  - Servicios mostraba los dos formularios de alta siempre abiertos, ocupando la mayor parte de la pantalla, y la lista quedaba al final, sin buscador ni filtros.
  - Usuarios eran tarjetas sueltas, sin resumen ni distinción de rol.
  - Configuración estaba correcta, pero los registros de auditoría eran texto plano sin búsqueda.

## 2. Cambios

### Servicios (`CatalogPage.tsx`, `catalog.css`)
- **Resumen:** servicios, activos y categorías activas.
- **Diseño en dos columnas:** servicios en tarjetas y categorías en un panel lateral fijo; en móvil, apilado.
- **Tarjetas de servicio:**
  - nombre, categoría, estado («Activo» o «Inactivo», en texto además del color) y descripción limitada a 3 líneas;
  - **precio en USD** o «Sin precio», y **duración** o «Sin duración»;
  - acciones Editar, Activar o Desactivar y Eliminar.
- **Buscador** (nombre, descripción o categoría, sin tildes), **filtro por categoría** y **estado**, que operan sobre la lista completa recibida, con recuento y «Limpiar filtros».
- **Alta y edición en un diálogo**, con validación alineada con el backend:
  - errores junto al campo, `aria-invalid` y foco en el primer error;
  - campos de solo lectura mientras se guarda y **un solo envío**;
  - **protección de cambios sin guardar** (Escape o Cancelar piden confirmación);
  - se conserva la categoría inactiva del servicio que se edita;
  - el error del servidor se muestra dentro del diálogo.
- **Eliminación** con el `ConfirmDialog` compartido (foco en «Cancelar»; cancelar no elimina).
- Categorías: el formulario sigue visible (lo exigen las pruebas originales) y cada categoría muestra cuántos servicios usa.
- Avisos con `Notice` que se pueden cerrar. «Nuevo servicio» queda deshabilitado, con explicación, si no hay categorías activas.

### Usuarios (`UsersPage.tsx`, `users.css`)
- **Resumen** por estado (asistentes, activas, inactivas).
- **Tabla de personas** a partir de 1100 px (persona, usuario y correo, rol, estado y acciones) y tarjetas en pantallas menores.
- **Rol** («Asistente», con icono) y **estado** («Activa» o «Inactiva», con punto y texto) diferenciados sin depender solo del color; las filas inactivas se atenúan.
- Acciones con iconos y los mismos nombres accesibles.
- Sección «Cuentas del portal de pacientes» con contexto; se sigue cargando solo al abrirla.
- Avisos que se pueden cerrar. **Sin cambios** en flujos, bloqueos de concurrencia, confirmaciones ni mensajes que verifican las 38 pruebas existentes.

### Configuración y auditoría (`SystemActivityPage.tsx`, `audit.css`)
- Se conservan las tres funciones reales (actividad, sesiones e historial de cambios); no se añadió ninguna opción sin comportamiento.
- **Buscador** (usuario, módulo, acción y detalle) y **filtro por módulo**, sobre la lista completa de la consulta: no hacen nuevas peticiones y muestran un recuento.
- «Quitar fecha» y una etiqueta del alcance («Registros del dd/mm/aaaa» o «Registros más recientes»).
- Filas con la **hora destacada**, la insignia de rol, la fecha completa, el detalle diferenciado e icono de entrada o salida en las sesiones.
- Selector «Acciones / Sesiones» segmentado y aviso de éxito que se puede cerrar.

## 3. Pruebas

**Nuevas** (`src/features/stage46Admin.test.tsx`, 9 pruebas):
- resumen y filtros del catálogo sin nuevas peticiones;
- validación del diálogo y contrato exacto con un solo envío, foco devuelto al disparador;
- protección de cambios sin guardar con categoría inactiva;
- eliminación con el diálogo compartido;
- resumen, rol y estado de los usuarios, con un aviso que se puede cerrar;
- búsqueda, filtro por módulo y «Quitar fecha» en la auditoría;
- aislamiento de `catalog.css`, `users.css` y `audit.css`.

**Defecto corregido durante la etapa:** al terminar un guardado, el foco no podía volver a «Nuevo servicio» ni a «Editar» porque esos botones se deshabilitaban mientras duraba. Ahora la protección contra duplicados está en la lógica (`pending`) y el botón usa `aria-disabled`.

**E2E `e2e/administracion.e2e.cjs` (50 comprobaciones, datos ficticios):**
- **Servicios:**
  - categoría con doble clic → 1 fila;
  - validación local sin enviar;
  - servicio con doble clic → 1 fila, con el precio 35.50 y la duración 45 exactos en la base, y foco devuelto;
  - Escape con cambios pide confirmación;
  - la edición y la desactivación persisten tras recargar;
  - cancelar la eliminación no borra y confirmarla sí;
  - la categoría ficticia queda desactivada al final.
- **Usuarios:**
  - cuenta ficticia con doble clic → 1 fila;
  - **verificación de la contraseña:** el backend exige verificar el correo antes del primer acceso y el correo está neutralizado en la copia. Se comprueba que la contraseña correcta obtiene «requiere verificación» y la incorrecta, «rechazada». Tras el cambio, la nueva es la válida y la anterior se rechaza;
  - la cuenta desactivada no obtiene acceso;
  - el estado persiste tras recargar;
  - la página no contiene contraseñas ni tokens;
  - la cuenta se elimina al final.
  - Las contraseñas se generan en memoria en cada ejecución y no se imprimen ni se guardan.
- **Auditoría:** las acciones de la ejecución aparecen y se filtran localmente; las sesiones son visibles.
- **Asistente:**
  - `/servicios`, `/usuarios` y `/configuracion` por URL no muestran el módulo;
  - el backend responde **403** al crear una categoría, al listar asistentes y al consultar la auditoría.
- Axe en 6 anchos, más los diálogos y la auditoría a 375 y 1440. Sin errores JS, sin 5xx y sin diálogos nativos.

Ajustes del propio guion: `psql` recibe la consulta por la línea de órdenes de Windows y no admite tildes, así que los nombres ficticios van sin tildes. La primera ejecución dejó una categoría ficticia activa, que se desactivó después por la API.

## 4. Limitaciones y dependencias del backend

1. Las categorías no se pueden eliminar desde el frontend (decisión previa por un borrado no fiable). Las ficticias quedan desactivadas en la base desechable.
2. El primer acceso de una asistente requiere la verificación de correo. Con Brevo neutralizado en el entorno aislado, no se puede probar un inicio de sesión completo de una cuenta nueva; el cambio de contraseña se verifica por la respuesta del backend.
3. La auditoría filtra por fecha en el servidor, y por texto y módulo en el cliente sobre la respuesta completa. El historial de cambios conserva su límite de 200 en el servidor (se indica en su sección).
4. `imagen` es un texto de referencia sin subida de archivos en el contrato; se presenta como tal.

## 5. Capturas

`capturas/antes/` y `capturas/despues/` (Servicios, Usuarios y Configuración a 1440 y 375). Las imágenes quedan fuera de Git por `.gitignore`.

Siguiente: Etapa 4.7 (autorizada en el mismo bloque).

## 6. Ronda de cierre (01-12-2026, tarde)

- **Rendimiento corregido:** con 120 servicios, la prueba original de «Mostrar más» tardaba 766 ms (455 ms con la versión anterior) y llegó a superar una vez el límite de 5 s con la suite en paralelo. Cambios:
  - la tarjeta de servicio pasa a ser un componente memoizado con manejadores estables (referencia actualizada en un efecto, sin leer refs durante el render);
  - se quitan los tres iconos decorativos de las acciones (los textos se conservan).

  Ahora tarda 585 ms y la suite completa pasa **3 veces seguidas** (639/639). La prueba original no se modificó.
- E2E `administracion` **50/50** en dos ejecuciones, sin fallos transitorios.

## 7. Vigencia tras la ronda final de la 4.5 (01-12-2026)

- La ronda final de la 4.5 (11:36–11:38) solo modificó archivos de Reportes (`ReportsPage.tsx`, `reportCoverage.ts`, `reports.css`, su prueba y `e2e/caja-reportes.e2e.cjs`).
- La última edición de esta etapa (`CatalogPage.tsx`, 11:13) es anterior a las dos ejecuciones de `e2e:administracion` (11:23), así que el **50/50 ×2 sigue siendo válido** y no se repitió.
- Las 9 pruebas de `stage46Admin.test.tsx` y las de Catálogo, Usuarios y Auditoría pasan dentro de la suite final **642/642** (×2, `../verificacion-cierre-bloque-b/ronda-final/`).
- La regresión general final (**36/36**, posterior a la ronda) vuelve a cubrir Servicios, Usuarios y Configuración a 375 y 1440 px.

**Etapa 4.6 cerrada.**
