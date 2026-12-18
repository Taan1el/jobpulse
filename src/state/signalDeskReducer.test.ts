import { describe, expect, it } from 'vitest'
import { initialState, type SignalDeskState } from '../../shared/signaldesk'
import { previewMerge } from './merge'
import { nameTakenByOther, nextSignalId, signalDeskReducer } from './signalDeskReducer'

function mentionsFor(state: SignalDeskState, signalId: number) {
  return state.signals.find((signal) => signal.id === signalId)?.mentions
}

describe('signalDeskReducer', () => {
  it('adds a signal with the next free id, one mention and the given date', () => {
    const newSignal = {
      name: 'GraphQL',
      category: 'Backend',
      evidence: 'Two project notes mention GraphQL APIs.',
      nextStep: 'Add a typed GraphQL client to a later project.',
    }

    const state = signalDeskReducer(initialState, {
      type: 'signalAdded',
      signal: newSignal,
      date: '2026-12-18',
    })

    expect(state.signals[0]).toEqual({ ...newSignal, id: 6, mentions: 1, date: '2026-12-18' })
    expect(state.signals).toHaveLength(initialState.signals.length + 1)
  })

  it('adds a mention and records its date without touching the other signals', () => {
    const state = signalDeskReducer(initialState, {
      type: 'mentionAdded',
      signalId: 2,
      date: '2026-12-18',
    })

    expect(mentionsFor(state, 2)).toBe(8)
    expect(state.signals.find((signal) => signal.id === 2)?.date).toBe('2026-12-18')
    expect(mentionsFor(state, 1)).toBe(9)
    expect(state.signals.find((signal) => signal.id === 1)?.date).toBeUndefined()
  })

  it('cycles a task from Next to In progress to Done and back', () => {
    const advance = (state: SignalDeskState) =>
      signalDeskReducer(state, { type: 'taskAdvanced', taskId: 5 })
    const statusOf = (state: SignalDeskState) =>
      state.tasks.find((task) => task.id === 5)?.status

    const inProgress = advance(initialState)
    const done = advance(inProgress)
    const reopened = advance(done)

    expect([statusOf(inProgress), statusOf(done), statusOf(reopened)]).toEqual([
      'In progress',
      'Done',
      'Next',
    ])
  })

  it('leaves the previous state untouched', () => {
    const snapshot = JSON.stringify(initialState)

    signalDeskReducer(initialState, { type: 'mentionAdded', signalId: 1, date: '2026-12-18' })
    signalDeskReducer(initialState, { type: 'taskAdvanced', taskId: 5 })

    expect(JSON.stringify(initialState)).toBe(snapshot)
  })
})

describe('nextSignalId', () => {
  it('returns one more than the highest id', () => {
    const [first, second] = initialState.signals

    expect(nextSignalId([{ ...first, id: 41 }, { ...second, id: 7 }])).toBe(42)
  })

  it('starts at 1 for an empty list', () => {
    expect(nextSignalId([])).toBe(1)
  })
})

describe('editing and deleting', () => {
  const edit = {
    name: '  React with TypeScript ',
    category: 'Quality',
    evidence: ' Typed props catch mistakes early. ',
    nextStep: ' Type every component. ',
  }

  it('edits a signal, trims the text and keeps its id and mentions', () => {
    const state = signalDeskReducer(initialState, {
      type: 'signalEdited',
      signalId: 1,
      signal: edit,
    })

    expect(state.signals[0]).toEqual({
      id: 1,
      mentions: 9,
      name: 'React with TypeScript',
      category: 'Quality',
      evidence: 'Typed props catch mistakes early.',
      nextStep: 'Type every component.',
    })
    expect(state.signals.slice(1)).toEqual(initialState.signals.slice(1))
  })

  it('lets a signal change only the case of its own name', () => {
    const state = signalDeskReducer(initialState, {
      type: 'signalEdited',
      signalId: 1,
      signal: { ...edit, name: 'react + typescript' },
    })

    expect(state.signals[0].name).toBe('react + typescript')
  })

  it('lets the next step be empty', () => {
    const state = signalDeskReducer(initialState, {
      type: 'signalEdited',
      signalId: 1,
      signal: { ...edit, nextStep: ' ' },
    })

    expect(state.signals[0].nextStep).toBe('')
  })

  it('refuses an edit with a blank field, a name another signal uses or an unknown id', () => {
    const refused = [
      { signalId: 1, signal: { ...edit, name: '   ' } },
      { signalId: 1, signal: { ...edit, evidence: '' } },
      { signalId: 1, signal: { ...edit, name: 'rest INTEGRATION' } },
      { signalId: 99, signal: edit },
    ]

    for (const action of refused) {
      expect(signalDeskReducer(initialState, { type: 'signalEdited', ...action })).toBe(
        initialState,
      )
    }
  })

  it('deletes one signal and ignores an unknown id', () => {
    const state = signalDeskReducer(initialState, { type: 'signalDeleted', signalId: 2 })

    expect(state.signals.map((signal) => signal.id)).toEqual([1, 3, 4, 5])
    expect(state.tasks).toBe(initialState.tasks)
    expect(signalDeskReducer(initialState, { type: 'signalDeleted', signalId: 99 })).toBe(
      initialState,
    )
  })

  it('renames a task, keeps its status and refuses a blank title', () => {
    const state = signalDeskReducer(initialState, {
      type: 'taskRenamed',
      taskId: 3,
      title: '  Write reducer tests ',
    })

    expect(state.tasks[2]).toEqual({ ...initialState.tasks[2], title: 'Write reducer tests' })
    expect(
      signalDeskReducer(initialState, { type: 'taskRenamed', taskId: 3, title: '  ' }),
    ).toBe(initialState)
    expect(
      signalDeskReducer(initialState, { type: 'taskRenamed', taskId: 99, title: 'Other' }),
    ).toBe(initialState)
  })

  it('deletes one task and ignores an unknown id', () => {
    const state = signalDeskReducer(initialState, { type: 'taskDeleted', taskId: 1 })

    expect(state.tasks.map((task) => task.id)).toEqual([2, 3, 4, 5])
    expect(signalDeskReducer(initialState, { type: 'taskDeleted', taskId: 99 })).toBe(
      initialState,
    )
  })
})

