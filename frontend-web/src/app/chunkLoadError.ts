/** Fallo al descargar un fragmento diferido (sin conexión, despliegue nuevo, servidor caído). */
export function isChunkLoadError(error: unknown): boolean {
  const message = error instanceof Error ? `${error.name} ${error.message}` : String(error)
  return /dynamically imported module|Importing a module script failed|error loading dynamically imported module|Unable to preload CSS|ChunkLoadError|Failed to fetch/i.test(message)
}
