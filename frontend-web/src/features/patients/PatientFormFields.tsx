import type { FieldErrors, UseFormRegister } from 'react-hook-form'
import { FormField } from '../../components/ui/FormField'
import type { CreatePatientFormValues } from './createPatientSchema'
import { formatOnChange, NAME_MAX, onlyDigits, titleCaseName } from '../../utils/personFormat'

type PatientFormFieldsProps = {
  /** Prefijo de los id (`new-patient`, `edit-patient`); los errores se asocian como `<prefijo>-<campo>-error`. */
  idPrefix: string
  register: UseFormRegister<CreatePatientFormValues>
  errors: FieldErrors<CreatePatientFormValues>
  /** Durante el guardado los campos quedan de solo lectura: lo enviado y lo visible no pueden divergir. */
  saving?: boolean
}

/** Campos del paciente agrupados por tema. Mismos cinco campos y reglas del contrato actual. */
// Los campos no se deshabilitan (solo lectura) al guardar: así el foco puede ir al campo que rechace el servidor (422).
// Si un campo tiene error, el mensaje sustituye a la ayuda.
export function PatientFormFields({ idPrefix, register, errors, saving = false }: PatientFormFieldsProps) {
  const field = (name: keyof CreatePatientFormValues, label: string, options: { type?: string; required?: boolean; hint?: string; maxLength?: number; inputMode?: 'tel' | 'text' | 'numeric'; format?: (value: string) => string; className?: string; initial?: boolean } = {}) => (
    <FormField
      autoComplete="off"
      data-dialog-initial={options.initial ? '' : undefined}
      error={errors[name]?.message}
      fieldClassName={options.className}
      hint={errors[name] ? undefined : options.hint}
      id={`${idPrefix}-${name}`}
      inputMode={options.inputMode}
      label={label}
      maxLength={options.maxLength}
      readOnly={saving}
      required={options.required}
      type={options.type ?? 'text'}
      {...(options.format ? formatOnChange(register(name), options.format) : register(name))}
    />
  )
  return (
    <div className={saving ? 'patients-form-groups patients-form-saving' : 'patients-form-groups'}>
      <fieldset className="patients-form-group">
        <legend className="patients-form-legend">Identificación</legend>
        <div className="patients-form-grid">
          {field('nombres', 'Nombres', { required: true, maxLength: NAME_MAX, format: titleCaseName, hint: 'Ejemplo: Juan Mero.', className: 'sm:col-span-2', initial: true })}
          {field('cedula', 'Cédula', { required: true, maxLength: 10, inputMode: 'numeric', format: onlyDigits, hint: '10 dígitos. No puede repetirse en otro paciente.' })}
          {field('fecha_nacimiento', 'Fecha de nacimiento', { type: 'date', hint: 'No puede ser una fecha futura.' })}
        </div>
      </fieldset>
      <fieldset className="patients-form-group">
        <legend className="patients-form-legend">Contacto</legend>
        <div className="patients-form-grid">
          {field('telefono', 'Teléfono', { type: 'tel', maxLength: 10, inputMode: 'numeric', format: onlyDigits, hint: '10 dígitos.' })}
          {field('direccion', 'Dirección', { maxLength: 255 })}
        </div>
      </fieldset>
    </div>
  )
}
