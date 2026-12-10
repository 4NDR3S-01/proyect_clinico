import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { Button } from '../../components/ui/Button'
import { Notice } from '../../components/ui/Notice'
import { createPatientSchema, patientFormFields, type CreatePatientFormValues } from './createPatientSchema'
import { useServerFieldErrors, type ServerFieldErrors } from '../../utils/serverValidation'
import { useClinicalUnsavedChanges } from './odontogramUnsavedChanges'
import { PatientFormFields } from './PatientFormFields'
import { emptyPatientForm, hasPatientDraft } from './patientDisplay'
import type { CreatePatientPayload } from './patientService'

type PatientCreateFormProps = {
  onCreate: (values: CreatePatientPayload) => Promise<boolean>
  onCancel: () => void
  error: string | null
  fieldErrors?: ServerFieldErrors | null
  /** Borrador conservado de una apertura anterior (solo en memoria de la página). */
  draft?: CreatePatientFormValues | null
  onDiscardDraft?: () => void
  /** Entrega a la página un lector de los valores actuales para conservarlos como borrador al cerrar el diálogo. */
  registerValuesReader?: (read: (() => CreatePatientFormValues) | null) => void
}

export function PatientCreateForm({ onCreate, onCancel, error, fieldErrors, draft, onDiscardDraft, registerValuesReader }: PatientCreateFormProps) {
  const { register, handleSubmit, setError, reset, getValues, formState: { errors, isSubmitting, isDirty } } = useForm<CreatePatientFormValues>({
    resolver: zodResolver(createPatientSchema),
    defaultValues: draft ?? emptyPatientForm,
  })
  useServerFieldErrors(fieldErrors, patientFormFields, setError)
  useClinicalUnsavedChanges(isDirty)
  useEffect(() => {
    registerValuesReader?.(getValues)
    return () => registerValuesReader?.(null)
  }, [getValues, registerValuesReader])

  const submit = async (values: CreatePatientFormValues) => {
    await onCreate({
      nombres: values.nombres,
      cedula: values.cedula,
      telefono: values.telefono || null,
      direccion: values.direccion || null,
      fecha_nacimiento: values.fecha_nacimiento || null,
    })
  }

  return (
    <div id="patient-create-panel">
      {hasPatientDraft(draft) ? (
        <Notice className="mb-5" tone="info">
          Se recuperaron los datos que escribiste antes de cerrar. <button className="patients-inline-action" onClick={() => { reset(emptyPatientForm); onDiscardDraft?.() }} type="button">Empezar de nuevo</button>
        </Notice>
      ) : null}
      <p className="admin-meta text-sm">Los campos marcados con <span aria-hidden="true" className="admin-field-required">*</span><span className="sr-only">asterisco</span> son obligatorios.</p>
      <form aria-busy={isSubmitting || undefined} aria-label="Datos del nuevo paciente" className="mt-5" noValidate onSubmit={handleSubmit(submit)}>
        <PatientFormFields errors={errors} idPrefix="new-patient" register={register} saving={isSubmitting}/>
        {error ? <Notice className="mt-5" tone="error">{error}</Notice> : null}
        <div className="patients-form-actions">
          <Button disabled={isSubmitting} onClick={onCancel} variant="secondary">Cancelar</Button>
          <Button loading={isSubmitting} type="submit">{isSubmitting ? 'Registrando…' : 'Guardar paciente'}</Button>
        </div>
      </form>
    </div>
  )
}
