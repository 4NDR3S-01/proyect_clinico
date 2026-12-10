import { keepPreviousData, QueryClient, useQuery, type QueryKey } from '@tanstack/react-query'
import { isAxiosError } from 'axios'

// Clinical responses stay in memory only. A new session always gets a new key space.
let sessionGeneration = 0
let sessionIdentity = 'guest'

export const clinicalQueryClient = new QueryClient({
  defaultOptions: {
    queries: {
      gcTime: 60_000,
      refetchOnWindowFocus: false,
      retry: false,
      staleTime: 20_000,
    },
    // Las escrituras nunca se repiten automáticamente: podrían duplicar registros.
    mutations: { retry: false },
  },
})

function scopedKey(key: QueryKey): QueryKey {
  return ['clinical', sessionGeneration, sessionIdentity, ...key]
}

// refetchInterval: sondeo moderado (TanStack lo suspende con la pestaña oculta); refetchOnWindowFocus: al volver a la ventana.
export function useClinicalQuery<T>(key: QueryKey, read: (signal: AbortSignal) => Promise<T>, options?: { enabled?: boolean; staleTime?: number; refetchInterval?: number | false; refetchOnWindowFocus?: boolean; keepPrevious?: boolean }) {
  const query = useQuery<T, Error>({
    queryKey: scopedKey(key),
    queryFn: async ({ signal }) => {
      // StrictMode can unmount the first observer in the same turn. Avoid starting that HTTP request.
      await Promise.resolve()
      signal.throwIfAborted()
      return read(signal)
    },
    ...(options?.enabled !== undefined ? { enabled: options.enabled } : {}),
    ...(options?.staleTime !== undefined ? { staleTime: options.staleTime } : {}),
    ...(options?.refetchInterval !== undefined ? { refetchInterval: options.refetchInterval, refetchIntervalInBackground: false } : {}),
    ...(options?.refetchOnWindowFocus !== undefined ? { refetchOnWindowFocus: options.refetchOnWindowFocus } : {}),
    // Listas paginadas: conserva la página anterior mientras llega la siguiente (sin parpadeo de carga).
    ...(options?.keepPrevious ? { placeholderData: keepPreviousData } : {}),
  }, clinicalQueryClient)
  const accessRevoked = isAxiosError(query.error) && [401, 403].includes(query.error.response?.status ?? 0)
  // TanStack can retain previous data after a failed refetch; never expose it after 401/403.
  return { ...query, data: accessRevoked ? undefined : query.data }
}

export function invalidateClinicalQueries(key: QueryKey): Promise<void> {
  return clinicalQueryClient.invalidateQueries({ queryKey: scopedKey(key) })
}

export function markClinicalQueriesStale(key: QueryKey): Promise<void> {
  return clinicalQueryClient.invalidateQueries({ queryKey: scopedKey(key), refetchType: 'none' })
}

export function removeClinicalQueries(key: QueryKey): void {
  clinicalQueryClient.removeQueries({ queryKey: scopedKey(key) })
}

export function clearClinicalQueries(): void {
  sessionGeneration++
  sessionIdentity = 'guest'
  clinicalQueryClient.clear()
}

export function beginClinicalSession(user: { id: string; role: string }): void {
  clearClinicalQueries()
  sessionIdentity = `${user.role}:${user.id}`
}
