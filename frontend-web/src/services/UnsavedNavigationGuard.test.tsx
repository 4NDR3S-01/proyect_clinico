import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { createMemoryRouter, Outlet, RouterProvider } from 'react-router-dom'
import { afterEach, expect, it, vi } from 'vitest'
import { UnsavedNavigationGuard } from './UnsavedNavigationGuard'
import { useClinicalUnsavedChanges } from '../features/patients/odontogramUnsavedChanges'
import { useState } from 'react'
import { AppLayout } from '../layouts/AppLayout'
import { AuthContext } from '../features/auth/authContext'
import { UnsavedEditorsContext } from './navigationGuardContext'
import { MemoryRouter } from 'react-router-dom'

afterEach(() => vi.restoreAllMocks())
function Edit() {
  const [draft, setDraft] = useState('')
  useClinicalUnsavedChanges(Boolean(draft))
  return <label>Draft<input onChange={(event) => setDraft(event.target.value)} value={draft}/></label>
}
it('retains a dirty draft on rejected history Back, then allows confirmed Back', async () => {
  const nativeConfirm = vi.spyOn(window, 'confirm')
  const router = createMemoryRouter([{ element: <UnsavedNavigationGuard><Outlet/></UnsavedNavigationGuard>, children: [
    { path: '/prior', element: <h1>Prior page</h1> }, { path: '/edit', element: <Edit/> },
  ] }], { initialEntries: ['/prior', '/edit'], initialIndex: 1 })
  render(<RouterProvider router={router}/>)
  fireEvent.change(screen.getByLabelText('Draft'), { target: { value: 'Unsaved data' } })
  await act(async () => { await router.navigate(-1) })
  const confirmation = await screen.findByRole('alertdialog', { name: '¿Descartar los cambios?' })
  expect(within(confirmation).getByRole('button', { name: 'Seguir editando' })).toHaveFocus()
  fireEvent.click(within(confirmation).getByRole('button', { name: 'Seguir editando' }))
  await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
  expect(screen.getByLabelText('Draft')).toHaveValue('Unsaved data')
  expect(router.state.location.pathname).toBe('/edit')
  await act(async () => { await router.navigate(-1) })
  fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Descartar y salir' }))
  expect(await screen.findByRole('heading', { name: 'Prior page' })).toBeInTheDocument()
  expect(nativeConfirm).not.toHaveBeenCalled()
})
it('blocks programmatic navigation while dirty without double prompting', async () => {
  const router = createMemoryRouter([{ element: <UnsavedNavigationGuard><Outlet/></UnsavedNavigationGuard>, children: [
    { path: '/edit', element: <Edit/> }, { path: '/other', element: <h1>Other page</h1> },
  ] }], { initialEntries: ['/edit'] })
  render(<RouterProvider router={router}/>)
  fireEvent.change(screen.getByLabelText('Draft'), { target: { value: 'Unsaved data' } })
  await act(async () => { await router.navigate('/other') })
  await screen.findByRole('alertdialog')
  expect(screen.getAllByRole('alertdialog')).toHaveLength(1)
  expect(router.state.location.pathname).toBe('/edit')
  // Escape equivale a cancelar: nunca descarta.
  fireEvent.keyDown(document, { key: 'Escape' })
  await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
  expect(router.state.location.pathname).toBe('/edit')
  expect(screen.getByLabelText('Draft')).toHaveValue('Unsaved data')
})

it('keeps the current session and editor when voluntary logout is declined', async () => {
  const logout = vi.fn(async () => {})
  render(<MemoryRouter><AuthContext.Provider value={{ status: 'authenticated', user: { id: 'staff', name: 'Personal', username: 'staff', role: 'doctora', paciente_id: null, activo: true }, sessionError: null, login: async () => {}, logout }}><UnsavedEditorsContext.Provider value={true}><AppLayout/></UnsavedEditorsContext.Provider></AuthContext.Provider></MemoryRouter>)
  fireEvent.click(screen.getByRole('button', { name: /abrir menú de perfil/i }))
  fireEvent.click(screen.getByRole('menuitem', { name: 'Cerrar sesión' }))
  const confirmation = await screen.findByRole('alertdialog', { name: '¿Descartar los cambios?' })
  fireEvent.click(within(confirmation).getByRole('button', { name: 'Seguir editando' }))
  await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
  expect(logout).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('menuitem', { name: 'Cerrar sesión' }))
  fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Descartar y cerrar sesión' }))
  await waitFor(() => expect(logout).toHaveBeenCalledTimes(1))
})
