# Sistema de diseño — Frontend web clínico

Guía interna para construir pantallas consistentes en el área administrativa. Versión inicial: Etapa 2 (noviembre 2026).

- **Catálogo visual (solo desarrollo):** `npm run dev` y abre `http://localhost:5173/design-system.html`. No forma parte del build de producción.
- **Fuente de verdad:** `src/styles/tokens.css` (tokens) y `src/styles/components.css` (clases de componente).
- **Componentes React:** `src/components/ui/` y `src/components/states/`.

## 1. Arquitectura del CSS

```
src/index.css
├─ @import "tailwindcss"
├─ @import "./styles/tokens.css"      → variables --ds-* (color, tipografía, espaciado, radios, sombras, movimiento, capas)
├─ @import "./styles/base.css"        → reset de controles, foco visible global, movimiento reducido
├─ @import "./styles/components.css"  → clases admin-* reutilizables (botones, campos, tablas, avisos…)
└─ reglas de layout: barra lateral, dashboard, animaciones de entrada, odontograma
```

Reglas:

1. **Usa tokens, no hexadecimales.** En CSS nuevo: `var(--ds-text-secondary)`, `var(--ds-radius-panel)`. En Tailwind: `bg-[var(--ds-surface-tint)]` solo cuando no exista una clase `admin-*`.
2. **Una clase de componente por concepto.** Antes de crear un estilo nuevo, busca en `components.css`. Si un patrón se repite 3 o más veces, conviértelo en clase o componente.
3. **Las clases `admin-*` no tienen capa (`@layer`) y prevalecen sobre las utilidades de Tailwind.** Usa utilidades solo para el layout (márgenes, grid, ancho), no para recolorear un componente.
4. **Los alias históricos** (`--primary`, `--border`, `--text-secondary`… dentro de `.admin-shell`) apuntan a los tokens `--ds-*`. Siguen funcionando, pero el código nuevo debe usar los nombres `--ds-*`.
5. **Identidad pública:** `/inicio` y `/acceso` mantienen sus hojas propias (`publicHome.css`, `login.css`) y la paleta `clinic-*` del bloque `@theme`. No las mezcles con el área administrativa.

> **Tipografía de controles (resuelto en la Etapa 3).** El reset `button, input, select, textarea { font: inherit; }` vive en `@layer base` (`styles/base.css`), así que las utilidades `text-sm`/`font-semibold` se aplican en botones y campos. Botones: 14 px seminegrita (`--ds-button-font-size`, `--ds-button-font-weight`). En pantallas < 768 px los campos se fuerzan a ≥ 16 px para evitar el zoom de iOS.

## 2. Tokens

