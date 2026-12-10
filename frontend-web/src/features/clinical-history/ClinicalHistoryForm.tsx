import { zodResolver } from '@hookform/resolvers/zod'
import { useRef, type FormEvent, type KeyboardEvent } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { Button } from '../../components/ui/Button'
import { discardChangesOptions, useConfirmDialog } from '../../components/ui/useConfirmDialog'
import { FormField } from '../../components/ui/FormField'
import { Notice } from '../../components/ui/Notice'
import { useClinicalUnsavedChanges } from '../patients/odontogramUnsavedChanges'
import type { ClinicalHistoryFields } from './clinicalHistoryService'
import { historyFormFields } from './historyFormFields'
import { historyBlocks } from './historyDisplay'
import { useServerFieldErrors, type ServerFieldErrors } from '../../utils/serverValidation'
import '../patients/clinical.css'

const formSchema = z.object({
  sexo: z.string().trim().max(255, 'Máximo 255 caracteres.'),
  lugar_nacimiento: z.string().trim().max(255, 'Máximo 255 caracteres.'),
  antecedentes_enfermedades: z.string().trim(),
  cirugias: z.string().trim(),
  medicacion_actual: z.string().trim(),
})

type FormValues = z.infer<typeof formSchema>
type LongField = 'antecedentes_enfermedades' | 'cirugias' | 'medicacion_actual'

const placeholders: Record<LongField, string> = {
  antecedentes_enfermedades: 'Enfermedades previas o condiciones relevantes',
  cirugias: 'Procedimientos y fechas, si aplica',
  medicacion_actual: 'Medicamentos y dosis actuales',
}

export function ClinicalHistoryForm({ initial, error, fieldErrors, onSave, onCancel }: {
  initial?: ClinicalHistoryFields
  error: string | null
  fieldErrors?: ServerFieldErrors | null
  onSave: (values: ClinicalHistoryFields) => Promise<void>
  onCancel?: () => void
}) {
  const { register, handleSubmit, setError, formState: { errors, isSubmitting, isDirty } } = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      sexo: initial?.sexo ?? '',
      lugar_nacimiento: initial?.lugar_nacimiento ?? '',
      antecedentes_enfermedades: initial?.antecedentes_enfermedades ?? '',
      cirugias: initial?.cirugias ?? '',
      medicacion_actual: initial?.medicacion_actual ?? '',
    },
  })
  const { confirm, dialog } = useConfirmDialog()
  // Un segundo envío durante el guardado no debe reiniciar isSubmitting (React Hook Form lo haría al terminar el envío ignorado).
  const pending = useRef(false)

  useClinicalUnsavedChanges(isDirty || isSubmitting)
  useServerFieldErrors(fieldErrors, historyFormFields, setError)
  const cancel = async () => {
    if (isDirty && !(await confirm(discardChangesOptions('Hay cambios sin guardar en el historial clínico. Si cancelas, se perderán.')))) return
    onCancel?.()
  }

  const submit = async (values: FormValues) => {
    await onSave({
      sexo: values.sexo || null,
      lugar_nacimiento: values.lugar_nacimiento || null,
      antecedentes_enfermedades: values.antecedentes_enfermedades || null,
      cirugias: values.cirugias || null,
      medicacion_actual: values.medicacion_actual || null,
    })
  }

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    if (pending.current) { event.preventDefault(); return }
    pending.current = true
    void handleSubmit(submit)(event).finally(() => { pending.current = false })
  }

  /** Ctrl/⌘ + Enter guarda sin tener que ir hasta el botón en registros extensos. */
  const onKeyDown = (event: KeyboardEvent<HTMLFormElement>) => {
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) { event.preventDefault(); event.currentTarget.requestSubmit() }
  }

  const textArea = (name: LongField) => {
    const block = historyBlocks.find((item) => item.name === name)!
    const Icon = block.icon
    const id = `history-${name}`
    return (
      <div className={`admin-field clinical-history-field clinical-tone-${block.tone}`} key={name}>
        <div className="admin-field-head"><Icon aria-hidden="true" className="clinical-history-field-icon" size={16}/><label className="admin-field-label" htmlFor={id}>{block.label}</label></div>
        <textarea aria-describedby={errors[name] ? `${id}-error` : undefined} aria-invalid={Boolean(errors[name])} className="admin-input clinical-textarea clinical-autogrow mt-2" id={id} placeholder={placeholders[name]} readOnly={isSubmitting} rows={3} {...register(name)}/>
        {errors[name] ? <span className="admin-field-error" id={`${id}-error`}>{errors[name]?.message}</span> : null}
      </div>
    )
  }

  return (
    <form aria-busy={isSubmitting || undefined} aria-label={initial ? 'Editar historial clínico' : 'Registrar historial clínico'} className={`clinical-history-form${isSubmitting ? ' is-saving' : ''}`} noValidate onKeyDown={onKeyDown} onSubmit={onSubmit}>
      <section aria-labelledby="history-general-title" className="clinical-form-section">
        <h3 className="clinical-form-section-title" id="history-general-title">Información general</h3>
        <div className="clinical-form-grid">
          <FormField autoFocus={Boolean(initial)} error={errors.sexo?.message} id="history-sexo" label="Sexo" list="history-sexo-options" placeholder="Ej. femenino" readOnly={isSubmitting} type="text" {...register('sexo')}/><datalist id="history-sexo-options"><option value="Femenino"/><option value="Masculino"/></datalist>
          <FormField error={errors.lugar_nacimiento?.message} id="history-lugar_nacimiento" label="Lugar de nacimiento" placeholder="Ciudad y provincia" readOnly={isSubmitting} type="text" {...register('lugar_nacimiento')}/>
        </div>
      </section>
      <section aria-labelledby="history-background-title" className="clinical-form-section">
        <h3 className="clinical-form-section-title" id="history-background-title">Antecedentes médicos</h3>
        {textArea('antecedentes_enfermedades')}
      </section>
      <section aria-labelledby="history-care-title" className="clinical-form-section">
        <h3 className="clinical-form-section-title" id="history-care-title">Cirugías y medicación</h3>
        <div className="clinical-form-grid">{textArea('cirugias')}{textArea('medicacion_actual')}</div>
      </section>
      {error ? <Notice tone="error">{error}</Notice> : null}
      <div className={`clinical-actionbar${isDirty ? ' is-dirty' : ''}`}>
        {isDirty ? <p className="clinical-actionbar-status"><span aria-hidden="true" className="clinical-dirty-dot"/>Cambios sin guardar</p> : <p className="clinical-actionbar-status">Ctrl + Enter para guardar</p>}
        <div className="clinical-actionbar-buttons">
          {onCancel ? <Button disabled={isSubmitting} onClick={() => { void cancel() }} variant="secondary">Cancelar</Button> : null}
          <Button loading={isSubmitting} type="submit">{isSubmitting ? 'Guardando…' : initial ? 'Guardar cambios' : 'Guardar historial'}</Button>
        </div>
      </div>
      {dialog}
    </form>
  )
}
