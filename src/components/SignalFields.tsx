import type { SignalCategory } from '../../shared/signaldesk'
import type { NewSignal } from '../state/signalDeskReducer'
import { signalFieldId, type SignalFieldErrors, type SignalTextField } from './signalValidation'

export function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) {
    return null
  }

  return (
    <p className="field-error" id={id}>
      {message}
    </p>
  )
}

type SignalFieldsProps = {
  idPrefix: string
  categories: SignalCategory[]
  values: NewSignal
  errors: SignalFieldErrors
  onChange: (values: NewSignal) => void
}

// The name, category, evidence and next step fields, shared by the form that
// adds a signal and the one that edits the selected signal.
export function SignalFields({
  idPrefix,
  categories,
  values,
  errors,
  onChange,
}: SignalFieldsProps) {
  const ids = {
    name: signalFieldId(idPrefix, 'name'),
    category: `${idPrefix}-category-select`,
    evidence: signalFieldId(idPrefix, 'evidence'),
    nextStep: signalFieldId(idPrefix, 'nextStep'),
  }
  const errorId = (field: SignalTextField) => `${ids[field]}-error`
  const errorProps = (field: SignalTextField) => ({
    'aria-describedby': errors[field] ? errorId(field) : undefined,
    'aria-invalid': errors[field] ? true : undefined,
  })

  return (
    <>
      <div className="form-group">
        <label htmlFor={ids.name}>Name</label>
        <input
          {...errorProps('name')}
          id={ids.name}
          name="name"
          onChange={(event) => onChange({ ...values, name: event.target.value })}
          placeholder="Slow checkout, dark mode, weekly report..."
          required
          value={values.name}
        />
        <FieldError id={errorId('name')} message={errors.name} />
      </div>

      <div className="form-group">
        <label htmlFor={ids.category}>Category</label>
        <select
          id={ids.category}
          name="category"
          onChange={(event) => onChange({ ...values, category: event.target.value })}
          value={values.category}
        >
          {categories.map((category) => (
            <option key={category} value={category}>
              {category}
            </option>
          ))}
        </select>
      </div>

      <div className="form-group">
        <label htmlFor={ids.evidence}>Evidence</label>
        <textarea
          {...errorProps('evidence')}
          id={ids.evidence}
          name="evidence"
          onChange={(event) => onChange({ ...values, evidence: event.target.value })}
          placeholder="Where it came up and why it matters"
          required
          value={values.evidence}
        />
        <FieldError id={errorId('evidence')} message={errors.evidence} />
      </div>

      <div className="form-group">
        <label htmlFor={ids.nextStep}>Next step (optional)</label>
        <textarea
          {...errorProps('nextStep')}
          id={ids.nextStep}
          name="nextStep"
          onChange={(event) => onChange({ ...values, nextStep: event.target.value })}
          placeholder="What you would do about it"
          value={values.nextStep}
        />
        <FieldError id={errorId('nextStep')} message={errors.nextStep} />
      </div>
    </>
  )
}
