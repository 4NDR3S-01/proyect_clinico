import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { CommandPaletteTrigger } from './CommandPaletteTrigger'

// Simula que el fragmento diferido del diálogo no se puede descargar (p. ej., sin conexión).
// Ojo: enfocar el disparador ya lanza la precarga; la prueba abre con Ctrl + K desde otro control para que la única
// importación sea la del diálogo.
vi.mock('./CommandPalette', () => { throw new TypeError('Failed to fetch dynamically imported module') })

describe('Etapa 6.2 · diálogo de la paleta en un fragmento diferido', () => {
  it('si el fragmento no se descarga, informa en un diálogo accesible, no derriba la aplicación y devuelve el foco', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    render(<MemoryRouter><main><h1>Agenda</h1><button type="button">Otro control</button><CommandPaletteTrigger modules={[]} role="doctora"/></main></MemoryRouter>)
    const opener = screen.getByRole('button', { name: 'Otro control' })
    opener.focus()
    fireEvent.keyDown(document, { key: 'k', ctrlKey: true })
    const dialog = await screen.findByRole('dialog', { name: 'Buscar en el sistema' })
    expect(dialog).toHaveTextContent('No fue posible abrir el buscador. Comprueba la conexión y vuelve a cargar la página.')
    expect(screen.getByRole('heading', { name: 'Agenda' })).toBeInTheDocument()
    fireEvent.keyDown(document, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(document.activeElement).toBe(opener)
    expect(screen.getByRole('button', { name: 'Buscar en el sistema' })).toBeEnabled()
  })

  it('el disparador no importa el diálogo de forma estática y sus estilos están separados de los del diálogo', () => {
    const trigger = readFileSync(resolve('src/features/command-palette/CommandPaletteTrigger.tsx'), 'utf8')
    expect(trigger).not.toMatch(/^import [^'\n]*\{[^}]*\bCommandPalette\b[^}]*\} from '\.\/CommandPalette'/m)
    expect(trigger).toMatch(/from '\.\/paletteLoader'/)
    expect(readFileSync(resolve('src/features/command-palette/paletteLoader.ts'), 'utf8')).toMatch(/import\('\.\/CommandPalette'\)/)
    const layout = readFileSync(resolve('src/layouts/AppLayout.tsx'), 'utf8')
    expect(layout).toMatch(/from '\.\.\/features\/command-palette\/CommandPaletteTrigger'/)
    expect(readFileSync(resolve('src/features/command-palette/commandPalette.css'), 'utf8')).not.toMatch(/\.command-trigger/)
    const triggerCss = readFileSync(resolve('src/features/command-palette/commandPaletteTrigger.css'), 'utf8')
    const selectors = [...triggerCss.matchAll(/(^|[\s,{}])\.([a-z][\w-]*)/g)].map((match) => match[2])
    expect(selectors.length).toBeGreaterThan(0)
    expect(selectors.filter((name) => !name.startsWith('command-trigger'))).toEqual([])
  })
})
