// Etapa 7.1 · respuestas paginadas de Laravel para las pruebas (contrato del backend 3a383c2).
type Priced = { precio: string | number }

export function laravelPage<T>(data: T[], extra: Partial<{ current_page: number; last_page: number; per_page: number; total: number; next_page_url: string | null; prev_page_url: string | null }> = {}) {
  return { data, current_page: 1, last_page: 1, per_page: 20, total: data.length, next_page_url: null, prev_page_url: null, ...extra }
}

/** Página de GET /actividades: `total_precio` es la suma del filtro completo (por defecto, la de los registros dados). */
export function activityPage<T extends Priced>(data: T[], extra: Parameters<typeof laravelPage>[1] & { total_precio?: string } = {}) {
  const { total_precio, ...page } = extra
  return { ...laravelPage(data, page), total_precio: total_precio ?? data.reduce((sum, record) => sum + Number(record.precio), 0).toFixed(2) }
}

/** Resultado de recorrer todas las páginas (`getAllActivities`). */
export function collectedActivities<T extends Priced>(items: T[], extra: { total?: number; complete?: boolean } = {}) {
  return { items, total: extra.total ?? items.length, complete: extra.complete ?? true, total_precio: items.reduce((sum, record) => sum + Number(record.precio), 0).toFixed(2) }
}
