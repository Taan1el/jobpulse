import type { ScoringSettings, WorkSignal } from '../../shared/signaldesk'
import { formatCount } from '../utils/pluralize'

const msPerDay = 86_400_000

export const maxWeight = 100
export const maxHalfLifeDays = 3650

export type WeightSource = 'signal' | 'category' | 'default'

export type ScoreBreakdown = {
  mentions: number
  weight: number
  weightSource: WeightSource
  recency: number
  // Whole days since the latest mention; null when there is no date to use.
  ageDays: number | null
  score: number
  // "12 mentions x weight 1.5 x recency 0.8 = 14.4"
  formula: string
  // One sentence on where the weight and the recency factor came from.
  explanation: string
}

export type RankedSignal = {
  signal: WorkSignal
  rank: number
  breakdown: ScoreBreakdown
}

// Weights, recency and scores are rounded to two decimals, so the numbers in
// the formula always multiply out to the score that is shown.
export function round2(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100
}

export function formatNumber(value: number) {
  return String(round2(value))
}

// Milliseconds at UTC midnight for a real YYYY-MM-DD date, or undefined.
export function parseIsoDate(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)

  if (!match) {
    return undefined
  }

  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])]
  const time = Date.UTC(year, month - 1, day)
  const parsed = new Date(time)

  return parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
    ? time
    : undefined
}

export function toIsoDate(date: Date) {
  return date.toISOString().slice(0, 10)
}

export function isValidWeight(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 && value <= maxWeight
}

export function categoryWeight(settings: ScoringSettings, category: string) {
  return settings.categories.find(
    (item) => item.name.toLowerCase() === category.toLowerCase(),
  )?.weight
}

export function recencyFactor(
  date: string | undefined,
  halfLifeDays: number | null,
  now: Date,
) {
  const time = date === undefined ? undefined : parseIsoDate(date)

  if (!halfLifeDays || time === undefined) {
    return { recency: 1, ageDays: null }
  }

  // A date in the future counts as today.
  const ageDays = Math.max(0, Math.floor((now.getTime() - time) / msPerDay))

  return { recency: round2(0.5 ** (ageDays / halfLifeDays)), ageDays }
}

function describeWeight(signal: WorkSignal, source: WeightSource, weight: number) {
  if (source === 'signal') {
    return `Weight ${formatNumber(weight)} is set on this signal.`
  }
  if (source === 'category') {
    return `Weight ${formatNumber(weight)} comes from the category ${signal.category}.`
  }
  return 'Weight 1 is used because the category has no weight set.'
}

function describeRecency(
  halfLifeDays: number | null,
  recency: number,
  ageDays: number | null,
) {
  if (!halfLifeDays) {
    return 'Recency is off, so every mention counts the same.'
  }
  if (ageDays === null) {
    return 'Recency is 1 because this signal has no date.'
  }
  return `Recency ${formatNumber(recency)} because the last mention was ${formatCount(ageDays, 'day')} ago and a mention counts half as much after ${formatCount(halfLifeDays, 'day')}.`
}

export function scoreSignal(
  signal: WorkSignal,
  settings: ScoringSettings,
  now: Date,
): ScoreBreakdown {
  const fromCategory = categoryWeight(settings, signal.category)
  const weightSource: WeightSource =
    signal.weight !== undefined ? 'signal' : fromCategory !== undefined ? 'category' : 'default'
  const weight = round2(signal.weight ?? fromCategory ?? 1)
  const { recency, ageDays } = recencyFactor(signal.date, settings.halfLifeDays, now)
  const score = round2(signal.mentions * weight * recency)

  return {
    mentions: signal.mentions,
    weight,
    weightSource,
    recency,
    ageDays,
    score,
    formula: `${formatCount(signal.mentions, 'mention')} x weight ${formatNumber(weight)} x recency ${formatNumber(recency)} = ${formatNumber(score)}`,
    explanation: `${describeWeight(signal, weightSource, weight)} ${describeRecency(settings.halfLifeDays, recency, ageDays)}`,
  }
}

// Highest score first. Ties go to the signal with more mentions, then to the
// name, so the order never depends on how the list was stored.
export function rankSignals(
  signals: WorkSignal[],
  settings: ScoringSettings,
  now: Date,
): RankedSignal[] {
  return signals
    .map((signal) => ({ signal, breakdown: scoreSignal(signal, settings, now) }))
    .sort(
      (first, second) =>
        second.breakdown.score - first.breakdown.score ||
        second.signal.mentions - first.signal.mentions ||
        first.signal.name.localeCompare(second.signal.name),
    )
    .map((entry, index) => ({ ...entry, rank: index + 1 }))
}
