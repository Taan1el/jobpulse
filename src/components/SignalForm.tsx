import { useState } from 'react'
import type { FormEvent } from 'react'
import type { SignalCategory } from '../../shared/signaldesk'
import type { NewSignal } from '../state/signalDeskReducer'
import { useErrorSummary } from '../utils/useErrorSummary'
import { ErrorSummary } from './ErrorSummary'
import { SignalFields } from './SignalFields'
import { summaryItems, trimSignal, validateSignal } from './signalValidation'

type SignalFormProps = {
  categories: SignalCategory[]
  existingNames: string[]
  onAdd: (signal: NewSignal) => void
}

const alreadyTracked = (name: string) =>
  `"${name}" is already tracked. Use "Add mention" on its row instead.`

export function SignalForm({ categories, existingNames, onAdd }: SignalFormProps) {
  const emptyValues: NewSignal = {
    name: '',
    category: categories[0] ?? '',
    evidence: '',
    nextStep: '',
  }
  const [values, setValues] = useState<NewSignal>(emptyValues)
  // Errors appear after the first failed submit, then update as the user types.
  const [showErrors, setShowErrors] = useState(false)
  // The category list can change under the form, so fall back to the first one.
  const category = categories.includes(values.category) ? values.category : (categories[0] ?? '')
  const current = { ...values, category }
  const errors = showErrors ? validateSignal(current, existingNames, alreadyTracked) : {}
  const { summaryRef, focusSummary } = useErrorSummary()

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const submitErrors = validateSignal(current, existingNames, alreadyTracked)

    if (Object.keys(submitErrors).length > 0) {
      setShowErrors(true)
      focusSummary()
      return
    }

    onAdd(trimSignal(current))
    setValues({ ...emptyValues, category })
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
          New signal
        </h3>
      </div>

      <ErrorSummary items={summaryItems(errors, 'signal')} summaryRef={summaryRef} />

      <SignalFields
        categories={categories}
        errors={errors}
        idPrefix="signal"
        onChange={setValues}
        values={current}
      />

      <button className="btn btn-primary" type="submit">
        Save signal
      </button>
    </form>
  )
}
