import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthProvider } from '../features/auth/AuthProvider'
import * as authService from '../features/auth/authService'
import { setAccessToken } from '../features/auth/authStorage'
import { AppRouter } from './AppRouter'
import { prefetchRoute, routeModules, routeModulesFor } from './routeModules'

vi.mock('../features/auth/authService', () => ({ login: vi.fn(), getCurrentUser: vi.fn(), logout: vi.fn() }))

type IdleWindow = Window & { requestIdleCallback?: Window['requestIdleCallback'] }
const idle = window as IdleWindow
const originalIdle = idle.requestIdleCallback
const neverResolves = () => new Promise<never>(() => undefined)

beforeEach(() => { sessionStorage.clear(); vi.resetAllMocks() })
afterEach(() => { vi.restoreAllMocks(); if (originalIdle) idle.requestIdleCallback = originalIdle; else Reflect.deleteProperty(window, 'requestIdleCallback') })

/** requestIdleCallback síncrono para observar la precarga sin temporizadores. */
function runIdleImmediately() {
  idle.requestIdleCallback = ((callback: IdleRequestCallback) => { callback({ didTimeout: false, timeRemaining: () => 50 }); return 1 }) as Window['requestIdleCallback']
}

describe('Etapa 6.2 · precarga del código de la ruta de destino', () => {
  it('relaciona cada ruta interna con sus fragmentos y no precarga rutas públicas, externas ni desconocidas', () => {
    expect(routeModulesFor('/')).toEqual(['dashboard'])
    expect(routeModulesFor('/agenda?vista=semana#hoy')).toEqual(['agenda'])
    expect(routeModulesFor('/citas-medicas')).toEqual(['medicalAppointments'])
    expect(routeModulesFor('/configuracion')).toEqual(['systemActivity'])
    expect(routeModulesFor('/pacientes')).toEqual(['patients'])
    expect(routeModulesFor('/pacientes/p-1')).toEqual(['patientWorkspace', 'clinicalHistory'])
    expect(routeModulesFor('/pacientes/p-1/resumen')).toEqual(['patientWorkspace', 'patientSummary'])
    expect(routeModulesFor('/pacientes/p-1/odontograma')).toEqual(['patientWorkspace', 'patientDiagnosis'])
    expect(routeModulesFor('/pacientes/p-1/radiografias')).toEqual(['patientWorkspace', 'patientEvidence'])
    for (const path of ['/acceso', '/inicio', '/recuperar-contrasena', '/desconocida', '//externo.example/agenda', 'https://externo.example/', 'agenda']) expect(routeModulesFor(path)).toEqual([])
  })

  it('sin requestIdleCallback no hace nada, y con él solo descarga el código de la ruta (sin datos)', () => {
    Reflect.deleteProperty(window, 'requestIdleCallback')
    const agenda = vi.spyOn(routeModules, 'agenda').mockImplementation(neverResolves)
    prefetchRoute('/agenda')
    expect(agenda).not.toHaveBeenCalled()
    runIdleImmediately()
    prefetchRoute('/agenda')
    expect(agenda).toHaveBeenCalledTimes(1)
    expect(vi.mocked(authService.getCurrentUser)).not.toHaveBeenCalled()
  })

  it('un fallo de red en la precarga no tiene efecto (la ruta lo reintentará al mostrarse)', async () => {
    runIdleImmediately()
    const cash = vi.spyOn(routeModules, 'cash').mockRejectedValue(new TypeError('Failed to fetch dynamically imported module'))
    expect(() => prefetchRoute('/caja')).not.toThrow()
    await waitFor(() => expect(cash).toHaveBeenCalledTimes(1))
  })

  // Medido en la Etapa 6.1: durante la verificación de una sesión guardada, /user domina el camino crítico y precargar
  // no aportó mejora; se descartó. Esta prueba documenta la decisión (y que nada protegido se muestra antes de tiempo).
  it('con una sesión guardada no precarga ni muestra contenido protegido mientras verifica la sesión', async () => {
    runIdleImmediately()
    setAccessToken('token-guardado')
    vi.mocked(authService.getCurrentUser).mockReturnValue(neverResolves())
    const agenda = vi.spyOn(routeModules, 'agenda').mockImplementation(neverResolves)
    render(<MemoryRouter initialEntries={['/agenda']}><AuthProvider><AppRouter/></AuthProvider></MemoryRouter>)
    expect(screen.getByText('Verificando sesión…')).toBeInTheDocument()
    expect(agenda).not.toHaveBeenCalled()
    expect(screen.queryByRole('heading', { name: 'Agenda' })).not.toBeInTheDocument()
  })

  it('al enviar el acceso descarga el código del destino en paralelo con la validación de credenciales', async () => {
    runIdleImmediately()
    vi.mocked(authService.login).mockReturnValue(neverResolves())
    const cash = vi.spyOn(routeModules, 'cash').mockImplementation(neverResolves)
    const dashboard = vi.spyOn(routeModules, 'dashboard').mockImplementation(neverResolves)
    render(<MemoryRouter initialEntries={[{ pathname: '/acceso', state: { from: '/caja' } }]}><AuthProvider><AppRouter/></AuthProvider></MemoryRouter>)
    fireEvent.change(await screen.findByLabelText('Usuario o cédula'), { target: { value: '1234567890' } })
    fireEvent.change(screen.getByLabelText('Contraseña'), { target: { value: 'valid-password-123' } })
    expect(cash).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Iniciar sesión' }))
    await waitFor(() => expect(vi.mocked(authService.login)).toHaveBeenCalledTimes(1))
    expect(cash).toHaveBeenCalledTimes(1)
    expect(dashboard).not.toHaveBeenCalled()
  })
})

describe('Etapa 6.2 · imágenes y recursos estáticos', () => {
  const publicDir = resolve('public')
  const files = (dir: string): string[] => readdirSync(dir).flatMap((name) => statSync(join(dir, name)).isDirectory() ? files(join(dir, name)) : [join(dir, name)])
  const sources = (dir: string): string[] => readdirSync(dir).flatMap((name) => statSync(join(dir, name)).isDirectory() ? sources(join(dir, name)) : /\.(tsx?|css)$/.test(name) && !/\.test\./.test(name) ? [join(dir, name)] : [])

  it('no publica imágenes de más de 250 kB ni PNG fotográficos (antes: 1,5 a 1,9 MB cada uno)', () => {
    const images = files(join(publicDir, 'images'))
    expect(images.length).toBeGreaterThan(0)
    for (const image of images) {
      expect(image).not.toMatch(/\.png$/i)
      expect(statSync(image).size, image).toBeLessThanOrEqual(250 * 1024)
    }
  })

  it('cada imagen referenciada existe y cada imagen publicada se usa', () => {
    const code = sources(resolve('src')).map((file) => readFileSync(file, 'utf8')).join('\n')
    const referenced = [...new Set([...code.matchAll(/\/images\/[\w/.-]+\.(?:webp|png|jpe?g|svg|avif)/g)].map((match) => match[0]))]
    expect(referenced.length).toBeGreaterThan(0)
    for (const path of referenced) expect(existsSync(join(publicDir, path)), path).toBe(true)
    for (const image of files(join(publicDir, 'images'))) expect(referenced, image).toContain(image.slice(publicDir.length).replaceAll('\\', '/'))
  })
})
