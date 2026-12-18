import { describe, expect, it } from 'vitest'
import type { ScoringSettings, WorkSignal } from '../../shared/signaldesk'
import {
  categoryWeight,
  parseIsoDate,
  rankSignals,
  recencyFactor,
  round2,
  scoreSignal,
} from './scoring'

const now = new Date('2026-12-18T12:00:00Z')

const scoring: ScoringSettings = {
  categories: [
    { name: 'Backend', weight: 1.5 },
    { name: 'Product', weight: 1 },
  ],
  halfLifeDays: null,
}

function signal(fields: Partial<WorkSignal> & Pick<WorkSignal, 'id' | 'name'>): WorkSignal {
  return { category: 'Backend', mentions: 1, evidence: 'Note.', nextStep: '', ...fields }
}

describe('scoreSignal', () => {
  it('rounds recency and the score to two decimals', () => {
    // 5 days old with a 15 day half-life: 0.5 ^ (5 / 15) = 0.7937, shown as 0.79.
    const result = scoreSignal(
      signal({ id: 1, name: 'Slow exports', mentions: 12, date: '2026-12-13' }),
      { ...scoring, halfLifeDays: 15 },
      now,
    )

    expect(result.weight).toBe(1.5)
    expect(result.recency).toBe(0.79)
    expect(result.score).toBe(14.22)
    expect(result.formula).toBe('12 mentions x weight 1.5 x recency 0.79 = 14.22')
  })

  it('pins the formula text: 12 mentions x weight 1.5 x recency 0.8 = 14.4', () => {
    // 10 days old with a 31 day half-life: 0.5 ^ (10 / 31) = 0.7997, shown as 0.8.
    const result = scoreSignal(
      signal({ id: 1, name: 'Slow exports', mentions: 12, date: '2026-12-08' }),
      { ...scoring, halfLifeDays: 31 },
      now,
    )

    expect(result.recency).toBe(0.8)
    expect(result.formula).toBe('12 mentions x weight 1.5 x recency 0.8 = 14.4')
    expect(result.explanation).toBe(
      'Weight 1.5 comes from the category Backend. Recency 0.8 because the last mention was 10 days ago and a mention counts half as much after 31 days.',
    )
  })

  it('uses the weight set on the signal before the category weight', () => {
    const result = scoreSignal(signal({ id: 1, name: 'A', mentions: 4, weight: 3 }), scoring, now)

    expect(result).toMatchObject({ weight: 3, weightSource: 'signal', score: 12 })
    expect(result.explanation).toMatch(/^Weight 3 is set on this signal\./)
  })

  it('falls back to weight 1 for a category without a weight', () => {
    const result = scoreSignal(signal({ id: 1, name: 'A', category: 'Other', mentions: 3 }), scoring, now)

    expect(result).toMatchObject({ weight: 1, weightSource: 'default', score: 3 })
    expect(result.formula).toBe('3 mentions x weight 1 x recency 1 = 3')
  })

  it('says the singular for one mention and explains that recency is off', () => {
    const result = scoreSignal(signal({ id: 1, name: 'A', category: 'Product' }), scoring, now)

    expect(result.formula).toBe('1 mention x weight 1 x recency 1 = 1')
    expect(result.explanation).toContain('Recency is off')
  })

  it('keeps the numbers in the formula consistent with the score', () => {
    const result = scoreSignal(
      signal({ id: 1, name: 'A', mentions: 7, weight: 1.35, date: '2026-11-01' }),
      { ...scoring, halfLifeDays: 20 },
      now,
    )

    expect(round2(result.mentions * result.weight * result.recency)).toBe(result.score)
  })
})

describe('recencyFactor', () => {
  it('is 1 when recency is off or the signal has no date', () => {
    expect(recencyFactor('2020-01-01', null, now)).toEqual({ recency: 1, ageDays: null })
    expect(recencyFactor(undefined, 30, now)).toEqual({ recency: 1, ageDays: null })
  })

  it('halves after one half-life and again after two', () => {
    expect(recencyFactor('2026-11-18', 30, now).recency).toBe(0.5)
    expect(recencyFactor('2026-10-19', 30, now).recency).toBe(0.25)
  })

  it('counts a date in the future as today', () => {
    expect(recencyFactor('2027-01-01', 30, now)).toEqual({ recency: 1, ageDays: 0 })
  })
})

describe('parseIsoDate', () => {
  it('accepts real calendar dates only', () => {
    expect(parseIsoDate('2026-12-18')).toBe(Date.UTC(2026, 11, 18))
    expect(parseIsoDate('2028-02-29')).toBeDefined()
    expect(parseIsoDate('2026-02-29')).toBeUndefined()
    expect(parseIsoDate('2026-13-01')).toBeUndefined()
    expect(parseIsoDate('18/12/2026')).toBeUndefined()
  })
})

describe('categoryWeight and rankSignals', () => {
  it('finds a category weight ignoring case', () => {
    expect(categoryWeight(scoring, 'backend')).toBe(1.5)
    expect(categoryWeight(scoring, 'Other')).toBeUndefined()
  })

  it('ranks by score, then mentions, then name, and numbers the ranks from 1', () => {
    const signals = [
      signal({ id: 1, name: 'Zeta', category: 'Product', mentions: 6 }),
      signal({ id: 2, name: 'Alpha', category: 'Backend', mentions: 4 }),
      signal({ id: 3, name: 'Beta', category: 'Product', mentions: 3, weight: 2 }),
      signal({ id: 4, name: 'Gamma', category: 'Product', mentions: 2 }),
    ]

    const ranked = rankSignals(signals, scoring, now)

    // Alpha, Beta and Zeta all score 6; Zeta has the most mentions, then Alpha before Beta by name.
    expect(ranked.map(({ signal: item }) => item.name)).toEqual(['Zeta', 'Alpha', 'Beta', 'Gamma'])
    expect(ranked.map(({ rank }) => rank)).toEqual([1, 2, 3, 4])
  })
})