| Grupo | Tokens principales | Uso |
|---|---|---|
| Marca | `--ds-brand-50…800`, `--ds-ink-900/950` | Identidad azul. Acción primaria = `--ds-brand-600` (#1269dd) |
| Semánticos | `--ds-surface-{app,page,raised,sunken,tint,glass,inverse}`, `--ds-text-{primary,secondary,meta,placeholder,on-action}`, `--ds-border{,-strong,-action}`, `--ds-action-{primary,primary-hover,danger,danger-hover}` | Consúmelos siempre antes que la escala cruda |
| Estados | `--ds-{danger,success,warning,info}-{50,200,700}`, `--ds-danger-600` | Avisos, etiquetas y acciones destructivas |
| Tipografía | `--ds-font-sans`, `--ds-text-{2xs…2xl,display}`, `--ds-weight-*`, `--ds-leading-*`, `--ds-tracking-*` | Escala: 11 (solo etiquetas en mayúsculas) · 12 · 14 · 16 · 18 · 20 · 24 · título de página fluido. Texto de contenido ≥ 12 px |
| Espaciado | `--ds-space-{1,2,3,4,5,6,8,10,12}` | Escala de 4 px |
| Controles | `--ds-control-{sm,md,lg}` = 36/44/48 px | 44 px es el tamaño táctil por defecto |
| Radios | `--ds-radius-{sm 8, md 10, input 11, lg 14, xl 16, panel 20, dialog 22, pill}` | Botón 8 · campo 11 · tarjeta 20 · modal 22 |
| Sombras | `--ds-shadow-{xs,sm,surface,raised,hover,action,action-hover}` | Discretas, con tinte azul; nunca negras |
| Foco | `--ds-focus-{color,width,offset,halo}` | Contorno sólido de 3 px (WCAG 2.4.7) |
| Movimiento | `--ds-duration-{fast 120, base 200, slow 240}`, `--ds-ease-{standard,out}`, `--ds-lift` (−2 px) | Transiciones de color y sombra; elevación máxima de 2 px |
| Capas | `--ds-z-{sticky,drawer,modal,toast,tooltip}` | 30 · 40 · 50 · 60 · 70 |

`src/styles/tokens.test.ts` comprueba el contraste WCAG AA de los pares texto/fondo y verifica que cada `var(--ds-*)` usado en `components.css` esté definido.

## 3. Componentes

### Botón — `Button` / `buttonClassName`

| Variante | Cuándo | Clase |
|---|---|---|
| `primary` | La acción principal de la vista o del formulario (una por bloque) | `admin-primary` |
| `secondary` | Cancelar, acciones alternativas y paginación | `admin-secondary` |
| `ghost` | Acciones terciarias de poco peso | `admin-ghost` |
| `danger` | Confirmar una acción destructiva **dentro de un diálogo** | `admin-danger` |
| `danger-outline` | Iniciar una acción destructiva desde una lista (eliminar, desactivar) | `admin-danger-outline` |
| — | Opción destructiva dentro de un menú | `admin-danger-ghost` |

Deshabilitado: un único tratamiento para todas las variantes (opacidad 60 % y `cursor: not-allowed`), sin elevación al pasar el puntero.

```tsx
import { Button } from '../../components/ui/Button'
import { buttonClassName } from '../../components/ui/buttonStyles'

<Button type="submit" loading={saving}>Guardar cambios</Button>          // aria-busy + bloqueo de doble envío
<Button variant="secondary" onClick={onCancel}>Cancelar</Button>
<Button variant="danger" onClick={confirmDelete}>Eliminar</Button>
<Button size="sm" variant="ghost">Ver detalle</Button>
<Link className={buttonClassName({ variant: 'secondary' })} to="/agenda">Ir a la agenda</Link>
```

`Button` usa `type="button"` por defecto. Para enviar un formulario, indica `type="submit"`.

### Campos — `FormField`, `admin-input`, `admin-field-*`

```tsx
<FormField id="cedula" label="Cédula" required hint="Sin guiones." error={errors.cedula?.message} {...register('cedula')}/>

// Selector o área de texto: misma clase base
<label className="admin-field-label" htmlFor="estado">Estado
  <select className="admin-input mt-2 w-full" id="estado">…</select>
</label>
```

- Los campos con `aria-invalid="true"` muestran el borde rojo automáticamente. El mensaje de error se asocia con `aria-describedby`.
- Un campo deshabilitado usa el fondo `--ds-surface-sunken`.

### Buscador — `SearchField`

```tsx
<SearchField className="mb-5 w-full sm:max-w-[360px]" id="patient-search" label="Buscar pacientes"
  maxLength={255} placeholder="Nombre, cédula o código" value={search}
  onChange={(event) => { setSearch(event.target.value); setPage(1) }}/>
```
Se usa en Pacientes, Cuentas de pacientes y Configuración. El filtrado o la consulta sigue siendo responsabilidad del módulo.

### Filtros — `admin-filter-bar`

```tsx
<div className="admin-filter-bar">
  <SearchField …/>
  <label className="admin-field-label" htmlFor="mes">Mes<input className="admin-input mt-1 w-full" id="mes" type="month"/></label>
  <div className="admin-filter-actions"><Button variant="secondary">Limpiar</Button><Button>Aplicar</Button></div>
</div>
```

### Tablas — `admin-table`

```tsx
<div className="admin-table-wrap">           {/* desplazamiento horizontal propio en móvil */}
  <table className="admin-table min-w-[520px]">
    <thead><tr><th scope="col">Paciente</th><th className="admin-table-num" scope="col">Importe</th></tr></thead>
    <tbody><tr><td>…</td><td className="admin-table-num">$25,00</td></tr></tbody>
  </table>
</div>
```
Cifras alineadas a la derecha con números tabulares. Los encabezados siempre llevan `scope="col"`.

### Paginación — `Pagination`

```tsx
<Pagination label="Páginas de pacientes" page={meta.current_page} lastPage={meta.last_page}
  hasPrevious={Boolean(meta.prev_page_url)} hasNext={Boolean(meta.next_page_url)}
  onPrevious={() => setPage(meta.current_page - 1)} onNext={() => setPage(meta.current_page + 1)}/>
```
Para listas ya recibidas completas, usa `IncrementalList` ("Mostrar más registros").

### Modal — `AccessibleDialog`

```tsx
{open ? <AccessibleDialog title="Eliminar servicio" titleId="delete-service-title"
  description="Esta acción no se puede deshacer." busy={deleting} compact onClose={() => setOpen(false)}>
  …acciones…
</AccessibleDialog> : null}
```
Incluye foco inicial (`data-dialog-initial` o el primer botón), trampa de foco con Tab y Mayús+Tab, cierre con Escape (salvo si `busy`), bloqueo del desplazamiento y **retorno del foco al control que lo abrió** (nuevo en la Etapa 2). `compact` sirve para confirmaciones. Sin `compact`, en móvil se muestra como hoja inferior.

### Tarjeta — `Card` / `admin-surface admin-card`

```tsx
<Card title="Datos del paciente" titleId="patient-data" description="Actualizado hoy" actions={<Button variant="secondary">Editar</Button>}>…</Card>
```

### Etiquetas de estado — `StatusBadge`

Tonos: `pending`, `ready`, `completed`, `cancelled` y `warning`. Para las citas usa el mapa compartido:

```tsx
import { appointmentStatusLabels, appointmentStatusTones } from '../agenda/appointmentStatus'
<StatusBadge tone={appointmentStatusTones[cita.estado]}>{appointmentStatusLabels[cita.estado]}</StatusBadge>
```
El texto siempre nombra el estado: el color nunca es el único indicador.

### Notificaciones — `Notice`

```tsx
<Notice tone="success">Paciente actualizado correctamente.</Notice>                // role="status"
<Notice tone="error" title="No se guardó">Revisa los campos marcados.</Notice>      // role="alert"
<Notice tone="info" onDismiss={() => setVisible(false)}>…</Notice>
```
La aplicación muestra avisos persistentes junto a la acción que los origina. No se introdujeron notificaciones emergentes temporales (*toasts*) porque desaparecen antes de que todos los usuarios puedan leerlas y cambiarían el comportamiento actual. `admin-success` se conserva como alias del aviso de éxito.

### Tooltip — `Tooltip`

```tsx
<Tooltip content="Vuelve a consultar el servidor">
  <button aria-label="Recargar" className="admin-secondary …" type="button"><RefreshCw aria-hidden="true"/></button>
</Tooltip>
```
Aparece con el puntero y con el foco, permanece mientras se apunta, se cierra con Escape y se asocia mediante `aria-describedby` (WCAG 1.4.13). **No sustituye** al `aria-label` de un botón de solo icono ni debe contener información imprescindible.

### Estados vacíos, de error y de carga

```tsx
<EmptyState icon={UsersRound} title="Sin pacientes" description="Registra el primero para comenzar." action={<Button>Registrar paciente</Button>}/>
<ErrorState description={message} onRetry={refetch}/>
<LoadingState/>                              // texto + indicador giratorio, role="status"
<LoadingState label="Cargando agenda…" rows={4}/>   // skeleton; el texto queda para lectores de pantalla
<Skeleton width="60%" height="1.5rem"/>
```

## 4. Layout administrativo (Etapa 3)

| Pieza | Patrón | Reglas |
|---|---|---|
| Menú lateral | `admin-sidebar` → marca, `admin-sidebar-scroll` con grupos (`admin-nav-group` + `role="group"`), pie con `admin-sidebar-toggle` | Grupos: General · Atención clínica · Gestión · Administración. Se ocultan los grupos sin módulos permitidos. Activo: fondo azul translúcido + barra cian de 3 px + icono cian. Contraído (72 px): solo iconos, nombre por `aria-label`/`title`, grupos separados por línea y nombrados para lectores de pantalla; se expande al pasar el puntero o enfocar |
| Encabezado | `admin-header` (sticky, 64–68 px) → `admin-header-context` (sección + título) · `admin-header-date` · `admin-profile-trigger` | El título del módulo vive en el encabezado; la página conserva su `h1`. No repetir la miga «Clínica / Portal» ni el rol si coincide con el nombre |
| Menú de perfil | `admin-profile-menu` (`role="menu"`), `admin-profile-item` | Flechas ↑/↓, Escape devuelve el foco al disparador; la acción destructiva usa `admin-danger-ghost` y va separada |
| Tablet y móvil | < 1024 px: botón `admin-header-menu` abre el cajón (`role="dialog"`) con el mismo menú agrupado | Trampa de foco, Escape y cierre al navegar |
| Dashboard | Intro → `dashboard-metrics` (auto-fit ≥ 15 rem) → `dashboard-content` (principal + lateral de 300–380 px; una columna < 1280 px) | Solo datos de la API. Indicadores: icono + periodo + etiqueta + valor tabular + detalle. Agenda con hora inicio/fin y cita «Próxima». Actividades recientes (5 últimas del mes) |

> Las clases de layout no tienen capa: no combines `admin-header-menu` u otras con utilidades de visibilidad (`lg:hidden`); la visibilidad responsive se define en el propio CSS.

## 5. Criterios de diseño

### Jerarquía visual
- Cada página tiene un único `h1` (`admin-page-title`), con un *kicker* opcional y una descripción (`admin-body`).
- Cada bloque es una tarjeta con su título (`admin-card-title`, 18 px).
- Una sola acción `primary` por bloque. Las demás son `secondary` o `ghost`.

### Responsive
- Puntos de corte de Tailwind: `sm` 640 · `md` 768 · `lg` 1024 · `xl` 1280. Diseña primero para 375 px y verifica 375 · 768 · 1280 · 1440 · 1920.
- Margen lateral mínimo de 16 px y **sin desplazamiento horizontal de la página**. Las tablas anchas se desplazan dentro de `admin-table-wrap`.
- Usa `container queries` cuando el diseño dependa del panel y no de la ventana, como en el odontograma.
- Objetivos táctiles de 44 px como mínimo (`--ds-control-md`), nunca menos de 24 px (WCAG 2.5.8).

### Accesibilidad
- Contraste: texto ≥ 4,5:1 y foco o bordes de control ≥ 3:1 (comprobado en `tokens.test.ts`).
- Todo campo tiene una etiqueta visible. Los errores se asocian con `aria-describedby` y el campo se marca con `aria-invalid`.
- Errores con `role="alert"`; confirmaciones y cargas con `role="status"`.
- Los iconos decorativos llevan `aria-hidden="true"` y los botones de solo icono, `aria-label`.

### Teclado
- Orden de tabulación igual al orden visual. No uses `tabIndex` positivo.
- Foco visible global: contorno sólido de 3 px (`--ds-focus-*`). Nunca uses `outline: none` sin una alternativa.
- Los modales atrapan el foco, se cierran con Escape y devuelven el foco al disparador. Los tooltips se cierran con Escape.

### Animación
- Duraciones de 120 a 240 ms. Se animan solo `opacity`, `transform`, color y sombra.
- Elevación máxima de 2 px en hover (`--ds-lift`). Sin rebotes, parpadeos ni bucles decorativos nuevos.
- `prefers-reduced-motion: reduce` desactiva entradas, desplazamientos, el brillo del skeleton y las transiciones. El indicador giratorio se ralentiza, pero se mantiene porque comunica estado.

### Qué evitar
Degradados nuevos (los existentes en la barra lateral y las cabeceras oscuras se revisarán en etapas posteriores), sombras oscuras, más de un color de acento por bloque, texto gris por debajo de `--ds-text-meta`, estilos en línea con hexadecimales y componentes duplicados.

## 6. Añadir o modificar un componente

1. Comprueba que no exista ya (en este documento, en `components/ui` y en `components.css`).
2. Define los estilos con tokens en `components.css`, en la sección correspondiente.
3. Crea el componente en `components/ui/` con sus props tipadas y la accesibilidad incluida.
4. Añade pruebas en `designSystem.test.tsx`: roles, nombre accesible, teclado y estados.
5. Añade un ejemplo en `src/design-system/DesignSystemPage.tsx` y en este documento.
