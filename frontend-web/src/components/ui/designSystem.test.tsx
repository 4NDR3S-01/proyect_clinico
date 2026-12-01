import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Inbox } from 'lucide-react'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { EmptyState } from '../states/EmptyState'
import { ErrorState } from '../states/ErrorState'
import { LoadingState } from '../states/LoadingState'
import { AccessibleDialog } from './AccessibleDialog'
import { Button } from './Button'
import { buttonClassName } from './buttonStyles'
import { Card } from './Card'
import { FormField } from './FormField'
import { Notice } from './Notice'
import { Pagination } from './Pagination'
import { SearchField } from './SearchField'
import { StatusBadge } from './StatusBadge'
import { Tooltip } from './Tooltip'

describe('Button', () => {
  it.each([
    ['primary', 'admin-primary'], ['secondary', 'admin-secondary'], ['ghost', 'admin-ghost'],
    ['danger', 'admin-danger'], ['danger-outline', 'admin-danger-outline'],
  ] as const)('applies the %s variant on the shared base class', (variant, expected) => {
    render(<Button variant={variant}>Acción</Button>)
    const button = screen.getByRole('button', { name: 'Acción' })
    expect(button).toHaveClass('admin-btn', expected)
    expect(button).toHaveAttribute('type', 'button')
  })

  it('blocks repeated clicks and announces progress while loading', () => {
    const onClick = vi.fn()
    render(<Button loading onClick={onClick}>Guardar</Button>)
    const button = screen.getByRole('button', { name: 'Guardar' })
    expect(button).toBeDisabled()
    expect(button).toHaveAttribute('aria-busy', 'true')
    fireEvent.click(button)
    expect(onClick).not.toHaveBeenCalled()
  })

  it('keeps an explicit submit type and builds classes for non-button elements', () => {
    render(<form><Button size="sm" type="submit">Enviar</Button></form>)
    expect(screen.getByRole('button', { name: 'Enviar' })).toHaveAttribute('type', 'submit')
    expect(screen.getByRole('button', { name: 'Enviar' })).toHaveClass('admin-btn-sm')
    expect(buttonClassName({ variant: 'secondary', block: true, className: 'mt-4' })).toBe('admin-btn admin-secondary admin-btn-block mt-4')
  })
})

describe('form controls', () => {
  it('links hint and error to the input and marks it invalid', () => {
    render(<FormField error="La cédula es obligatoria." hint="Sin guiones." id="cedula" label="Cédula" required/>)
    const input = screen.getByLabelText(/Cédula/)
    expect(input).toHaveAttribute('aria-invalid', 'true')
    expect(input).toHaveAttribute('aria-describedby', 'cedula-hint cedula-error')
    expect(input).toBeRequired()
    expect(input).toHaveClass('admin-input')
  })

  it('renders a labelled search input that delegates filtering to the module', async () => {
    const onChange = vi.fn()
    render(<SearchField id="buscar" label="Buscar pacientes" maxLength={255} onChange={onChange} value=""/>)
    const input = screen.getByRole('searchbox', { name: 'Buscar pacientes' })
    expect(input).toHaveAttribute('maxLength', '255')
    await userEvent.type(input, 'a')
    expect(onChange).toHaveBeenCalled()
  })
})

describe('Pagination', () => {
  it('reports the page, disables unavailable directions and keeps the navigation name', () => {
    const onNext = vi.fn()
    const onPrevious = vi.fn()
    render(<Pagination hasNext hasPrevious={false} label="Páginas de pacientes" lastPage={3} onNext={onNext} onPrevious={onPrevious} page={1}/>)
    expect(screen.getByRole('navigation', { name: 'Páginas de pacientes' })).toHaveTextContent('Página 1 de 3')
    expect(screen.getByRole('button', { name: 'Anterior' })).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }))
    expect(onNext).toHaveBeenCalledTimes(1)
    expect(onPrevious).not.toHaveBeenCalled()
  })
})

