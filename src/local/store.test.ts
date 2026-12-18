import { describe, expect, it, vi } from 'vitest'
import { emptyState, initialState, type SignalDeskState } from '../../shared/signaldesk'
import { storageKey } from '../state/storage'
import {
  activeState,
  chooseMode,
  dispatchActive,
  dispatchWorkspace,
  getStoreState,
  initializeStore,
  markBackedUp,
  removeWorkspace,
  replaceWorkspace,
  resetSample,
  resetStoreForTests,
  settleStore,
} from './store'
import { loadMode, loadWorkspace, saveMode, saveWorkspace } from './workspace'

const added = { name: 'Dark mode', category: 'Request', evidence: 'Asked twice.', nextStep: '' }
const remote = { id: 1, name: 'REST integration', category: 'Topic', mentions: 2, evidence: 'Other tab.', nextStep: '' }
const add = { type: 'signalAdded', signal: added, date: '2026-12-18' } as const

// A new page load: the module state is forgotten, the saved data stays.
async function reload() {
  await settleStore()
  resetStoreForTests()
  await initializeStore()
}

// What version 1 saved in localStorage.
const legacy = {
  signals: [
    {
      id: 1,
      skill: 'Slow export',
      category: 'Backend',
      mentions: 4,
      evidence: 'Support tickets.',
      projectAngle: 'Profile it.',
    },
  ],
  tasks: [],
  importedBatchIds: [],
}

describe('workspace store', () => {
  it('starts on the sample data with an empty workspace', async () => {
    await initializeStore()

    expect(getStoreState()).toMatchObject({
      ready: true,
      mode: 'sample',
      saved: false,
      unbacked: false,
      unreadable: false,
    })
    expect(getStoreState().sample).toBe(initialState)
    expect(getStoreState().workspace).toEqual(emptyState())
  })

  it('keeps sample edits in memory only and resets them without touching the workspace', async () => {
    await initializeStore()
    dispatchActive(add)

    expect(getStoreState().sample.signals).toHaveLength(6)
    expect(await loadWorkspace()).toBeNull()

    dispatchWorkspace(add)
    await settleStore()
    resetSample()

    expect(getStoreState().sample).toBe(initialState)
    expect(getStoreState().workspace.signals).toHaveLength(1)
  })

  it('saves workspace changes and the mode, and restores both after a reload', async () => {
    await initializeStore()
    dispatchActive(add) // sample
    await chooseMode('workspace')
    dispatchActive(add) // workspace
    await settleStore()

    expect(await loadMode()).toBe('workspace')

    await reload()

    expect(getStoreState()).toMatchObject({ mode: 'workspace', saved: true, unbacked: true })
    expect(activeState().signals.map((signal) => signal.name)).toEqual(['Dark mode'])
    // The sample edit was never saved.
    expect(getStoreState().sample.signals).toHaveLength(5)
  })

  it('switches to the workspace when a change is applied to it from the sample view', async () => {
    await initializeStore()
    dispatchWorkspace(add)
    await settleStore()

    expect(getStoreState().mode).toBe('workspace')
    expect(await loadMode()).toBe('workspace')
  })

  it('ignores an action that changes nothing instead of saving or switching', async () => {
    await initializeStore()
    dispatchWorkspace({ type: 'signalDeleted', signalId: 99 })
    await settleStore()

    expect(getStoreState()).toMatchObject({ mode: 'sample', saved: false })
    expect(await loadWorkspace()).toBeNull()
  })

  it('tracks unsaved-to-file changes until the workspace is backed up', async () => {
    await initializeStore()
    await replaceWorkspace(emptyState())

    expect(getStoreState().unbacked).toBe(false)

    dispatchWorkspace(add)
    await settleStore()

    expect(getStoreState().unbacked).toBe(true)

    await markBackedUp()
    await reload()

    expect(getStoreState().unbacked).toBe(false)

    dispatchWorkspace({ type: 'signalDeleted', signalId: 1 })
    await settleStore()
    await reload()

    expect(getStoreState().unbacked).toBe(true)
  })

  it('clears the workspace but keeps the mode and the sample data', async () => {
    await initializeStore()
    dispatchWorkspace(add)
    await settleStore()
    await removeWorkspace()

    expect(getStoreState()).toMatchObject({ saved: false, unbacked: false, mode: 'workspace' })
    expect(getStoreState().workspace).toEqual(emptyState())
    expect(await loadWorkspace()).toBeNull()
  })
})

