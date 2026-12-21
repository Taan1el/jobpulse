import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import type { SignalCategory, WorkSignal } from '../../shared/signaldesk'
import type { ScoreBreakdown } from '../state/scoring'
import type { NewSignal } from '../state/signalDeskReducer'
import { formatCount } from '../utils/pluralize'
import { useErrorSummary } from '../utils/useErrorSummary'
import { ErrorSummary } from './ErrorSummary'
import { SignalFields } from './SignalFields'
import { summaryItems, trimSignal, validateSignal } from './signalValidation'

type SignalDetailProps = {
  signal?: WorkSignal
  breakdown?: ScoreBreakdown
  categories: SignalCategory[]
  // Every tracked name; the edited signal's own name is left out here.
  trackedNames: string[]
  onSave: (signalId: number, signal: NewSignal) => void
  // Asks for confirmation and returns whether the signal was deleted.
  onDelete: (signal: WorkSignal) => boolean
}

type FocusTarget = 'heading' | 'edit' | 'name'

const usedByAnother = (name: string) =>
  `Another signal already tracks "${name}". Enter a different name.`

export function SignalDetail({
  signal,
  breakdown,
  categories,
  trackedNames,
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
  const otherNames = signal
    ? trackedNames.filter((name) => name.toLowerCase() !== signal.name.toLowerCase())
    : trackedNames
  const errors =
    editing && showErrors ? validateSignal(draft, otherNames, usedByAnother) : {}
  const { summaryRef, focusSummary } = useErrorSummary()

  useEffect(() => {
    const target = focusTarget.current
    focusTarget.current = undefined

    if (!target) {
      return
    }

    if (target === 'name') {
      const field = formRef.current?.elements.namedItem('name')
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
      name: current.name,
      category: current.category,
      evidence: current.evidence,
      nextStep: current.nextStep,
    })
    setShowErrors(false)
    focusTarget.current = 'name'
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

    const submitErrors = validateSignal(draft, otherNames, usedByAnother)

    if (Object.keys(submitErrors).length > 0) {
      setShowErrors(true)
      focusSummary()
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
          aria-label={`Edit ${signal.name}`}
          className="signal-edit-form"
          noValidate
          onSubmit={handleSubmit}
          ref={formRef}
        >
          <p className="edit-note">
            Editing keeps its {formatCount(signal.mentions, 'mention')}.
          </p>
          <ErrorSummary items={summaryItems(errors, 'edit-signal')} summaryRef={summaryRef} />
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
            {signal.name}
          </h3>
          <p className="mentions-line">
            <span>{formatCount(signal.mentions, 'mention')}</span> &middot;{' '}
            <span className="category-badge">{signal.category}</span>
          </p>
          <dl>
            <dt>Evidence</dt>
            <dd>{signal.evidence}</dd>
            {signal.nextStep && (
              <>
                <dt>Next step</dt>
                <dd>{signal.nextStep}</dd>
              </>
            )}
            {signal.source && (
              <>
                <dt>Source</dt>
                <dd>{signal.source}</dd>
              </>
            )}
            {signal.date && (
              <>
                <dt>Latest mention</dt>
                <dd>{signal.date}</dd>
              </>
            )}
            {breakdown && (
              <>
                <dt>How it is ranked</dt>
                <dd>
                  <span className="formula-line formula-detail">{breakdown.formula}</span>
                  {breakdown.explanation}
                </dd>
              </>
            )}
          </dl>
          <div className="detail-actions">
            <button
              aria-label={`Edit signal: ${signal.name}`}
              className="btn btn-secondary"
              onClick={() => startEditing(signal)}
              ref={editButtonRef}
              type="button"
            >
              Edit signal
            </button>
            <button
              aria-label={`Delete signal: ${signal.name}`}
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
          Add a signal to see its detail here.
        </p>
      )}
    </section>
  )
}