describe('nameTakenByOther', () => {
  it('compares case-insensitively and ignores the signal being edited', () => {
    expect(nameTakenByOther(initialState.signals, ' rest integration ')).toBe(true)
    expect(nameTakenByOther(initialState.signals, 'REST integration', 2)).toBe(false)
    expect(nameTakenByOther(initialState.signals, 'GraphQL')).toBe(false)
  })
})

describe('queuing tasks from signals', () => {
  const [first, second] = initialState.signals
  const queued = (signals = [first, second]) =>
    signals.map(({ id, name, nextStep }) => ({ id, name, nextStep }))

  it('adds one task per signal in the order given, titled by the next step', () => {
    const state = signalDeskReducer(initialState, { type: 'tasksQueued', signals: queued() })

    expect(state.tasks.slice(-2)).toEqual([
      { id: 6, title: first.nextStep, requirement: first.name, status: 'Next', signalId: 1 },
      { id: 7, title: second.nextStep, requirement: second.name, status: 'Next', signalId: 2 },
    ])
  })

  it('falls back to the name when a signal has no next step', () => {
    const state = signalDeskReducer(initialState, {
      type: 'tasksQueued',
      signals: [{ id: 1, name: 'React + TypeScript', nextStep: '' }],
    })

    expect(state.tasks.at(-1)?.title).toBe('Follow up on React + TypeScript')
  })

  it('skips a signal that already has an open task and queues it again once that task is done', () => {
    const once = signalDeskReducer(initialState, { type: 'tasksQueued', signals: queued() })

    expect(signalDeskReducer(once, { type: 'tasksQueued', signals: queued() })).toBe(once)

    const advance = (state: SignalDeskState) =>
      signalDeskReducer(state, { type: 'taskAdvanced', taskId: 6 })
    const closed = advance(advance(once))
    const again = signalDeskReducer(closed, { type: 'tasksQueued', signals: queued([first]) })

    expect(again.tasks.at(-1)).toMatchObject({ id: 8, signalId: 1, status: 'Next' })
  })
})

describe('merging a CSV preview', () => {
  it('adds new rows at the top and replaces mentions on a match by name', () => {
    const preview = previewMerge(initialState, [
      { name: 'rest integration', category: 'Backend', mentions: 12, evidence: 'Updated count.' },
      { name: 'Search relevance', category: 'Product', mentions: 3, evidence: 'Two requests.' },
    ])
    const state = signalDeskReducer(initialState, { type: 'signalsMerged', preview })

    expect(state.signals[0]).toMatchObject({ id: 6, name: 'Search relevance', mentions: 3 })
    expect(state.signals.find((signal) => signal.id === 2)).toMatchObject({
      mentions: 12,
      evidence: 'Updated count.',
      nextStep: initialState.signals[1].nextStep,
    })
  })
})

describe('changing the scoring', () => {
  const scoring = {
    categories: [
      { name: 'Interface', weight: 2 },
      { name: 'Backend', weight: 1 },
      { name: 'Product', weight: 1 },
      { name: 'Quality', weight: 1 },
    ],
    halfLifeDays: 30,
  }

  it('renames a category on every signal that uses it', () => {
    const state = signalDeskReducer(initialState, {
      type: 'scoringChanged',
      scoring,
      renames: { Frontend: 'Interface' },
    })

    expect(state.scoring).toBe(scoring)
    expect(state.signals.filter((signal) => signal.category === 'Interface')).toHaveLength(2)
    expect(state.signals.some((signal) => signal.category === 'Frontend')).toBe(false)
  })

  it('refuses a change that leaves a signal in a category that no longer exists', () => {
    expect(
      signalDeskReducer(initialState, { type: 'scoringChanged', scoring, renames: {} }),
    ).toBe(initialState)
  })
})
