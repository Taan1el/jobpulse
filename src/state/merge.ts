import type { SignalDeskState, WorkSignal } from '../../shared/signaldesk'

// One valid row of a CSV file, ready to be merged. Optional columns are
// undefined when the file has no such column or the cell is empty.
export type CsvSignal = {
  name: string
  category: string
  mentions: number
  evidence: string
  source?: string
  date?: string
  weight?: number
}

export type MergeUpdate = {
  signal: WorkSignal
  row: CsvSignal
  // Names of the fields that differ, for the preview.
  changes: string[]
}

export type MergePreview = {
  added: CsvSignal[]
  updated: MergeUpdate[]
  unchanged: WorkSignal[]
  // Categories in the file that the workspace does not have yet.
  newCategories: string[]
}

const optionalFields = ['source', 'date', 'weight'] as const

function nameKey(name: string) {
  return name.trim().toLowerCase()
}

// Matches rows to existing signals by name, ignoring case and surrounding
// spaces. A row replaces mentions, category and evidence; an optional column
// replaces its field only when the row has a value for it.
export function previewMerge(state: SignalDeskState, rows: CsvSignal[]): MergePreview {
  const byName = new Map(state.signals.map((signal) => [nameKey(signal.name), signal]))
  const knownCategories = new Set(
    state.scoring.categories.map((category) => category.name.toLowerCase()),
  )
  const preview: MergePreview = { added: [], updated: [], unchanged: [], newCategories: [] }

  for (const row of rows) {
    if (!knownCategories.has(row.category.toLowerCase())) {
      knownCategories.add(row.category.toLowerCase())
      preview.newCategories.push(row.category)
    }

    const signal = byName.get(nameKey(row.name))
    if (!signal) {
      preview.added.push(row)
      continue
    }

    const changes: string[] = []
    if (signal.mentions !== row.mentions) changes.push('mentions')
    if (signal.category.toLowerCase() !== row.category.toLowerCase()) changes.push('category')
    if (signal.evidence !== row.evidence) changes.push('evidence')
    for (const field of optionalFields) {
      if (row[field] !== undefined && row[field] !== signal[field]) changes.push(field)
    }

    if (changes.length === 0) {
      preview.unchanged.push(signal)
    } else {
      preview.updated.push({ signal, row, changes })
    }
  }

  return preview
}

export function applyMerge(state: SignalDeskState, preview: MergePreview): SignalDeskState {
  const canonicalCategory = (name: string) =>
    [...state.scoring.categories, ...preview.newCategories.map((added) => ({ name: added }))].find(
      (category) => category.name.toLowerCase() === name.toLowerCase(),
    )?.name ?? name

  const updates = new Map(preview.updated.map((update) => [update.signal.id, update.row]))
  const updatedSignals = state.signals.map((signal): WorkSignal => {
    const row = updates.get(signal.id)
    if (!row) {
      return signal
    }
    const next: WorkSignal = {
      ...signal,
      mentions: row.mentions,
      category: canonicalCategory(row.category),
      evidence: row.evidence,
    }
    for (const field of optionalFields) {
      if (row[field] !== undefined) {
        Object.assign(next, { [field]: row[field] })
      }
    }
    return next
  })

  const firstNewId = state.signals.reduce((highest, signal) => Math.max(highest, signal.id), 0) + 1
  const addedSignals = preview.added.map((row, index): WorkSignal => {
    const signal: WorkSignal = {
      id: firstNewId + index,
      name: row.name,
      category: canonicalCategory(row.category),
      mentions: row.mentions,
      evidence: row.evidence,
      nextStep: '',
    }
    for (const field of optionalFields) {
      if (row[field] !== undefined) {
        Object.assign(signal, { [field]: row[field] })
      }
    }
    return signal
  })

  return {
    ...state,
    signals: [...addedSignals, ...updatedSignals],
    scoring: {
      ...state.scoring,
      categories: [
        ...state.scoring.categories,
        ...preview.newCategories.map((name) => ({ name, weight: 1 })),
      ],
    },
  }
}
