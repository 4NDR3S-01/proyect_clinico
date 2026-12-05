import { CalendarCheck2, Link2, Search, UserRound } from 'lucide-react'
import { useRef, useState, type FormEvent } from 'react'
import { Button } from '../../components/ui/Button'
import { FormField } from '../../components/ui/FormField'
import { Notice } from '../../components/ui/Notice'
import { ActivityPatientPicker } from './ActivityPatientPicker'
import { activityErrorMessage, activityName } from './activityDisplay'
import { lookupPatientByCode, type Activity, type ActivityUpdate } from './activityService'

const today = () => {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

export function ActivityForm({ record, busy, error, onSave, onCancel }: { record?: Activity; busy: boolean; error: string | null; onSave: (values: ActivityUpdate) => Promise<void>; onCancel: () => void }) {
  const linked = Boolean(record?.agenda_id)
  const fixedIdentity = linked || Boolean(record && !record.paciente_id)
  const [code, setCode] = useState(record?.paciente?.codigo_paciente ?? '')
  const [date, setDate] = useState(() => (record ? record.fecha.slice(0, 10) : today()))
  const [activity, setActivity] = useState(record?.actividad ?? '')
  const [price, setPrice] = useState(record ? Number(record.precio).toFixed(2) : '')
  const [patient, setPatient] = useState<{ nombres: string; codigo_paciente: string } | null>(record?.paciente ?? null)
  const [lookupError, setLookupError] = useState<string | null>(null)
  const [validation, setValidation] = useState<string | null>(null)
  const [lookingUp, setLookingUp] = useState(false)
  const lookupVersion = useRef(0)
  const lookup = async (value = code) => {
    if (!value.trim()) { setLookupError('Ingresa un código de paciente.'); return }
    const searchedCode = value.trim()
    const version = ++lookupVersion.current
    setLookingUp(true); setLookupError(null); setValidation(null); setPatient(null)
    try {
      const found = await lookupPatientByCode(searchedCode)
      if (version === lookupVersion.current) {
        if (found.codigo_paciente === searchedCode) setPatient(found)
        else setLookupError('El código recibido no coincide con el paciente buscado. Vuelve a buscar.')
      }
    }
    catch (cause) { if (version === lookupVersion.current) setLookupError(activityErrorMessage(cause)) }
    finally { if (version === lookupVersion.current) setLookingUp(false) }
  }
  const pick = (picked: string) => { setCode(picked); void lookup(picked) }
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if ((!fixedIdentity && !code.trim()) || !date || !activity.trim() || price.trim() === '') { setValidation('Completa el código, la fecha, la actividad y el precio.'); return }
    if (Number(price) < 0) { setValidation('El precio no puede ser negativo.'); return }
    if (!/^\d+(?:\.\d{1,2})?$/.test(price)) { setValidation('El precio debe ser un número en USD con máximo dos decimales.'); return }
    if (Number(price) > 99999999.99) { setValidation('El precio no puede superar 99.999.999,99 USD.'); return }
    if (!fixedIdentity && (!patient || patient.codigo_paciente !== code.trim())) { setValidation('Confirma el paciente con Buscar paciente antes de guardar.'); return }
    if (lookupError) return
    setValidation(null)
    void onSave(fixedIdentity ? { actividad: activity.trim(), precio: Number(price) } : { codigo_paciente: code.trim(), fecha: date, actividad: activity.trim(), precio: Number(price) })
  }
  return <form aria-busy={busy || undefined} aria-label="Datos de actividad" className="activities-form" noValidate onSubmit={submit}>
    <fieldset className="activities-form-section">
      <legend className="activities-form-legend">Paciente</legend>
      {fixedIdentity && record ? <div className="activities-identity">
        <span aria-hidden="true" className="activities-identity-icon">{linked ? <Link2 size={18}/> : <UserRound size={18}/>}</span>
        <div className="min-w-0"><p className="activities-identity-name">{activityName(record)}</p><p className="activities-identity-meta">{linked ? 'Paciente y fecha corresponden a la cita vinculada.' : 'Actividad sin paciente registrado. Se conserva su referencia original.'}</p></div>
      </div> : <>
        <div className="activities-code-row">
          <div className="admin-field min-w-0 flex-1">
            <label className="admin-field-label" htmlFor="activity-code">Código de paciente</label>
            <input className="admin-input mt-2 block w-full text-[15px]" data-dialog-initial id="activity-code" onChange={(event) => { lookupVersion.current += 1; setCode(event.target.value); setPatient(null); setLookupError(null); setLookingUp(false) }} placeholder="Ej. 001" value={code}/>
          </div>
          <Button className="activities-code-button" disabled={lookingUp || busy} onClick={() => { void lookup() }} variant="secondary"><Search aria-hidden="true" size={16}/>{lookingUp ? 'Buscando…' : 'Buscar paciente'}</Button>
        </div>
        <p aria-hidden="true" className="activities-or">o</p>
        <ActivityPatientPicker disabled={busy} onPick={pick}/>
        {patient ? <div className="activities-identity activities-identity-confirmed" role="status"><span aria-hidden="true" className="activities-identity-icon"><CalendarCheck2 size={18}/></span><div className="min-w-0"><p className="activities-identity-label">Paciente confirmado</p><p className="activities-identity-name">{patient.nombres}</p><p className="activities-identity-meta">Código: {patient.codigo_paciente}</p></div></div> : null}
        {lookupError ? <Notice tone="error">{lookupError}</Notice> : null}
      </>}
    </fieldset>
    <fieldset className="activities-form-section">
      <legend className="activities-form-legend">Detalle</legend>
      <div className="activities-form-grid">
        <FormField disabled={fixedIdentity} fieldClassName="activities-form-wide" id="activity-date" label="Fecha" onChange={(event) => setDate(event.target.value)} type="date" value={date}/>
        <FormField data-dialog-initial={fixedIdentity ? true : undefined} id="activity-name" label="Actividad" maxLength={255} onChange={(event) => setActivity(event.target.value)} placeholder="Ej. Limpieza dental" value={activity}/>
        <div className="admin-field">
          <label className="admin-field-label" htmlFor="activity-price">Precio (USD)</label>
          <span className="activities-price"><span aria-hidden="true" className="activities-price-symbol">$</span><input className="admin-input mt-2 block w-full text-[15px]" id="activity-price" inputMode="decimal" max="99999999.99" min="0" onChange={(event) => setPrice(event.target.value)} placeholder="0.00" step="0.01" style={{ paddingLeft: '2.5rem' }} type="number" value={price}/></span>
        </div>
      </div>
    </fieldset>
    {validation || error ? <Notice tone="error">{validation ?? error}</Notice> : null}
    <div className="admin-confirm-actions activities-form-actions">
      <Button disabled={busy} onClick={onCancel} variant="secondary">Cancelar</Button>
      <Button disabled={lookingUp || Boolean(lookupError)} loading={busy} type="submit">{busy ? 'Guardando…' : record ? 'Guardar cambios' : 'Registrar actividad'}</Button>
    </div>
  </form>
}
