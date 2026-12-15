import { describe, expect, it } from 'vitest'
import { initialState } from '../../shared/signaldesk'
import { createSnapshot, maxSnapshotEntries, parseSnapshot } from './snapshot'

const [firstSignal, secondSignal] = initialState.signals
const [firstTask] = initialState.tasks

function snapshotText(fields: Record<string, unknown>) {
  return JSON.stringify({ exportedAt: '2026-12-15T10:00:00.000Z', ...fields })
}

describe('createSnapshot and parseSnapshot', () => {
  it('reads back what Export JSON writes', () => {
    const state = { ...initialState, importedBatchIds: ['sample-batch'] }
    const text = JSON.stringify(createSnapshot(state, new Date('2026-12-15T10:00:00Z')))

    expect(parseSnapshot(text)).toEqual({ ok: true, state })
  })

  it('accepts a file without importedBatchIds and treats it as no batches', () => {
    const result = parseSnapshot(snapshotText({ signals: [firstSignal], tasks: [] }))

    expect(result).toEqual({
      ok: true,
      state: { signals: [firstSignal], tasks: [], importedBatchIds: [] },
    })
  })

  it('refuses text that is not JSON', () => {
    expect(parseSnapshot('{not json')).toEqual({
      ok: false,
      error: 'The file is not valid JSON.',
    })
  })

  it('refuses JSON without signals and tasks lists', () => {
    const result = parseSnapshot(JSON.stringify({ signals: [] }))

    expect(result.ok).toBe(false)
    expect(!result.ok && result.error).toMatch(/"signals" list and a "tasks" list/)
  })

  it('names the first signal that is incomplete or out of range', () => {
    const missingField = parseSnapshot(
      snapshotText({ signals: [firstSignal, { ...secondSignal, category: 'Design' }], tasks: [] }),
    )
    const noMentions = parseSnapshot(
      snapshotText({ signals: [{ ...firstSignal, mentions: 0 }], tasks: [] }),
    )
    const blankSkill = parseSnapshot(
      snapshotText({ signals: [{ ...firstSignal, skill: '  ' }], tasks: [] }),
    )

    expect(!missingField.ok && missingField.error).toMatch(/^Signal 2 needs/)
    expect(!noMentions.ok && noMentions.error).toMatch(/^Signal 1 needs/)
    expect(!blankSkill.ok && blankSkill.error).toMatch(/^Signal 1 needs/)
  })

  it('names the first task with an unknown status', () => {
    const result = parseSnapshot(
      snapshotText({ signals: [], tasks: [firstTask, { ...firstTask, id: 99, status: 'Blocked' }] }),
    )

    expect(!result.ok && result.error).toMatch(/^Task 2 needs/)
  })

  it('refuses repeated ids and repeated skill names', () => {
    const repeatedSignalId = parseSnapshot(
      snapshotText({ signals: [firstSignal, { ...secondSignal, id: firstSignal.id }], tasks: [] }),
    )
    const repeatedTaskId = parseSnapshot(snapshotText({ signals: [], tasks: [firstTask, firstTask] }))
    const repeatedSkill = parseSnapshot(
      snapshotText({
        signals: [firstSignal, { ...secondSignal, skill: firstSignal.skill.toUpperCase() }],
        tasks: [],
      }),
    )

    expect(repeatedSignalId).toEqual({
      ok: false,
      error: `More than one signal uses id ${firstSignal.id}.`,
    })
    expect(repeatedTaskId).toEqual({
      ok: false,
      error: `More than one task uses id ${firstTask.id}.`,
    })
    expect(!repeatedSkill.ok && repeatedSkill.error).toMatch(/is listed more than once/)
  })

  it('refuses files past the size and entry limits', () => {
    const tooMany = Array.from({ length: maxSnapshotEntries + 1 }, (_, index) => ({
      ...firstTask,
      id: index + 1,
    }))

    expect(parseSnapshot(' '.repeat(1_000_001)).ok).toBe(false)
    expect(parseSnapshot(snapshotText({ signals: [], tasks: tooMany })).ok).toBe(false)
  })
})
