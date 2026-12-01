import { Search } from 'lucide-react'
import type { InputHTMLAttributes, Ref } from 'react'

type SearchFieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'className'> & {
  id: string
  label: string
  /** Clases del contenedor (ancho y márgenes en el contexto del módulo). */
  className?: string
  inputClassName?: string
  ref?: Ref<HTMLInputElement>
}

/** Buscador con etiqueta visible e icono decorativo. El filtrado sigue en manos del módulo. */
export function SearchField({ id, label, className = '', inputClassName = '', ...props }: SearchFieldProps) {
  return (
    <div className={className}>
      <label className="admin-meta text-xs font-semibold" htmlFor={id}>{label}</label>
      <div className="admin-search mt-1">
        <Search aria-hidden="true" className="admin-search-icon" size={17}/>
        <input className={`admin-input admin-search-input w-full text-sm ${inputClassName}`} id={id} type="search" {...props}/>
      </div>
    </div>
  )
}
