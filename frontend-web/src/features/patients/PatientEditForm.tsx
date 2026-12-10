import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { useEffect, useState } from 'react'
import { Button } from '../../components/ui/Button'
import { Notice } from '../../components/ui/Notice'
import { useClinicalUnsavedChanges } from './odontogramUnsavedChanges'
import { createPatientSchema, patientFormFields, type CreatePatientFormValues } from './createPatientSchema'
import { useServerFieldErrors, type ServerFieldErrors } from '../../utils/serverValidation'
import { PatientFormFields } from './PatientFormFields'
import type { Patient, UpdatePatientPayload } from './patientService'

export function PatientEditForm({ patient, error, fieldErrors, onSave, onCancel, onDirtyChange, registerDirtyReader }: { patient: Patient; error: string | null; fieldErrors?: ServerFieldErrors | null; onSave: (values: UpdatePatientPayload) => Promise<boolean>; onCancel: () => void; onDirtyChange?: (dirty: boolean) => void; registerDirtyReader?: (read: (() => boolean) | null) => void }) {
  const [initial] = useState<CreatePatientFormValues>(() => ({
    nombres: patient.nombres, cedula: patient.cedula, telefono: patient.telefono ?? '',
    direccion: patient.direccion ?? '', fecha_nacimiento: patient.fecha_nacimiento?.slice(0, 10) ?? '',
  }))
  const { register, handleSubmit, setError, getValues, formState: { errors, isSubmitting, isDirty } } = useForm<CreatePatientFormValues>({ resolver: zodResolver(createPatientSchema), defaultValues: initial })
  useServerFieldErrors(fieldErrors, patientFormFields, setError)
  useClinicalUnsavedChanges(isDirty)
  useEffect(() => { onDirtyChange?.(isDirty) }, [isDirty, onDirtyChange])
  // Lectura síncrona para el cierre: no depende de que el estado «sucio» ya se haya propagado (Escape justo tras escribir).
  useEffect(() => {
    registerDirtyReader?.(() => { const values = getValues(); return (Object.keys(initial) as (keyof CreatePatientFormValues)[]).some((key) => values[key] !== initial[key]) })
    return () => registerDirtyReader?.(null)
  }, [getValues, initial, registerDirtyReader])
  // Solo se envían los campos modificados (PUT parcial del contrato actual).
  const submit = async (values: CreatePatientFormValues) => {
    const payload: UpdatePatientPayload = {}
    if (values.nombres !== initial.nombres) payload.nombres = values.nombres
    if (values.cedula !== initial.cedula) payload.cedula = values.cedula
    if (values.telefono !== initial.telefono) payload.telefono = values.telefono || null
    if (values.direccion !== initial.direccion) payload.direccion = values.direccion || null
    if (values.fecha_nacimiento !== initial.fecha_nacimiento) payload.fecha_nacimiento = values.fecha_nacimiento || null
    if (Object.keys(payload).length) await onSave(payload)
    else onCancel()
  }
  return <form aria-busy={isSubmitting || undefined} aria-label="Editar datos del paciente" noValidate onSubmit={handleSubmit(submit)}>
    <p className="patients-form-code">Código de paciente <strong>{patient.codigo_paciente}</strong><span className="admin-meta"> · lo asigna el sistema y no se puede modificar</span></p>
    <PatientFormFields errors={errors} idPrefix="edit-patient" register={register} saving={isSubmitting}/>
    {error ? <Notice className="mt-5" tone="error">{error}</Notice> : null}
    <div className="patients-form-actions">
      <Button disabled={isSubmitting} onClick={onCancel} variant="secondary">Cancelar</Button>
      <Button disabled={!isDirty && !isSubmitting} loading={isSubmitting} type="submit">{isSubmitting ? 'Guardando…' : 'Guardar cambios'}</Button>
    </div>
  </form>
}
