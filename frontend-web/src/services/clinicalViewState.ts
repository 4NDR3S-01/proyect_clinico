import { useEffect, useState, type Dispatch, type SetStateAction } from 'react'

// Navigation context is kept in memory for this session, never in URLs or browser storage.
const viewState = new Map<string, unknown>()
const listeners = new Map<string, Set<(value: unknown) => void>>()

export function useClinicalViewState<T>(key: string, initial: () => T): [T, Dispatch<SetStateAction<T>>] {
  const [value, setValue] = useState<T>(() => viewState.has(key) ? viewState.get(key) as T : initial())
  useEffect(() => { viewState.set(key, value) }, [key, value])
  useEffect(() => {
    const listener = (next: unknown) => setValue(next as T)
    const set = listeners.get(key) ?? new Set()
    set.add(listener)
    listeners.set(key, set)
    return () => { set.delete(listener) }
  }, [key])
  return [value, setValue]
}

/** Fija un contexto de vista desde fuera de la pantalla (p. ej., la paleta de comandos). Solo en memoria. */
export function setClinicalViewState<T>(key: string, value: T): void {
  viewState.set(key, value)
  for (const listener of listeners.get(key) ?? []) listener(value)
}

/** Lee y elimina un valor de un solo uso (p. ej., el paciente con el que abrir un formulario). */
export function takeClinicalViewState<T>(key: string): T | undefined {
  const value = viewState.get(key) as T | undefined
  viewState.delete(key)
  return value
}

export function clearClinicalViewState(): void {
  viewState.clear()
}
