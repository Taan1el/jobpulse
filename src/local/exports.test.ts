import { describe, expect, it } from 'vitest'
import { emptyState, type SignalDeskState } from '../../shared/signaldesk'
import { applyMerge, previewMerge } from '../state/merge'
import { parseSnapshot, snapshotText } from '../state/snapshot'
import { parseSignalCsv, tokenizeCsv } from './csv'
import { rankingCsv } from './exports'

const now = new Date('2026-12-18T12:00:00Z')

const state: SignalDeskState = {
  signals: [
    {
      id: 1,
      name: 'Slow export',
      category: 'Issue',
      mentions: 12,
      evidence: 'Two tickets, "urgent"',
      nextStep: 'Profile it',
      source: 'Support inbox',
      date: '2026-12-08',
    },
    {
      id: 2,
      name: '=Dark mode',
      category: 'Request',
      mentions: 5,
      evidence: 'Line one\r\nline two',
      nextStep: '',
      weight: 3,
    },
    { id: 3, name: 'Weekly report', category: 'Idea', mentions: 4, evidence: 'Asked twice', nextStep: '' },
  ],
  tasks: [
    { id: 1, title: 'Profile the export', requirement: 'Slow export', status: 'Next', signalId: 1 },
    { id: 2, title: 'Plan the report', requirement: 'Weekly report', status: 'Done' },
  ],
  scoring: {
    categories: [
      { name: 'Issue', weight: 1.5 },
      { name: 'Request', weight: 1 },
      { name: 'Idea', weight: 0.5 },
    ],
    halfLifeDays: 31,
  },
}

describe('rankingCsv', () => {
  it('writes the ranking best first with the applied numbers and the formula', () => {
    const text = rankingCsv(state, now)
    const { records } = tokenizeCsv(text)

    expect(text.startsWith('﻿')).toBe(true)
    expect(records[0].cells).toEqual([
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
    ])
    // The weight set on a signal ranks it first: 5 x 3 = 15, then 12 x 1.5 x 0.8 = 14.4.
    expect(records[1].cells).toEqual([
      '1',
      "'=Dark mode",
      'Request',
      '5',
      'Line one\r\nline two',
      '',
      '',
      '3',
      '3',
      '1',
      '15',
      '5 mentions x weight 3 x recency 1 = 15',
    ])
    expect(records[2].cells.slice(0, 4)).toEqual(['2', 'Slow export', 'Issue', '12'])
    expect(records[2].cells.slice(7)).toEqual([
      '',
      '1.5',
      '0.8',
      '14.4',
      '12 mentions x weight 1.5 x recency 0.8 = 14.4',
    ])
    expect(records[3].cells[10]).toBe('2')
  })

  it('reads back through Import CSV: same signals, nothing changed on a second merge', () => {
    const parsed = parseSignalCsv(rankingCsv(state, now))

    expect(parsed.ok).toBe(true)
    if (!parsed.ok) return
    // The columns that only describe the ranking are named as not read.
    expect(parsed.ignoredColumns).toEqual(['rank', 'applied_weight', 'recency', 'score', 'formula'])
    expect(parsed.skipped).toEqual([])

    const into = { ...emptyState(), scoring: state.scoring }
    const merged = applyMerge(into, previewMerge(into, parsed.rows))
    const byName = (name: string) => merged.signals.find((signal) => signal.name === name)

    expect(merged.signals).toHaveLength(3)
    expect(byName('=Dark mode')).toMatchObject({
      category: 'Request',
      mentions: 5,
      evidence: 'Line one\r\nline two',
      weight: 3,
    })
    expect(byName('Slow export')).toMatchObject({
      mentions: 12,
      evidence: 'Two tickets, "urgent"',
      source: 'Support inbox',
      date: '2026-12-08',
    })
    // A signal without its own weight stays without one: applied_weight is not read back.
    expect(byName('Weekly report')).not.toHaveProperty('weight')

    const again = previewMerge(merged, parsed.rows)
    expect(again.added).toEqual([])
    expect(again.updated).toEqual([])
    expect(again.unchanged).toHaveLength(3)
  })
})

describe('workspace export', () => {
  it('reads back through the snapshot import with every field intact', () => {
    const text = snapshotText(state, now)

    expect(parseSnapshot(text)).toEqual({ ok: true, state, migrated: false })
  })

  it('writes the tasks, the scoring settings and a version', () => {
    const file = JSON.parse(snapshotText(state, now))

    expect(file).toMatchObject({
      app: 'signaldesk',
      version: 2,
      exportedAt: '2026-12-18T12:00:00.000Z',
      scoring: state.scoring,
      tasks: state.tasks,
    })
  })
})
