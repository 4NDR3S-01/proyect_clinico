import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useState } from 'react'
import { useClinicalUnsavedChanges } from './features/patients/odontogramUnsavedChanges'

const root = resolve(__dirname)
const sources = (dir: string): string[] => readdirSync(dir).flatMap((name) => {
  const path = join(dir, name)
  if (statSync(path).isDirectory()) return sources(path)
  return /\.(ts|tsx)$/.test(name) && !/\.test\.(ts|tsx)$/.test(name) ? [path] : []
})
afterEach(() => vi.restoreAllMocks())

describe('Etapa 4.7 · consistencia', () => {
  it('ningún módulo usa diálogos nativos de bloqueo (confirm, alert, prompt)', () => {
    const offenders = sources(root).filter((file) => /\bwindow\.(confirm|alert|prompt)\s*\(/.test(readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '')))
    expect(offenders.map((file) => relative(root, file))).toEqual([])
  })

  it('los colores sueltos en componentes se limitan a los tonos del menú lateral (lista permitida)', () => {
    const allowed = new Set(['#04112c', '#061e3c', '#174b83'])
    const found = sources(root).flatMap((file) => [...readFileSync(file, 'utf8').matchAll(/-\[(#[0-9a-fA-F]{6})\]/g)].map((match) => `${relative(root, file)} ${match[1].toLowerCase()}`))
    expect(found.filter((entry) => !allowed.has(entry.split(' ')[1]))).toEqual([])
  })

  it('un editor con cambios protege la recarga con beforeunload y nunca abre window.confirm', () => {
    const nativeConfirm = vi.spyOn(window, 'confirm')
    function Editor() {
      const [dirty, setDirty] = useState(false)
      useClinicalUnsavedChanges(dirty)
      return <><button onClick={() => setDirty(true)} type="button">Editar</button><a href="#otra">Salir</a></>
    }
    render(<Editor/>)
    fireEvent.click(screen.getByRole('button', { name: 'Editar' }))
    const event = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(event)
    expect(event.defaultPrevented).toBe(true)
    fireEvent.click(screen.getByRole('link', { name: 'Salir' }))
    expect(nativeConfirm).not.toHaveBeenCalled()
  })
})
