import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import type { SignalCategory, WorkSignal } from '../../shared/signaldesk'
import type { NewSignal } from '../state/signalDeskReducer'
import { formatCount } from '../utils/pluralize'
import { SignalFields } from './SignalFields'
import { focusFirstInvalid, trimSignal, validateSignal } from './signalValidation'

type SignalDetailProps = {
  signal?: WorkSignal
  categories: SignalCategory[]
  // Every tracked skill; the edited signal's own skill is left out here.
  trackedSkills: string[]
  onSave: (signalId: number, signal: NewSignal) => void
  // Asks for confirmation and returns whether the signal was deleted.
  onDelete: (signal: WorkSignal) => boolean
}

type FocusTarget = 'heading' | 'edit' | 'skill'

const usedByAnother = (skill: string) => `Another signal already tracks "${skill}".`

export function SignalDetail({
  signal,
  categories,
  trackedSkills,
  onSave,
  onDelete,
}: SignalDetailProps) {
  // Editing belongs to one signal, so selecting another one leaves edit mode.
  const [editingId, setEditingId] = useState<number>()
  const [draft, setDraft] = useState<NewSignal>()
  const [showErrors, setShowErrors] = useState(false)
  // Set by an event handler, applied once the next render has the element.
  const focusTarget = useRef<FocusTarget | undefined>(undefined)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const emptyRef = useRef<HTMLParagraphElement>(null)
  const editButtonRef = useRef<HTMLButtonElement>(null)
  const formRef = useRef<HTMLFormElement>(null)

  const editing = signal !== undefined && editingId === signal.id && draft !== undefined
  const otherSkills = signal
    ? trackedSkills.filter((skill) => skill.toLowerCase() !== signal.skill.toLowerCase())
    : trackedSkills
  const errors =
    editing && showErrors ? validateSignal(draft, otherSkills, usedByAnother) : {}

  useEffect(() => {
    const target = focusTarget.current
    focusTarget.current = undefined

    if (!target) {
      return
    }

    if (target === 'skill') {
      const field = formRef.current?.elements.namedItem('skill')
      if (field instanceof HTMLElement) {
        field.focus()
      }
    } else if (target === 'edit') {
      editButtonRef.current?.focus()
    } else {
      const fallback = headingRef.current ?? emptyRef.current
      fallback?.focus()
    }
  })

  function startEditing(current: WorkSignal) {
    setEditingId(current.id)
    setDraft({
      skill: current.skill,
      category: current.category,
      evidence: current.evidence,
      projectAngle: current.projectAngle,
    })
    setShowErrors(false)
    focusTarget.current = 'skill'
  }

  function stopEditing() {
    setEditingId(undefined)
    setDraft(undefined)
    setShowErrors(false)
    focusTarget.current = 'edit'
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (!signal || !draft) {
      return
    }

    const submitErrors = validateSignal(draft, otherSkills, usedByAnother)

    if (focusFirstInvalid(event.currentTarget, submitErrors)) {
      setShowErrors(true)
      return
    }

    onSave(signal.id, trimSignal(draft))
    stopEditing()
  }

  function handleDelete(current: WorkSignal) {
    if (onDelete(current)) {
      setEditingId(undefined)
      setDraft(undefined)
      focusTarget.current = 'heading'
    }
  }

  return (
    <section aria-labelledby="signal-detail-heading" className="signal-detail">
      <p className="label" id="signal-detail-heading">
        Selected signal
      </p>
      {signal && editing ? (
        <form
          aria-label={`Edit ${signal.skill}`}
          className="signal-edit-form"
          noValidate
          onSubmit={handleSubmit}
          ref={formRef}
        >
          <p className="edit-note">
            Editing keeps its {formatCount(signal.mentions, 'mention')}.
          </p>
          <SignalFields
            categories={categories}
            errors={errors}
            idPrefix="edit-signal"
            onChange={setDraft}
            values={draft}
          />
          <div className="detail-actions">
            <button className="btn btn-primary" type="submit">
              Save changes
            </button>
            <button className="btn btn-secondary" onClick={stopEditing} type="button">
              Cancel
            </button>
          </div>
        </form>
      ) : signal ? (
        <>
          <h3 ref={headingRef} tabIndex={-1}>
            {signal.skill}
          </h3>
          <p className="mentions-line">
            <span>{formatCount(signal.mentions, 'mention')}</span> &middot;{' '}
            <span className="category-badge">{signal.category}</span>
          </p>
          <dl>
            <dt>Evidence</dt>
            <dd>{signal.evidence}</dd>
            <dt>Project angle</dt>
            <dd>{signal.projectAngle}</dd>
          </dl>
          <div className="detail-actions">
            <button
              aria-label={`Edit signal: ${signal.skill}`}
              className="btn btn-secondary"
              onClick={() => startEditing(signal)}
              ref={editButtonRef}
              type="button"
            >
              Edit signal
            </button>
            <button
              aria-label={`Delete signal: ${signal.skill}`}
              className="btn btn-text btn-danger"
              onClick={() => handleDelete(signal)}
              type="button"
            >
              Delete signal
            </button>
          </div>
        </>
      ) : (
        <p ref={emptyRef} tabIndex={-1}>
          Add a technical signal to see its detail here.
        </p>
      )}
    </section>
  )
}
