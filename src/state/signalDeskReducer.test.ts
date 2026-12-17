import { describe, expect, it } from 'vitest'
import {
  initialState,
  type SignalBatch,
  type SignalDeskState,
} from '../../shared/signaldesk'
import {
  findNewSignals,
  nextSignalId,
  signalDeskReducer,
  skillTakenByOther,
} from './signalDeskReducer'

function mentionsFor(state: SignalDeskState, signalId: number) {
  return state.signals.find((signal) => signal.id === signalId)?.mentions
}

const batch: SignalBatch = {
  id: 'test-batch',
  requirements: [
    {
      skill: 'react + typescript',
      category: 'Frontend',
      evidence: 'Seen again in a new planning source.',
      projectAngle: 'Keep the dashboard typed end to end.',
    },
    {
      skill: 'Accessibility',
      category: 'Quality',
      evidence: 'Usability checks mention keyboard support.',
      projectAngle: 'Test focus and labels.',
    },
  ],
}

describe('signalDeskReducer', () => {
  it('adds a signal with the next free id and one mention', () => {
    const newSignal = {
      skill: 'GraphQL',
      category: 'Backend' as const,
      evidence: 'Two project notes mention GraphQL APIs.',
      projectAngle: 'Add a typed GraphQL client to a later project.',
    }

    const state = signalDeskReducer(initialState, {
      type: 'signalAdded',
      signal: newSignal,
    })

    expect(state.signals[0]).toEqual({ ...newSignal, id: 6, mentions: 1 })
    expect(state.signals).toHaveLength(initialState.signals.length + 1)
  })

  it('adds a mention to one signal without touching the others', () => {
    const state = signalDeskReducer(initialState, { type: 'mentionAdded', signalId: 2 })

    expect(mentionsFor(state, 2)).toBe(8)
    expect(mentionsFor(state, 1)).toBe(9)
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

  it('imports new requirements and bumps skills that are already tracked', () => {
    const state = signalDeskReducer(initialState, { type: 'batchImported', batch })

    expect(mentionsFor(state, 1)).toBe(10)
    expect(state.signals[0]).toMatchObject({ id: 6, skill: 'Accessibility', mentions: 1 })
    expect(state.importedBatchIds).toEqual(['test-batch'])
  })

  it('keeps the evidence and project angle already tracked for a skill', () => {
    const state = signalDeskReducer(initialState, { type: 'batchImported', batch })
    const reactSignal = state.signals.find((signal) => signal.id === 1)

    expect(reactSignal?.evidence).toBe(initialState.signals[0].evidence)
    expect(reactSignal?.projectAngle).toBe(initialState.signals[0].projectAngle)
  })

  it('ignores a batch that was already imported', () => {
    const once = signalDeskReducer(initialState, { type: 'batchImported', batch })
    const twice = signalDeskReducer(once, { type: 'batchImported', batch })

    expect(twice).toBe(once)
  })

  it('leaves the previous state untouched', () => {
    const snapshot = JSON.stringify(initialState)

    signalDeskReducer(initialState, { type: 'mentionAdded', signalId: 1 })
    signalDeskReducer(initialState, { type: 'taskAdvanced', taskId: 5 })
    signalDeskReducer(initialState, { type: 'batchImported', batch })

    expect(JSON.stringify(initialState)).toBe(snapshot)
  })
})

describe('findNewSignals', () => {
  it('matches tracked skills case-insensitively', () => {
    const newSkills = findNewSignals(initialState.signals, batch.requirements).map(
      (requirement) => requirement.skill,
    )

    expect(newSkills).toEqual(['Accessibility'])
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
    skill: '  React with TypeScript ',
    category: 'Quality' as const,
    evidence: ' Typed props catch mistakes early. ',
    projectAngle: ' Type every component. ',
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
      skill: 'React with TypeScript',
      category: 'Quality',
      evidence: 'Typed props catch mistakes early.',
      projectAngle: 'Type every component.',
    })
    expect(state.signals.slice(1)).toEqual(initialState.signals.slice(1))
  })

  it('lets a signal change only the case of its own skill', () => {
    const state = signalDeskReducer(initialState, {
      type: 'signalEdited',
      signalId: 1,
      signal: { ...edit, skill: 'react + typescript' },
    })

    expect(state.signals[0].skill).toBe('react + typescript')
  })

  it('refuses an edit with a blank field, a skill another signal uses or an unknown id', () => {
    const refused = [
      { signalId: 1, signal: { ...edit, skill: '   ' } },
      { signalId: 1, signal: { ...edit, evidence: '' } },
      { signalId: 1, signal: { ...edit, projectAngle: ' ' } },
      { signalId: 1, signal: { ...edit, skill: 'rest INTEGRATION' } },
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

describe('skillTakenByOther', () => {
  it('compares case-insensitively and ignores the signal being edited', () => {
    expect(skillTakenByOther(initialState.signals, ' rest integration ')).toBe(true)
    expect(skillTakenByOther(initialState.signals, 'REST integration', 2)).toBe(false)
    expect(skillTakenByOther(initialState.signals, 'GraphQL')).toBe(false)
  })
})
