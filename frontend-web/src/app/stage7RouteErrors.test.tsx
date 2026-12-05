import { act, fireEvent, render, screen } from '@testing-library/react'
import { createMemoryRouter, Link, MemoryRouter, Outlet, Route, RouterProvider, Routes, useLocation } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AppErrorFallback } from './AppErrorBoundary'
import { isChunkLoadError } from './chunkLoadError'
import { RouteErrorBoundary } from './RouteErrorBoundary'

afterEach(() => { vi.restoreAllMocks() })

function Throws({ error }: { error: Error }): never { throw error }

function Shell() {
  const { pathname } = useLocation()
  return <><nav aria-label="Navegación principal"><Link to="/reportes">Reportes</Link><Link to="/caja">Caja</Link></nav>
    <main><RouteErrorBoundary resetKey={pathname}><Outlet/></RouteErrorBoundary></main></>
}

describe('Etapa 7 · fallo al cargar una sección (sin conexión)', () => {
  it('reconoce los errores de descarga de fragmentos de Chrome, Firefox, Safari y Vite', () => {
    for (const message of ['Failed to fetch dynamically imported module: http://x/assets/A.js', 'error loading dynamically imported module: http://x/A.js', 'Importing a module script failed.', 'Unable to preload CSS for http://x/assets/A.css']) expect(isChunkLoadError(new TypeError(message))).toBe(true)
    expect(isChunkLoadError(new Error('Cannot read properties of undefined'))).toBe(false)
  })

  it('muestra el aviso dentro del layout, sin trazas, mantiene el menú y se descarta al navegar a otra sección', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    render(<MemoryRouter initialEntries={['/reportes']}><Routes><Route element={<Shell/>}>
      <Route element={<Throws error={new TypeError('Failed to fetch dynamically imported module: http://127.0.0.1/assets/ReportsPage.js')}/>} path="/reportes"/>
      <Route element={<h1>Caja</h1>} path="/caja"/>
    </Route></Routes></MemoryRouter>)
    const alert = screen.getByRole('alert')
    expect(screen.getByRole('heading', { level: 1, name: 'No fue posible cargar esta sección' })).toBeInTheDocument()
    expect(alert).toHaveTextContent('Comprueba la conexión a internet y vuelve a cargar la página.')
    expect(alert).not.toHaveTextContent(/assets|TypeError|dynamically/)
    expect(screen.getByRole('button', { name: 'Volver a cargar' })).toBeEnabled()
    expect(screen.getByRole('navigation', { name: 'Navegación principal' })).toBeInTheDocument()
    act(() => { fireEvent.click(screen.getByRole('link', { name: 'Caja' })) })
    expect(screen.getByRole('heading', { level: 1, name: 'Caja' })).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('un error de render que no es de conexión muestra un aviso genérico sin detalles técnicos', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    render(<MemoryRouter initialEntries={['/reportes']}><Routes><Route element={<Shell/>}><Route element={<Throws error={new Error('x is undefined en ReportsPage.tsx:12')}/>} path="/reportes"/></Route></Routes></MemoryRouter>)
    expect(screen.getByRole('heading', { level: 1, name: 'No fue posible mostrar esta sección' })).toBeInTheDocument()
    expect(screen.getByRole('alert')).not.toHaveTextContent(/undefined|tsx/)
  })

  it('el errorElement raíz sustituye la página por defecto de React Router (que muestra trazas)', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const router = createMemoryRouter([{ path: '*', errorElement: <AppErrorFallback/>, element: <Throws error={new Error('fallo interno con traza')}/> }])
    render(<RouterProvider router={router}/>)
    expect(screen.getByRole('heading', { name: 'Ocurrió un problema inesperado' })).toBeInTheDocument()
    expect(document.body).not.toHaveTextContent(/Unexpected Application Error|Hey developer|fallo interno con traza/)
  })
})
