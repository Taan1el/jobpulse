import { useState } from 'react'
import type { FormEvent } from 'react'
import type { SignalCategory } from '../../shared/signaldesk'
import type { NewSignal } from '../state/signalDeskReducer'
import { SignalFields } from './SignalFields'
import { focusFirstInvalid, trimSignal, validateSignal } from './signalValidation'

type SignalFormProps = {
  categories: SignalCategory[]
  existingSkills: string[]
  onAdd: (signal: NewSignal) => void
}

const emptyValues: NewSignal = {
  skill: '',
  category: 'Frontend',
  evidence: '',
  projectAngle: '',
}

const alreadyTracked = (skill: string) =>
  `"${skill}" is already tracked. Use "Add mention" on its card instead.`

export function SignalForm({ categories, existingSkills, onAdd }: SignalFormProps) {
  const [values, setValues] = useState<NewSignal>(emptyValues)
  // Errors appear after the first failed submit, then update as the user types.
  const [showErrors, setShowErrors] = useState(false)
  const errors = showErrors ? validateSignal(values, existingSkills, alreadyTracked) : {}

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const submitErrors = validateSignal(values, existingSkills, alreadyTracked)

    if (focusFirstInvalid(event.currentTarget, submitErrors)) {
      setShowErrors(true)
      return
    }

    onAdd(trimSignal(values))
    setValues(emptyValues)
    setShowErrors(false)
  }

  return (
    <form
      aria-labelledby="form-heading"
      className="signal-form"
      noValidate
      onSubmit={handleSubmit}
    >
      <div>
        <h3 className="panel-heading" id="form-heading">
          New requirement
        </h3>
      </div>

      <SignalFields
        categories={categories}
        errors={errors}
        idPrefix="signal"
        onChange={setValues}
        values={values}
      />

      <button className="btn btn-primary" type="submit">
        Save signal
      </button>
    </form>
  )
}
