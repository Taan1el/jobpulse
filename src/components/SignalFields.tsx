import type { SignalCategory } from '../../shared/signaldesk'
import type { NewSignal } from '../state/signalDeskReducer'
import type { SignalFieldErrors, SignalTextField } from './signalValidation'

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

// The skill, category, evidence and project angle fields, shared by the form
// that adds a signal and the one that edits the selected signal.
export function SignalFields({
  idPrefix,
  categories,
  values,
  errors,
  onChange,
}: SignalFieldsProps) {
  const ids = {
    skill: `${idPrefix}-skill-input`,
    category: `${idPrefix}-category-select`,
    evidence: `${idPrefix}-evidence-input`,
    projectAngle: `${idPrefix}-angle-input`,
  }
  const errorId = (field: SignalTextField) => `${ids[field]}-error`
  const errorProps = (field: SignalTextField) => ({
    'aria-describedby': errors[field] ? errorId(field) : undefined,
    'aria-invalid': errors[field] ? true : undefined,
  })

  return (
    <>
      <div className="form-group">
        <label htmlFor={ids.skill}>Skill</label>
        <input
          {...errorProps('skill')}
          id={ids.skill}
          name="skill"
          onChange={(event) => onChange({ ...values, skill: event.target.value })}
          placeholder="GraphQL, Prisma, CI, Accessibility..."
          required
          value={values.skill}
        />
        <FieldError id={errorId('skill')} message={errors.skill} />
      </div>

      <div className="form-group">
        <label htmlFor={ids.category}>Category</label>
        <select
          id={ids.category}
          name="category"
          onChange={(event) =>
            onChange({ ...values, category: event.target.value as SignalCategory })
          }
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
          placeholder="Where it appeared and why it matters"
          required
          value={values.evidence}
        />
        <FieldError id={errorId('evidence')} message={errors.evidence} />
      </div>

      <div className="form-group">
        <label htmlFor={ids.projectAngle}>Project angle</label>
        <textarea
          {...errorProps('projectAngle')}
          id={ids.projectAngle}
          name="projectAngle"
          onChange={(event) => onChange({ ...values, projectAngle: event.target.value })}
          placeholder="A project that would use this skill"
          required
          value={values.projectAngle}
        />
        <FieldError id={errorId('projectAngle')} message={errors.projectAngle} />
      </div>
    </>
  )
}
