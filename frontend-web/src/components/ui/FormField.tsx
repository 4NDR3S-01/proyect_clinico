import type { InputHTMLAttributes, Ref } from 'react'

type FormFieldProps = InputHTMLAttributes<HTMLInputElement> & { id: string; label: string; error?: string; hint?: string; ref?: Ref<HTMLInputElement>; fieldClassName?: string }

/**
 * Campo de texto con etiqueta, ayuda y error asociados por aria-describedby.
 * La ayuda y el error quedan fuera de <label> para no duplicarse en el nombre accesible del campo,
 * y el asterisco de obligatorio es decorativo (el campo ya expone `required`).
 */
export function FormField({ id, label, error, hint, className = '', fieldClassName = '', required, ...props }: FormFieldProps) {
  const describedBy = [hint ? `${id}-hint` : '', error ? `${id}-error` : ''].filter(Boolean).join(' ') || undefined
  return (
    <div className={['admin-field', fieldClassName].filter(Boolean).join(' ')}>
      <div className="admin-field-head"><label className="admin-field-label" htmlFor={id}>{label}</label>{required ? <span aria-hidden="true" className="admin-field-required">*</span> : null}</div>
      <input aria-describedby={describedBy} aria-invalid={Boolean(error)} className={`admin-input mt-2 block w-full text-[15px] ${className}`} id={id} required={required} {...props}/>
      {hint ? <span className="admin-field-hint" id={`${id}-hint`}>{hint}</span> : null}
      {error ? <span className="admin-field-error" id={`${id}-error`}>{error}</span> : null}
    </div>
  )
}
