import type { NewSignal } from '../state/signalDeskReducer'
import type { ErrorSummaryItem } from './ErrorSummary'

export type SignalTextField = 'name' | 'evidence' | 'nextStep'
export type SignalFieldErrors = Partial<Record<SignalTextField, string>>

export const signalTextFields: SignalTextField[] = ['name', 'evidence', 'nextStep']

// takenNames are the names the signal may not use: every tracked name when
// adding, every other signal's name when editing. The next step is optional.
export function validateSignal(
  values: NewSignal,
  takenNames: string[],
  duplicateMessage: (name: string) => string,
): SignalFieldErrors {
  const errors: SignalFieldErrors = {}
  const name = values.name.trim()
  const taken = takenNames.some(
    (takenName) => takenName.trim().toLowerCase() === name.toLowerCase(),
  )

  if (!name) {
    errors.name = 'The name is empty. Enter a name for the signal.'
  } else if (taken) {
    errors.name = duplicateMessage(name)
  }

  if (!values.evidence.trim()) {
    errors.evidence = 'The evidence is empty. Describe where the signal came up.'
  }

  return errors
}

export function trimSignal(values: NewSignal): NewSignal {
  return {
    name: values.name.trim(),
    category: values.category,
    evidence: values.evidence.trim(),
    nextStep: values.nextStep.trim(),
  }
}

// The id of a field's control, shared by the fields and the error summary links.
const fieldIdSuffix: Record<SignalTextField, string> = {
  name: 'name-input',
  evidence: 'evidence-input',
  nextStep: 'next-step-input',
}

export function signalFieldId(idPrefix: string, field: SignalTextField) {
  return `${idPrefix}-${fieldIdSuffix[field]}`
}

// One summary entry per field with an error, in the order the fields appear.
export function summaryItems(errors: SignalFieldErrors, idPrefix: string): ErrorSummaryItem[] {
  return signalTextFields.flatMap((field) => {
    const message = errors[field]
    return message ? [{ fieldId: signalFieldId(idPrefix, field), message }] : []
  })
}
