import type { SignalDeskState } from '../../shared/signaldesk'
import { rankSignals } from '../state/scoring'
import { guardCell } from './csv'

export const rankingColumns = [
  'rank',
  'name',
  'category',
  'mentions',
  'evidence',
  'source',
  'date',
  'weight',
  'applied_weight',
  'recency',
  'score',
  'formula',
] as const

function csvCell(value: string | number | undefined) {
  const text = value === undefined ? '' : String(value)

  return /[",\r\n]/.test(text) || text !== text.trim() ? `"${text.replaceAll('"', '""')}"` : text
}

// The ranking as CSV, best first. The first four columns after rank and the
// optional source, date and weight columns are the ones Import CSV reads, so
// the file can be loaded back; weight holds only a weight set on the signal
// itself, while applied_weight is the one the score used.
export function rankingCsv(state: SignalDeskState, now: Date) {
  const lines = [rankingColumns.join(',')]

  for (const { signal, rank, breakdown } of rankSignals(state.signals, state.scoring, now)) {
    lines.push(
      [
        rank,
        guardCell(signal.name),
        guardCell(signal.category),
        signal.mentions,
        guardCell(signal.evidence),
        signal.source === undefined ? '' : guardCell(signal.source),
        signal.date,
        signal.weight,
        breakdown.weight,
        breakdown.recency,
        breakdown.score,
        breakdown.formula,
      ]
        .map(csvCell)
        .join(','),
    )
  }

  // The byte order mark lets spreadsheet programs read the file as UTF-8.
  return `\uFEFF${lines.join('\r\n')}\r\n`
}
