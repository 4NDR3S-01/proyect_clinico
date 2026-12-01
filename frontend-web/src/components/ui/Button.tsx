import type { ButtonHTMLAttributes, ReactNode, Ref } from 'react'
import { buttonClassName, type ButtonSize, type ButtonVariant } from './buttonStyles'

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  children: ReactNode
  variant?: ButtonVariant
  size?: ButtonSize
  /** Muestra un indicador, anuncia aria-busy y bloquea nuevos clics sin cambiar el texto del botón. */
  loading?: boolean
  block?: boolean
  ref?: Ref<HTMLButtonElement>
}

export function Button({ children, className = '', variant = 'primary', size = 'md', loading = false, block = false, disabled, type = 'button', ...props }: ButtonProps) {
  return (
    <button aria-busy={loading || undefined} className={buttonClassName({ variant, size, block, className })} disabled={disabled || loading} type={type} {...props}>
      {loading ? <span aria-hidden="true" className="admin-spinner"/> : null}
      {children}
    </button>
  )
}
