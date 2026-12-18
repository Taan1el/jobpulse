import { describe, expect, it } from 'vitest'
import { initialState } from '../../shared/signaldesk'
import { applyMerge, previewMerge, type CsvSignal } from './merge'

const [react, rest] = initialState.signals

function row(fields: Partial<CsvSignal> & Pick<CsvSignal, 'name'>): CsvSignal {
  return { category: 'Frontend', mentions: 1, evidence: 'Seen.', ...fields }
}

describe('previewMerge', () => {
  it('sorts rows into new, updated by name, and unchanged', () => {
    const preview = previewMerge(initialState, [
      row({ name: 'Brand new', category: 'Product' }),
      // Same name in another case, a different count.
      row({ name: 'REST INTEGRATION', category: 'Backend', mentions: 8, evidence: rest.evidence }),
      // Identical to what is saved.
      row({ name: react.name, category: react.category, mentions: react.mentions, evidence: react.evidence }),
    ])

    expect(preview.added.map((item) => item.name)).toEqual(['Brand new'])
    expect(preview.updated.map((item) => [item.signal.id, item.changes])).toEqual([[2, ['mentions']]])
    expect(preview.unchanged.map((signal) => signal.id)).toEqual([1])
    expect(preview.newCategories).toEqual([])
  })

  it('lists each changed field and compares optional fields only when the row has a value', () => {
    const state = {
      ...initialState,
      signals: [{ ...react, source: 'Inbox', date: '2026-12-01' }],
    }

    const preview = previewMerge(state, [
      row({
        name: react.name,
        category: 'Quality',
        mentions: react.mentions,
        evidence: 'Different.',
        source: 'Inbox',
        date: '2026-12-10',
        weight: 2,
      }),
    ])

    expect(preview.updated[0].changes).toEqual(['category', 'evidence', 'date', 'weight'])
  })

  it('names categories the workspace does not have yet, once each and ignoring case', () => {
    const preview = previewMerge(initialState, [
      row({ name: 'A', category: 'Idea' }),
      row({ name: 'B', category: 'idea' }),
      row({ name: 'C', category: 'frontend' }),
    ])

    expect(preview.newCategories).toEqual(['Idea'])
  })
})

describe('applyMerge', () => {
  it('adds new rows at the top with fresh ids, and adds new categories at weight 1', () => {
    const preview = previewMerge(initialState, [
      row({ name: 'A', category: 'Idea', mentions: 4, source: 'Chat', date: '2026-12-01', weight: 2 }),
      row({ name: 'B', category: 'idea' }),
    ])

    const merged = applyMerge(initialState, preview)

    expect(merged.signals.slice(0, 2)).toEqual([
      {
        id: 6,
        name: 'A',
        category: 'Idea',
        mentions: 4,
        evidence: 'Seen.',
        nextStep: '',
        source: 'Chat',
        date: '2026-12-01',
        weight: 2,
      },
      { id: 7, name: 'B', category: 'Idea', mentions: 1, evidence: 'Seen.', nextStep: '' },
    ])
    expect(merged.scoring.categories.at(-1)).toEqual({ name: 'Idea', weight: 1 })
    expect(merged.signals.slice(2)).toEqual(initialState.signals)
  })

  it('replaces mentions, category and evidence on a match, keeps the next step, and leaves other signals alone', () => {
    const preview = previewMerge(initialState, [
      row({ name: ' rest integration ', category: 'quality', mentions: 20, evidence: 'New text.', date: '2026-12-05' }),
    ])

    const merged = applyMerge(initialState, preview)

    expect(merged.signals.find((signal) => signal.id === 2)).toEqual({
      ...rest,
      category: 'Quality',
      mentions: 20,
      evidence: 'New text.',
      date: '2026-12-05',
    })
    expect(merged.signals.filter((signal) => signal.id !== 2)).toEqual(
      initialState.signals.filter((signal) => signal.id !== 2),
    )
    expect(merged.tasks).toBe(initialState.tasks)
  })

  it('does nothing for rows that are unchanged', () => {
    const preview = previewMerge(initialState, [
      row({ name: react.name, category: react.category, mentions: react.mentions, evidence: react.evidence }),
    ])

    expect(applyMerge(initialState, preview).signals).toEqual(initialState.signals)
  })
})
