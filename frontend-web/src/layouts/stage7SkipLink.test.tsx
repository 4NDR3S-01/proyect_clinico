import { fireEvent, render, screen } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { AuthContext } from '../features/auth/authContext'
import { AppLayout } from './AppLayout'

function renderLayout() {
  render(<MemoryRouter><AuthContext.Provider value={{ status: 'authenticated', user: { id: 'staff', name: 'Personal', username: 'staff', role: 'doctora', paciente_id: null, activo: true }, sessionError: null, login: async () => {}, logout: async () => {} }}>
    <Routes><Route element={<AppLayout/>}><Route element={<h1>Agenda</h1>} index/></Route></Routes>
  </AuthContext.Provider></MemoryRouter>)
}

describe('Etapa 7 · enlace de salto al contenido (WCAG 2.4.1)', () => {
  it('es el primer elemento enfocable y lleva el foco al contenido principal sin navegar', () => {
    renderLayout()
    const skip = screen.getByRole('link', { name: 'Saltar al contenido' })
    const focusable = document.querySelectorAll('a[href], button:not(:disabled), input, select, textarea, [tabindex]:not([tabindex="-1"])')
    expect(focusable[0]).toBe(skip)
    const main = screen.getByRole('main')
    expect(main).toHaveAttribute('id', 'contenido-principal')
    expect(main).toHaveAttribute('tabindex', '-1')
    const notPrevented = fireEvent.click(skip)
    expect(notPrevented).toBe(false)
    expect(document.activeElement).toBe(main)
    expect(screen.getByRole('heading', { name: 'Agenda' })).toBeInTheDocument()
  })

  it('queda oculto fuera de la pantalla hasta recibir el foco', () => {
    const css = readFileSync(resolve('src/styles/components.css'), 'utf8')
    expect(css).toMatch(/\.admin-skip-link \{[^}]*transform: translateY\(-160%\)/)
    expect(css).toMatch(/\.admin-skip-link:focus \{[^}]*transform: none/)
  })
})
