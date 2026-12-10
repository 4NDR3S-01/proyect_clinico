/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { resolve as resolvePath } from 'node:path'
import { describe, expect, it } from 'vitest'

const read = (path: string) => readFileSync(resolvePath('src', path), 'utf8')
const tokensCss = read('styles/tokens.css')
const componentsCss = read('styles/components.css')
const indexCss = read('index.css')

const tokens = new Map([...tokensCss.matchAll(/(--ds-[\w-]+):\s*([^;]+);/g)].map((match) => [match[1], match[2].trim()]))

function resolve(value: string): string {
  const reference = /^var\((--ds-[\w-]+)\)$/.exec(value)
  return reference ? resolve(tokens.get(reference[1]) ?? '') : value
}

function luminance(hex: string): number {
  const value = hex.replace('#', '')
  const full = value.length === 3 ? [...value].map((char) => char + char).join('') : value
  const [r, g, b] = [0, 2, 4].map((offset) => Number.parseInt(full.slice(offset, offset + 2), 16) / 255)
    .map((channel) => (channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function contrast(foreground: string, background: string): number {
  const [light, dark] = [luminance(foreground), luminance(background)].sort((a, b) => b - a)
  return (light + 0.05) / (dark + 0.05)
}

const token = (name: string) => resolve(tokens.get(name) ?? `missing ${name}`)

describe('design tokens', () => {
  it('loads tokens, base and components before the layout rules', () => {
    const order = ['@import "tailwindcss"', '@import "./styles/tokens.css"', '@import "./styles/base.css"', '@import "./styles/components.css"', '.admin-sidebar {'].map((needle) => indexCss.indexOf(needle))
    expect(order.every((position) => position >= 0)).toBe(true)
    expect([...order].sort((a, b) => a - b)).toEqual(order)
  })

  it('keeps the historical admin aliases bound to the brand identity', () => {
    expect(token('--ds-action-primary')).toBe('#087f82')
    expect(token('--ds-action-primary-bright')).toBe('#0e9a9c')
    for (const alias of ['--primary: var(--ds-action-primary)', '--border: var(--ds-border)', '--text-primary: var(--ds-text-primary)', '--color-clinic-600: var(--ds-brand-600)']) {
      expect(componentsCss).toContain(alias)
    }
  })

  it('defines every scale the components rely on', () => {
    for (const name of ['--ds-space-4', '--ds-radius-md', '--ds-radius-panel', '--ds-shadow-surface', '--ds-duration-base', '--ds-ease-out', '--ds-control-md', '--ds-focus-width', '--ds-z-modal', '--ds-text-sm']) {
      expect(tokens.has(name), name).toBe(true)
    }
    const referenced = new Set([...componentsCss.matchAll(/var\((--ds-[\w-]+)\)/g)].map((match) => match[1]))
    expect([...referenced].filter((name) => !tokens.has(name))).toEqual([])
  })

  it.each([
    ['--ds-text-primary', '--ds-surface-raised', 4.5],
    ['--ds-text-secondary', '--ds-surface-raised', 4.5],
    ['--ds-text-meta', '--ds-surface-raised', 4.5],
    ['--ds-text-secondary', '--ds-surface-app', 4.5],
    ['--ds-text-on-action', '--ds-action-primary', 4.5],
    ['--ds-text-on-action', '--ds-action-danger', 4.5],
    ['--ds-danger-600', '--ds-surface-raised', 4.5],
    ['--ds-danger-600', '--ds-danger-50', 4.5],
    ['--ds-info-700', '--ds-info-50', 4.5],
    ['--ds-success-700', '--ds-success-50', 4.5],
    ['--ds-warning-700', '--ds-warning-50', 4.5],
    ['--ds-focus-color', '--ds-surface-raised', 3],
    ['--ds-focus-color', '--ds-surface-app', 3],
  ])('%s on %s meets %s:1 (WCAG AA)', (foreground, background, minimum) => {
    expect(contrast(token(foreground), token(background))).toBeGreaterThanOrEqual(minimum)
  })

  it('applies one disabled treatment to every button variant and honours reduced motion', () => {
    expect(componentsCss).toMatch(/:is\(\.admin-btn, \.admin-primary, \.admin-secondary, \.admin-ghost, \.admin-danger, \.admin-danger-outline, \.admin-danger-ghost\):is\(:disabled, \[aria-disabled="true"\]\) \{ cursor: not-allowed; opacity: \.6; \}/)
    expect(componentsCss).toMatch(/@media \(prefers-reduced-motion: reduce\) \{[^}]*\.admin-skeleton \{ animation: none; \}/)
  })
})
