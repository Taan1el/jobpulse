import { describe, expect, it } from 'vitest'
import { initialState } from '../../shared/signaldesk'
import { createSnapshot, maxSnapshotEntries, parseSnapshot, snapshotText } from './snapshot'

const [firstSignal, secondSignal] = initialState.signals
const [firstTask] = initialState.tasks

function text(fields: Record<string, unknown>) {
  return JSON.stringify({
    version: 2,
    exportedAt: '2026-12-15T10:00:00.000Z',
    scoring: initialState.scoring,
    ...fields,
  })
}

function errorOf(result: ReturnType<typeof parseSnapshot>) {
  return result.ok ? undefined : result.error
}

describe('createSnapshot and parseSnapshot', () => {
  it('reads back what Export workspace writes, including scoring and optional fields', () => {
    const state = {
      ...initialState,
      signals: [
        { ...firstSignal, source: 'Support inbox', date: '2026-12-01', weight: 2.5 },
        secondSignal,
      ],
      scoring: { categories: initialState.scoring.categories, halfLifeDays: 45 },
    }

    const file = snapshotText(state, new Date('2026-12-15T10:00:00Z'))

    expect(parseSnapshot(file)).toEqual({ ok: true, state, migrated: false })
    expect(JSON.parse(file)).toMatchObject({
      app: 'signaldesk',
      version: 2,
      exportedAt: '2026-12-15T10:00:00.000Z',
    })
    expect(createSnapshot(state, new Date('2026-12-15T10:00:00Z')).signals).toBe(state.signals)
  })

  it('refuses text that is not JSON', () => {
    expect(parseSnapshot('{not json')).toEqual({
      ok: false,
      error: 'The file is not valid JSON.',
    })
  })

  it('reads a file that starts with a byte order mark', () => {
    const result = parseSnapshot(`\uFEFF${text({ signals: [firstSignal], tasks: [] })}`)

    expect(result.ok).toBe(true)
  })

  it('refuses JSON without signals and tasks lists', () => {
    expect(errorOf(parseSnapshot(JSON.stringify({ signals: [] })))).toBe(
      'tasks: expected a list of tasks, found nothing.',
    )
    expect(errorOf(parseSnapshot('[]'))).toMatch(/^file: expected an object/)
  })

  it('names the path and the expected value of the first bad signal', () => {
    const unknownCategory = parseSnapshot(
      text({ signals: [firstSignal, { ...secondSignal, category: 'Design' }], tasks: [] }),
    )
    const noMentions = parseSnapshot(text({ signals: [{ ...firstSignal, mentions: 0 }], tasks: [] }))
    const blankName = parseSnapshot(text({ signals: [{ ...firstSignal, name: '  ' }], tasks: [] }))
    const badDate = parseSnapshot(
      text({ signals: [{ ...firstSignal, date: '2026-02-30' }], tasks: [] }),
    )
    const badWeight = parseSnapshot(text({ signals: [{ ...firstSignal, weight: 0 }], tasks: [] }))

    expect(errorOf(unknownCategory)).toBe(
      'signals[1].category: expected one of Frontend, Backend, Product, Quality, found "Design".',
    )
    expect(errorOf(noMentions)).toBe(
      'signals[0].mentions: expected a whole number of at least 1, found 0.',
    )
    expect(errorOf(blankName)).toBe('signals[0].name: expected a name that is not blank, found "  ".')
    expect(errorOf(badDate)).toBe(
      'signals[0].date: expected a date written YYYY-MM-DD, found "2026-02-30".',
    )
    expect(errorOf(badWeight)).toBe(
      'signals[0].weight: expected a weight above 0 and at most 100, found 0.',
    )
  })

  it('names the first task with an unknown status', () => {
    const result = parseSnapshot(
      text({ signals: [], tasks: [firstTask, { ...firstTask, id: 99, status: 'Blocked' }] }),
    )

    expect(errorOf(result)).toBe(
      'tasks[1].status: expected Next, In progress or Done, found "Blocked".',
    )
  })

  it('refuses repeated ids and repeated names', () => {
    const repeatedSignalId = parseSnapshot(
      text({ signals: [firstSignal, { ...secondSignal, id: firstSignal.id }], tasks: [] }),
    )
    const repeatedTaskId = parseSnapshot(text({ signals: [], tasks: [firstTask, firstTask] }))
    const repeatedName = parseSnapshot(
      text({
        signals: [firstSignal, { ...secondSignal, name: firstSignal.name.toUpperCase() }],
        tasks: [],
      }),
    )

    expect(errorOf(repeatedSignalId)).toBe('signals[1].id: expected an id used once, found 1.')
    expect(errorOf(repeatedTaskId)).toBe('tasks[1].id: expected an id used once, found 1.')
    expect(errorOf(repeatedName)).toMatch(/^signals\[1\]\.name: expected a name used once/)
  })

  it('checks the scoring settings', () => {
    const duplicate = parseSnapshot(
      text({
        signals: [],
        tasks: [],
        scoring: {
          categories: [
            { name: 'Bugs', weight: 1 },
            { name: 'bugs', weight: 2 },
          ],
          halfLifeDays: null,
        },
      }),
    )
    const badHalfLife = parseSnapshot(
      text({
        signals: [],
        tasks: [],
        scoring: { categories: [{ name: 'Bugs', weight: 1 }], halfLifeDays: 0 },
      }),
    )

    expect(errorOf(duplicate)).toMatch(/^scoring\.categories\[1\]\.name: expected a category name used once/)
    expect(errorOf(badHalfLife)).toBe(
      'scoring.halfLifeDays: expected null or a whole number of days from 1 to 3650, found 0.',
    )
  })

  it('refuses a file from a newer version', () => {
    expect(errorOf(parseSnapshot(text({ version: 3, signals: [], tasks: [] })))).toMatch(
      /^version: this file is version 3, which is newer than this app reads/,
    )
  })

  it('refuses files past the size and entry limits', () => {
    const tooMany = Array.from({ length: maxSnapshotEntries + 1 }, (_, index) => ({
      ...firstTask,
      id: index + 1,
    }))

    expect(parseSnapshot(' '.repeat(1_000_001)).ok).toBe(false)
    expect(parseSnapshot(text({ signals: [], tasks: tooMany })).ok).toBe(false)
  })
})
