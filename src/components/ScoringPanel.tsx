import { useState } from 'react'
import type { FormEvent } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import type { ScoringSettings, WorkSignal } from '../../shared/signaldesk'
import { isValidWeight, maxHalfLifeDays, maxWeight, round2 } from '../state/scoring'
import { formatCount } from '../utils/pluralize'
import { useErrorSummary } from '../utils/useErrorSummary'
import { ErrorSummary } from './ErrorSummary'

type ScoringPanelProps = {
  scoring: ScoringSettings
  signals: WorkSignal[]
  // renames maps an old category name to its new one.
  onSave: (scoring: ScoringSettings, renames: Record<string, string>) => void
}

type DraftCategory = {
  key: number
  // The saved name, or null for a category added in this form.
  original: string | null
  name: string
  weight: string
}

type Problem = { message: string; field: string }

function draftFrom(scoring: ScoringSettings): DraftCategory[] {
  return scoring.categories.map((category, index) => ({
    key: index,
    original: category.name,
    name: category.name,
    weight: String(category.weight),
  }))
}

// Where the rank comes from, and the only place weights and recency are set.
// The draft lives here; the app remounts the panel (by key) when saved settings
// change from outside, such as an import.
export function ScoringPanel({ scoring, signals, onSave }: ScoringPanelProps) {
  const [draft, setDraft] = useState(() => draftFrom(scoring))
  const [halfLife, setHalfLife] = useState(scoring.halfLifeDays ? String(scoring.halfLifeDays) : '')
  const [problem, setProblem] = useState<Problem>()
  const [nextKey, setNextKey] = useState(scoring.categories.length)
  const { summaryRef, focusSummary } = useErrorSummary()

  const usedBy = (original: string | null) =>
    original === null ? 0 : signals.filter((signal) => signal.category === original).length

  function update(key: number, patch: Partial<DraftCategory>) {
    setDraft((rows) => rows.map((row) => (row.key === key ? { ...row, ...patch } : row)))
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const seen = new Set<string>()
    const categories: ScoringSettings['categories'] = []
    const renames: Record<string, string> = {}
    let found: Problem | undefined

    for (const row of draft) {
      const name = row.name.trim()
      const weight = Number(row.weight)
      if (!name) {
        found = { message: 'A category name is empty. Enter a name, or remove that category.', field: `scoring-name-${row.key}` }
      } else if (seen.has(name.toLowerCase())) {
        found = { message: `The category "${name}" is listed twice. Rename or remove one of them.`, field: `scoring-name-${row.key}` }
      } else if (row.weight.trim() === '' || !isValidWeight(weight)) {
        found = {
          message: `The weight for "${name}" must be a number above 0 and at most ${maxWeight}.`,
          field: `scoring-weight-${row.key}`,
        }
      }
      if (found) break
      seen.add(name.toLowerCase())
      categories.push({ name, weight: round2(weight) })
      if (row.original !== null && row.original !== name) {
        renames[row.original] = name
      }
    }

    const days = Number(halfLife)
    if (!found && categories.length === 0) {
      found = { message: 'Keep at least one category.', field: 'scoring-halflife' }
    }
    if (
      !found &&
      halfLife.trim() !== '' &&
      !(Number.isInteger(days) && days >= 1 && days <= maxHalfLifeDays)
    ) {
      found = {
        message: `The half-life must be a whole number of days from 1 to ${maxHalfLifeDays}, or empty to turn recency off.`,
        field: 'scoring-halflife',
      }
    }

    if (found) {
      setProblem(found)
      focusSummary()
      return
    }

    setProblem(undefined)
    onSave({ categories, halfLifeDays: halfLife.trim() === '' ? null : days }, renames)
  }

  return (
    <section aria-labelledby="scoring-heading">
      <h2 className="section-title" id="scoring-heading">
        Scoring
      </h2>
      <p className="section-description">
        Score = mentions x weight x recency. The weight is the one set on the signal, or
        else its category&apos;s. Recency halves for every half-life of days since the
        latest mention, and stays 1 when recency is off or a signal has no date.
      </p>
      <form aria-labelledby="scoring-heading" className="scoring-form" noValidate onSubmit={handleSubmit}>
        <ErrorSummary
          items={problem ? [{ fieldId: problem.field, message: problem.message }] : []}
          summaryRef={summaryRef}
        />
        <ul aria-label="Categories and weights" className="scoring-rows">
          {draft.map((row) => {
            const used = usedBy(row.original)
            const invalid = problem?.field.endsWith(`-${row.key}`)
            return (
              <li className="scoring-row" key={row.key}>
                <div className="form-group">
                  <label htmlFor={`scoring-name-${row.key}`}>Category name</label>
                  <input
                    aria-invalid={invalid && problem?.field.startsWith('scoring-name') ? true : undefined}
                    id={`scoring-name-${row.key}`}
                    name={`scoring-name-${row.key}`}
                    onChange={(event) => update(row.key, { name: event.target.value })}
                    value={row.name}
                  />
                </div>
                <div className="form-group">
                  <label htmlFor={`scoring-weight-${row.key}`}>Weight</label>
                  <input
                    aria-invalid={invalid && problem?.field.startsWith('scoring-weight') ? true : undefined}
                    id={`scoring-weight-${row.key}`}
                    inputMode="decimal"
                    name={`scoring-weight-${row.key}`}
                    onChange={(event) => update(row.key, { weight: event.target.value })}
                    value={row.weight}
                  />
                </div>
                <button
                  aria-label={
                    used > 0
                      ? `Remove ${row.name || 'category'} (used by ${formatCount(used, 'signal')}, so it stays)`
                      : `Remove ${row.name || 'category'}`
                  }
                  className="icon-btn"
                  disabled={used > 0 || draft.length === 1}
                  onClick={() => setDraft((rows) => rows.filter((item) => item.key !== row.key))}
                  title={used > 0 ? `Used by ${formatCount(used, 'signal')}` : 'Remove category'}
                  type="button"
                >
                  <Trash2 aria-hidden="true" size={16} strokeWidth={1.75} />
                </button>
              </li>
            )
          })}
        </ul>
        <div className="form-group scoring-halflife">
          <label htmlFor="scoring-halflife">Recency half-life in days (optional)</label>
          <input
            aria-invalid={problem?.field === 'scoring-halflife' ? true : undefined}
            id="scoring-halflife"
            inputMode="numeric"
            name="scoring-halflife"
            onChange={(event) => setHalfLife(event.target.value)}
            placeholder="Empty means recency is off"
            value={halfLife}
          />
        </div>
        <div className="detail-actions">
          <button
            className="btn btn-secondary"
            onClick={() => {
              setDraft((rows) => [...rows, { key: nextKey, original: null, name: '', weight: '1' }])
              setNextKey(nextKey + 1)
            }}
            type="button"
          >
            <Plus aria-hidden="true" size={16} />
            Add category
          </button>
          <button className="btn btn-primary" type="submit">
            Save scoring
          </button>
        </div>
      </form>
    </section>
  )
}
