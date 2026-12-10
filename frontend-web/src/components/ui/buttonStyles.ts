export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'danger-outline'
export type ButtonSize = 'md' | 'sm'

const variantClass: Record<ButtonVariant, string> = {
  primary: 'admin-primary',
  secondary: 'admin-secondary',
  ghost: 'admin-ghost',
  danger: 'admin-danger',
  'danger-outline': 'admin-danger-outline',
}

/** Clases de botón; úsalas también en elementos que no son <button> (p. ej. un <Link> con aspecto de acción). */
export function buttonClassName({ variant = 'primary', size = 'md', block = false, className = '' }: { variant?: ButtonVariant; size?: ButtonSize; block?: boolean; className?: string } = {}): string {
  return ['admin-btn', variantClass[variant], size === 'sm' ? 'admin-btn-sm' : '', block ? 'admin-btn-block' : '', className].filter(Boolean).join(' ')
}
