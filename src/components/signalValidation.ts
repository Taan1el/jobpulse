import type { NewSignal } from '../state/signalDeskReducer'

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
    errors.name = 'Enter a name for the signal.'
  } else if (taken) {
    errors.name = duplicateMessage(name)
  }

  if (!values.evidence.trim()) {
    errors.evidence = 'Describe where the signal came up.'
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

// Focuses the first field with an error and says whether there was one.
export function focusFirstInvalid(form: HTMLFormElement, errors: SignalFieldErrors) {
  const firstInvalidField = signalTextFields.find((field) => errors[field])

  if (!firstInvalidField) {
    return false
  }

  const field = form.elements.namedItem(firstInvalidField)

  if (field instanceof HTMLElement) {
    field.focus()
  }

  return true
}
