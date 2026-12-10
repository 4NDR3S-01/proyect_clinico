import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { requestError } from '../../utils/requestError'
import { serverFieldErrors, useServerFieldErrors, type ServerFieldErrors } from '../../utils/serverValidation'
import { changeOwnPassword, type ChangeOwnPasswordValues } from './ownPasswordService'

const fields = ['password_actual', 'password', 'password_confirmation'] as const

// bcrypt solo usa los primeros 72 bytes: el backend rechaza contraseñas más largas.
const utf8Bytes = (value: string) => new TextEncoder().encode(value).length

const schema = z.object({
  password_actual: z.string().min(1, 'Escribe tu contraseña actual.'),
  password: z.string()
    .min(8, 'La contraseña debe tener al menos 8 caracteres.')
    .refine((value) => utf8Bytes(value) <= 72, 'La contraseña no puede superar 72 bytes.'),
  password_confirmation: z.string().min(1, 'Confirma la nueva contraseña.'),
}).refine(({ password, password_confirmation }) => password === password_confirmation, {
  path: ['password_confirmation'],
  message: 'Las contraseñas deben coincidir.',
}).refine(({ password, password_actual }) => password === '' || password !== password_actual, {
  path: ['password'],
  message: 'La nueva contraseña debe ser diferente de la actual.',
})

const inputClassName = 'admin-input mt-2 w-full focus-visible:outline-2 focus-visible:outline-offset-2'

/** Formulario para que el personal cambie su propia contraseña desde «Mi perfil». */
export function OwnPasswordForm({ onBusyChange }: { onBusyChange?: (busy: boolean) => void }) {
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<ServerFieldErrors | null>(null)
  const { register, handleSubmit, reset, setError: setFieldError, formState: { errors, isSubmitting } } = useForm<ChangeOwnPasswordValues>({
    resolver: zodResolver(schema),
    defaultValues: { password_actual: '', password: '', password_confirmation: '' },
  })
  useServerFieldErrors(fieldErrors, fields, setFieldError)

  useEffect(() => { onBusyChange?.(isSubmitting) }, [isSubmitting, onBusyChange])
  useEffect(() => () => onBusyChange?.(false), [onBusyChange])

  const submit = async (values: ChangeOwnPasswordValues) => {
    setError(null)
    setSuccess(null)
    setFieldErrors(null)
    try {
      const message = await changeOwnPassword(values)
      reset()
      setSuccess(message)
    } catch (caught) {
      const byField = serverFieldErrors(caught)
      if (byField && Object.keys(byField).some((field) => (fields as readonly string[]).includes(field))) {
        setFieldErrors(byField)
        return
      }
      setError(requestError(caught, 'No fue posible cambiar la contraseña.'))
    }
  }

  const field = (name: (typeof fields)[number], label: string, autoComplete: string) => {
    const id = `own-password-${name}`
    const message = errors[name]?.message
    return (
      <div>
        <label className="text-sm font-medium text-ink-950" htmlFor={id}>{label}</label>
        <input aria-describedby={message ? `${id}-error` : undefined} aria-invalid={Boolean(message)} autoComplete={autoComplete} className={inputClassName} disabled={isSubmitting} id={id} type="password" {...register(name)}/>
        {message ? <p className="mt-1 text-sm text-red-700" id={`${id}-error`}>{message}</p> : null}
      </div>
    )
  }

  return (
    <form aria-label="Cambiar mi contraseña" className="grid gap-4 text-left" noValidate onSubmit={handleSubmit(submit)}>
      {field('password_actual', 'Contraseña actual', 'current-password')}
      {field('password', 'Nueva contraseña', 'new-password')}
      {field('password_confirmation', 'Confirmar nueva contraseña', 'new-password')}
      <p className="text-xs text-slate-600">Al cambiarla se cierran tus sesiones abiertas en otros equipos; esta sesión sigue activa.</p>
      {error ? <p className="text-sm text-red-700" role="alert">{error}</p> : null}
      {success ? <p className="rounded-lg bg-[color:var(--ds-blue-50)] px-3 py-2 text-sm text-ink-950" role="status">{success}</p> : null}
      <button className="admin-primary min-h-11 rounded-[10px] px-5 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-60" disabled={isSubmitting} type="submit">{isSubmitting ? 'Guardando…' : 'Cambiar contraseña'}</button>
    </form>
  )
}
