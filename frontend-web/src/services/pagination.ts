import { z } from 'zod'

/** Página de Laravel (`LengthAwarePaginator`): los campos que usa el frontend; el resto se ignora. */
export function paginatedSchema<T extends z.ZodType>(item: T) {
  return z.object({
    data: z.array(item),
    current_page: z.number().int().positive(),
    last_page: z.number().int().positive(),
    per_page: z.number().int().positive(),
    total: z.number().int().nonnegative(),
    next_page_url: z.string().nullable(),
    prev_page_url: z.string().nullable(),
  })
}

export type Page<T> = { data: T[]; current_page: number; last_page: number; per_page: number; total: number; next_page_url: string | null; prev_page_url: string | null }

/** Máximo de `per_page` que admite el backend (`Controller::porPagina`). */
export const MAX_PER_PAGE = 100

/** Resultado de recorrer varias páginas: `complete` es falso si quedaron registros sin descargar. */
export type CollectedPages<T> = { items: T[]; total: number; complete: boolean }

/**
 * Recorre las páginas de un listado de forma controlada (secuencial, con tope de páginas y cancelable).
 * Nunca presenta como completo un resultado parcial: si se alcanza el tope, `complete` es falso.
 */
export async function collectPages<T>(fetchPage: (page: number, signal?: AbortSignal) => Promise<Page<T>>, { maxPages = 10, signal }: { maxPages?: number; signal?: AbortSignal } = {}): Promise<CollectedPages<T>> {
  const items: T[] = []
  let page = 1
  let current: Page<T>
  do {
    signal?.throwIfAborted()
    current = await fetchPage(page, signal)
    items.push(...current.data)
    page += 1
  } while (current.current_page < current.last_page && page <= maxPages)
  return { items, total: current.total, complete: current.current_page >= current.last_page && items.length >= current.total }
}
