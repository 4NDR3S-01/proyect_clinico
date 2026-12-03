/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AppRouter } from '../app/AppRouter'
import { AuthProvider } from '../features/auth/AuthProvider'
import * as authService from '../features/auth/authService'
import { setAccessToken } from '../features/auth/authStorage'
import type { AuthUser } from '../features/auth/authService'

vi.mock('../features/auth/authService', () => ({ login: vi.fn(), getCurrentUser: vi.fn(), logout: vi.fn() }))

const staff = (role: AuthUser['role'], name: string): AuthUser => ({ id: `${role}-1`, name, username: role, email: `${role}@clinica.test`, role, paciente_id: null, activo: true, foto_perfil_url: null })

async function renderAt(user: AuthUser, path = '/') {
  setAccessToken('token-existente')
  vi.mocked(authService.getCurrentUser).mockResolvedValue(user)
  render(<MemoryRouter initialEntries={[path]}><AuthProvider><AppRouter/></AuthProvider></MemoryRouter>)
  return screen.findByRole('navigation', { name: 'Navegación principal' })
}

beforeEach(() => {
  sessionStorage.clear()
  vi.resetAllMocks()
})

describe('navegación agrupada (Etapa 3)', () => {
  it('groups the doctor modules by task without changing routes', async () => {
    const nav = await renderAt(staff('doctora', 'María López'))
    const groups = within(nav).getAllByRole('group').map((group) => [group.getAttribute('aria-labelledby') && document.getElementById(group.getAttribute('aria-labelledby')!)?.textContent, within(group).getAllByRole('link').map((link) => link.textContent)])
    expect(groups).toEqual([
      ['General', ['Dashboard']],
      ['Atención clínica', ['Agenda', 'Citas médicas', 'Pacientes', 'Actividades']],
      ['Gestión', ['Caja', 'Mis servicios', 'Reportes']],
      ['Administración', ['Usuarios', 'Configuración']],
    ])
    expect(within(nav).getByRole('link', { name: 'Citas médicas' })).toHaveAttribute('href', '/citas-medicas')
  })

  it('hides empty groups and restricted modules for the assistant', async () => {
    const nav = await renderAt(staff('asistente', 'Ana Asistente'))
    expect(within(nav).getAllByRole('group').map((group) => group.getAttribute('aria-labelledby') && document.getElementById(group.getAttribute('aria-labelledby')!)?.textContent)).toEqual(['General', 'Atención clínica'])
    // Etapa 7.1 · backend 3a383c2: la asistente accede a Agenda y Citas médicas; Caja, Reportes y Configuración siguen ocultos.
    expect(within(nav).getAllByRole('link').map((link) => link.textContent)).toEqual(['Dashboard', 'Agenda', 'Citas médicas', 'Pacientes', 'Actividades'])
  })

  it('keeps group names for assistive technology when the sidebar is collapsed', async () => {
    const nav = await renderAt(staff('doctora', 'María López'))
    fireEvent.click(screen.getByRole('button', { name: 'Contraer menú lateral' }))
    expect(within(nav).getByRole('group', { name: 'Gestión' })).toBeInTheDocument()
    expect(within(nav).getByRole('link', { name: 'Caja' })).toBeInTheDocument()
  })
})

describe('encabezado (Etapa 3)', () => {
  it('shows the section and the module title of the current route', async () => {
    await renderAt(staff('doctora', 'María López'), '/caja')
    const banner = screen.getByRole('banner')
    expect(within(banner).getByText('Gestión')).toBeInTheDocument()
    expect(within(banner).getByText('Caja')).toBeInTheDocument()
    expect(within(banner).queryByText('Clínica Dental / Portal clínico')).not.toBeInTheDocument()
  })

  it('does not repeat the role when the account name is the role itself', async () => {
    await renderAt(staff('doctora', 'Doctora'))
    expect(within(screen.getByRole('banner')).getAllByText('Doctora')).toHaveLength(1)
    expect(screen.getByRole('button', { name: /abrir menú de perfil/i })).toHaveAccessibleName(/Doctora/)
  })
})

describe('tipografía global (Etapa 3)', () => {
  const base = readFileSync(resolve('src/styles/base.css'), 'utf8')
  const tokens = readFileSync(resolve('src/styles/tokens.css'), 'utf8')

  it('keeps the control font reset inside @layer base so Tailwind text utilities apply', () => {
    expect(base).toMatch(/@layer base \{\s*button, input, select, textarea \{ font: inherit; \}\s*\}/)
    expect(base.replace(/@layer base \{[^}]*\}\s*\}/, '')).not.toMatch(/^button, input, select, textarea \{ font: inherit; \}/m)
  })

  it('keeps mobile inputs at 16 px or more and buttons at 14 px semibold', () => {
    expect(base).toMatch(/@media \(max-width: 767px\) \{[^}]*font-size: max\(16px, 1em\)/)
    expect(tokens).toContain('--ds-button-font-size: var(--ds-text-sm);')
    expect(tokens).toContain('--ds-button-font-weight: var(--ds-weight-semibold);')
  })
})
