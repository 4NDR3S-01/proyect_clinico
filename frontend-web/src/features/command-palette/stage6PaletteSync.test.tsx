import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { CommandPaletteTrigger } from './CommandPaletteTrigger'
import { loadPalette } from './paletteLoader'

describe('Etapa 6.2 · apertura de la paleta ya precargada', () => {
  it('con el módulo ya cargado, Ctrl + K muestra el diálogo en el mismo render (sin esperar a Suspense)', async () => {
    await loadPalette()
    render(<MemoryRouter><CommandPaletteTrigger modules={[]} role="doctora"/></MemoryRouter>)
    fireEvent.keyDown(document, { key: 'k', ctrlKey: true })
    expect(screen.getByRole('dialog', { name: 'Buscar en el sistema' })).toBeInTheDocument()
    expect(document.activeElement).toBe(screen.getByRole('combobox', { name: 'Buscar pacientes, módulos o acciones' }))
  })
})