describe('feedback components', () => {
  it('maps status tones to the existing pill classes with visible text', () => {
    render(<StatusBadge dot tone="completed">Completada</StatusBadge>)
    expect(screen.getByText('Completada')).toHaveClass('admin-pill', 'admin-pill-completed', 'admin-pill-dot')
  })

  it('uses assertive roles only for errors and warnings and can be dismissed', () => {
    const onDismiss = vi.fn()
    const { rerender } = render(<Notice tone="error" title="No se guardó">Revisa los datos.</Notice>)
    expect(screen.getByRole('alert')).toHaveTextContent('No se guardóRevisa los datos.')
    rerender(<Notice onDismiss={onDismiss} tone="success">Paciente actualizado.</Notice>)
    expect(screen.getByRole('status')).toHaveClass('admin-notice-success')
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar aviso' }))
    expect(onDismiss).toHaveBeenCalledTimes(1)
  })

  it('shows loading text with a spinner, or an accessible skeleton', () => {
    const { rerender, container } = render(<LoadingState/>)
    expect(screen.getByRole('status')).toHaveTextContent('Cargando información…')
    expect(container.querySelector('.admin-spinner')).toHaveAttribute('aria-hidden', 'true')
    rerender(<LoadingState label="Cargando pacientes…" rows={4}/>)
    expect(screen.getByRole('status')).toHaveTextContent('Cargando pacientes…')
    expect(container.querySelectorAll('.admin-skeleton')).toHaveLength(4)
  })

  it('renders optional actions in empty and error states', () => {
    const onRetry = vi.fn()
    render(<><EmptyState action={<Button>Registrar paciente</Button>} description="Aún no hay registros." icon={Inbox} title="Sin pacientes"/><ErrorState onRetry={onRetry} title="Error de carga"/></>)
    expect(screen.getByRole('button', { name: 'Registrar paciente' })).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('Error de carga')
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(onRetry).toHaveBeenCalledTimes(1)
  })

  it('names a card region by its title', () => {
    render(<Card actions={<Button variant="secondary">Editar</Button>} title="Datos del paciente" titleId="datos">Contenido</Card>)
    expect(screen.getByRole('region', { name: 'Datos del paciente' })).toHaveClass('admin-surface', 'admin-card')
  })
})

describe('Tooltip', () => {
  it('describes the trigger on hover and focus and closes with Escape', async () => {
    render(<Tooltip content="Actualiza la lista"><button aria-label="Recargar" type="button">↻</button></Tooltip>)
    const trigger = screen.getByRole('button', { name: 'Recargar' })
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument()
    fireEvent.mouseEnter(trigger.parentElement!)
    expect(screen.getByRole('tooltip')).toHaveTextContent('Actualiza la lista')
    expect(trigger).toHaveAccessibleDescription('Actualiza la lista')
    fireEvent.mouseLeave(trigger.parentElement!)
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument()
    await userEvent.tab()
    expect(trigger).toHaveFocus()
    expect(screen.getByRole('tooltip')).toBeInTheDocument()
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument()
    expect(trigger).toHaveFocus()
  })
})

describe('AccessibleDialog', () => {
  function Harness() {
    const [open, setOpen] = useState(false)
    return <>
      <button onClick={() => setOpen(true)} type="button">Abrir edición</button>
      {open ? <AccessibleDialog description="Los cambios se guardan en el expediente." onClose={() => setOpen(false)} title="Editar paciente" titleId="edit-title"><button type="button">Guardar</button></AccessibleDialog> : null}
    </>
  }

  it('announces its description and returns focus to the opener when it closes', async () => {
    render(<Harness/>)
    const opener = screen.getByRole('button', { name: 'Abrir edición' })
    await userEvent.click(opener)
    const dialog = screen.getByRole('dialog', { name: 'Editar paciente' })
    expect(dialog).toHaveAccessibleDescription('Los cambios se guardan en el expediente.')
    expect(screen.getByRole('button', { name: 'Cerrar diálogo' })).toHaveFocus()
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(opener).toHaveFocus()
  })
})
