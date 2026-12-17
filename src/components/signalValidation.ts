import type { NewSignal } from '../state/signalDeskReducer'

export type SignalTextField = 'skill' | 'evidence' | 'projectAngle'
export type SignalFieldErrors = Partial<Record<SignalTextField, string>>

export const signalTextFields: SignalTextField[] = ['skill', 'evidence', 'projectAngle']

// takenSkills are the skills the signal may not use: every tracked skill when
// adding, every other signal's skill when editing.
export function validateSignal(
  values: NewSignal,
  takenSkills: string[],
  duplicateMessage: (skill: string) => string,
): SignalFieldErrors {
  const errors: SignalFieldErrors = {}
  const skill = values.skill.trim()
  const taken = takenSkills.some(
    (takenSkill) => takenSkill.toLowerCase() === skill.toLowerCase(),
  )

  if (!skill) {
    errors.skill = 'Enter the skill or requirement.'
  } else if (taken) {
    errors.skill = duplicateMessage(skill)
  }

  if (!values.evidence.trim()) {
    errors.evidence = 'Describe where the requirement appeared.'
  }

  if (!values.projectAngle.trim()) {
    errors.projectAngle = 'Describe how a project could use it.'
  }

  return errors
}

export function trimSignal(values: NewSignal): NewSignal {
  return {
    skill: values.skill.trim(),
    category: values.category,
    evidence: values.evidence.trim(),
    projectAngle: values.projectAngle.trim(),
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