describe('moving data from localStorage', () => {
  it('moves version 1 data into the workspace, converted, then removes the old key', async () => {
    window.localStorage.setItem(storageKey, JSON.stringify(legacy))

    await initializeStore()

    const state = getStoreState()
    expect(state.mode).toBe('workspace')
    expect(state.saved).toBe(true)
    expect(state.notice).toBe('Signals saved by an earlier version were moved into your workspace.')
    expect(state.workspace.signals).toEqual([
      {
        id: 1,
        name: 'Slow export',
        category: 'Backend',
        mentions: 4,
        evidence: 'Support tickets.',
        nextStep: 'Profile it.',
      },
    ])
    expect(window.localStorage.getItem(storageKey)).toBeNull()

    // It is in IndexedDB now, so a reload finds it there.
    await reload()
    expect(getStoreState().workspace.signals[0].name).toBe('Slow export')
    expect(getStoreState().notice).toBe('')
  })

  it('drops an untouched copy of the sample data without moving it', async () => {
    window.localStorage.setItem(
      storageKey,
      JSON.stringify({
        signals: initialState.signals.map(({ name, nextStep, ...signal }) => ({
          ...signal,
          skill: name,
          projectAngle: nextStep,
        })),
        tasks: initialState.tasks,
      }),
    )

    await initializeStore()

    expect(getStoreState()).toMatchObject({ mode: 'sample', saved: false, notice: '' })
    expect(window.localStorage.getItem(storageKey)).toBeNull()
  })

  it('leaves data it cannot read in place and says so', async () => {
    window.localStorage.setItem(storageKey, '{"signals": [{}], "tasks": []}')

    await initializeStore()

    expect(getStoreState().mode).toBe('sample')
    expect(getStoreState().notice).toMatch(/^Data saved by an earlier version could not be read \(signals\[0\]\.id/)
    expect(window.localStorage.getItem(storageKey)).not.toBeNull()
  })

  it('does not move old data over a workspace that is already saved', async () => {
    await saveWorkspace({ version: 2, state: emptyState(), unbacked: false }, { mode: 'workspace' })
    window.localStorage.setItem(storageKey, JSON.stringify(legacy))

    await initializeStore()

    expect(getStoreState().workspace.signals).toEqual([])
    expect(window.localStorage.getItem(storageKey)).not.toBeNull()
  })
})

describe('a saved workspace that cannot be read', () => {
  async function saveBroken(record: unknown) {
    await saveWorkspace(record, { mode: 'workspace' })
  }

  it('says so, keeps the record and refuses changes until it is cleared', async () => {
    await saveBroken({ version: 2, state: { signals: 'oops', tasks: [] }, unbacked: false })

    await initializeStore()

    const state = getStoreState()
    expect(state).toMatchObject({ ready: true, unreadable: true, mode: 'workspace' })
    expect(state.error).toBe(
      'The workspace saved in this browser cannot be read (signals: expected a list of signals, found "oops"). Clear it to start again, or import a file to replace it.',
    )

    dispatchWorkspace(add)
    await settleStore()
    expect((await loadWorkspace<{ state: unknown }>())?.data.state).toEqual({ signals: 'oops', tasks: [] })

    await removeWorkspace()

    expect(getStoreState()).toMatchObject({ unreadable: false, error: '', saved: false })
    dispatchWorkspace(add)
    await settleStore()
    expect(getStoreState().workspace.signals).toHaveLength(1)
  })

  it('reports an unknown record format and lets an import replace it', async () => {
    await saveBroken({ version: 9, data: {} })

    await initializeStore()

    expect(getStoreState().error).toMatch(/saved in a format this version does not know/)

    const next: SignalDeskState = { ...emptyState(), signals: initialState.signals }
    await replaceWorkspace(next)

    expect(getStoreState()).toMatchObject({ unreadable: false, error: '', saved: true, unbacked: false })
    expect(getStoreState().workspace.signals).toHaveLength(5)
  })
})

describe('more than one tab', () => {
  it('shows the other tab\'s version and says so when it saves', async () => {
    await initializeStore()
    await replaceWorkspace(emptyState())

    // Another tab saves a change with the revision this tab already has.
    const saved = await loadWorkspace()
    const other = { ...emptyState(), signals: [remote] }
    await saveWorkspace({ version: 2, state: other, unbacked: true }, { expectedRevision: saved?.revision })

    await vi.waitFor(() => expect(getStoreState().workspace.signals).toHaveLength(1))
    expect(getStoreState().notice).toBe(
      'Another tab changed this workspace. This tab now shows the latest saved version.',
    )
  })

  it('refuses to overwrite a newer save and shows the newer one instead', async () => {
    await initializeStore()
    await replaceWorkspace(emptyState())
    const saved = await loadWorkspace()

    // The other tab saves, but this tab has not heard about it yet.
    const other = { ...emptyState(), signals: [remote] }
    await saveWorkspace({ version: 2, state: other, unbacked: true }, { expectedRevision: saved?.revision })
    dispatchWorkspace(add)
    await settleStore()

    expect(getStoreState().workspace.signals.map((signal) => signal.name)).toEqual(['REST integration'])
    expect(getStoreState().notice).toMatch(/^The workspace changed in another tab, so your last change was not saved|^Another tab changed this workspace/)
    expect((await loadWorkspace<{ state: SignalDeskState }>())?.data.state.signals).toHaveLength(1)
  })

  it('keeps the mode when another tab only saved data', async () => {
    await initializeStore()
    await saveMode('sample')

    expect(await loadMode()).toBe('sample')
  })
})
