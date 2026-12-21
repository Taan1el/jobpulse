import { emptyState, initialState, type SignalDeskState } from '../../shared/signaldesk'
import { parseState } from '../state/migrate'
import { signalDeskReducer, type SignalDeskAction } from '../state/signalDeskReducer'
import { readLegacyState, removeLegacyState } from '../state/storage'
import { describeStorageError, saveFailureMessage } from './storageErrors'
import {
  clearWorkspace,
  loadMode,
  loadWorkspace,
  saveMode,
  saveWorkspace,
  SavedWorkspaceError,
  subscribeToOtherTabs,
  WorkspaceConflictError,
  resetWorkspaceDatabase,
  type WorkspaceMode,
} from './workspace'

export type { WorkspaceMode } from './workspace'

// What is saved in the workspace record. unbacked is true while the saved
// data has changes that no exported file holds, and drives the backup reminder.
type StoredWorkspace = {
  version: 2
  state: unknown
  unbacked: boolean
}

export type StoreState = {
  ready: boolean
  mode: WorkspaceMode
  // The sample data is kept in memory only; Reset sample data restores it.
  sample: SignalDeskState
  workspace: SignalDeskState
  // A workspace record with data is saved in this browser.
  saved: boolean
  unbacked: boolean
  // Set when the saved workspace exists but cannot be read.
  unreadable: boolean
  // Whether the browser agreed to keep the saved workspace. Stays unknown when the browser cannot be asked.
  persistence: 'unknown' | 'granted' | 'denied'
  notice: string
  error: string
}

function freshState(): StoreState {
  return {
    ready: false,
    mode: 'sample',
    sample: initialState,
    workspace: emptyState(),
    saved: false,
    unbacked: false,
    unreadable: false,
    persistence: 'unknown',
    notice: '',
    error: '',
  }
}

let state = freshState()
let revision = 0
let initialization: Promise<void> | undefined
let stopListening: (() => void) | undefined
let writes: Promise<void> = Promise.resolve()
// The message shown for the last failed save, so a later good save can take it down.
let saveError = ''
// Persistent storage is requested once, after the first save that works.
let persistenceAsked = false
const listeners = new Set<() => void>()
// Work started by another tab's save or by a persistence request, so tests can wait for it to finish.
const following = new Set<Promise<void>>()

function track(task: Promise<void>) {
  const tracked = task.finally(() => following.delete(tracked))
  following.add(tracked)
}

export function subscribeStore(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** A new object whenever anything changes, so it works with useSyncExternalStore. */
export function getStoreState() {
  return state
}

export function activeState(current: StoreState = state) {
  return current.mode === 'workspace' ? current.workspace : current.sample
}

function publish(patch: Partial<StoreState>) {
  state = { ...state, ...patch }
  listeners.forEach((listener) => listener())
}

const describeError = describeStorageError

const unreadableMessage = (detail: string) =>
  `The workspace saved in this browser cannot be read (${detail}). Clear it to start again, or import a file to replace it.`

function restore(record: StoredWorkspace) {
  if (!record || typeof record !== 'object' || record.version !== 2) {
    throw new SavedWorkspaceError(
      unreadableMessage('it was saved in a format this version does not know'),
    )
  }
  const result = parseState(record.state)
  if (!result.ok) {
    throw new SavedWorkspaceError(unreadableMessage(result.error.replace(/\.$/, '')))
  }
  return { workspace: result.state, unbacked: record.unbacked === true }
}

/**
 * Asks the browser once to keep the workspace when storage runs low, and records
 * the answer. Browsers without the Storage API are left alone.
 */
function requestPersistence() {
  track(askForPersistence())
}

async function askForPersistence() {
  const storage = typeof navigator === 'undefined' ? undefined : navigator.storage
  if (persistenceAsked || !storage || typeof storage.persist !== 'function') {
    return
  }
  persistenceAsked = true
  try {
    const granted = (await storage.persisted?.()) || (await storage.persist())
    publish({ persistence: granted ? 'granted' : 'denied' })
  } catch {
    // The answer stays unknown and nothing is shown.
  }
}

// A workspace that was already protected on an earlier visit says so without asking again.
function showExistingPersistence() {
  track(readExistingPersistence())
}

async function readExistingPersistence() {
  const storage = typeof navigator === 'undefined' ? undefined : navigator.storage
  if (!state.saved || !storage || typeof storage.persisted !== 'function') {
    return
  }
  try {
    if (await storage.persisted()) {
      publish({ persistence: 'granted' })
    }
  } catch {
    // The answer stays unknown and nothing is shown.
  }
}

function toRecord(workspace: SignalDeskState, unbacked: boolean): StoredWorkspace {
  return { version: 2, state: workspace, unbacked }
}

// ready is false while the first load is still moving old data, so the page
// does not flash the sample data before it shows the workspace.
async function readAll(ready = true) {
  const [mode, saved] = await Promise.all([loadMode(), loadWorkspace<StoredWorkspace>()])

  if (!saved) {
    revision = 0
    publish({ ready, mode, workspace: emptyState(), saved: false, unbacked: false })
    return
  }

  const restored = restore(saved.data)
  revision = saved.revision
  publish({
    ready,
    mode,
    workspace: restored.workspace,
    saved: true,
    unbacked: restored.unbacked,
    unreadable: false,
  })
}

// Earlier versions kept the whole state in localStorage. Anything that is not
// just the untouched sample data moves into the workspace once; the old copy is
// removed only after the workspace was written.
async function moveLegacyData() {
  const legacy = readLegacyState()

  if (legacy.status === 'none') {
    return
  }
  if (legacy.status === 'unreadable') {
    publish({
      notice: `Data saved by an earlier version could not be read (${legacy.reason.replace(/\.$/, '')}). It was left in this browser untouched.`,
    })
    return
  }

  const sameAsSample =
    JSON.stringify(legacy.state.signals) === JSON.stringify(initialState.signals) &&
    JSON.stringify(legacy.state.tasks) === JSON.stringify(initialState.tasks)

  if (!sameAsSample) {
    revision = await saveWorkspace(toRecord(legacy.state, true), { mode: 'workspace' })
    publish({
      mode: 'workspace',
      workspace: legacy.state,
      saved: true,
      unbacked: true,
      notice: 'Signals saved by an earlier version were moved into your workspace.',
    })
    requestPersistence()
  }
  removeLegacyState()
}

async function followOtherTab() {
  try {
    const before = revision
    await readAll()
    if (revision !== before) {
      publish({
        notice:
          'Another tab changed this workspace. This tab now shows the latest saved version.',
      })
    }
  } catch (error) {
    publish({ unreadable: true, error: describeError(error, unreadableMessage('unknown problem')) })
  }
}

function follow() {
  track(followOtherTab())
}

export function initializeStore() {
  initialization ??= (async () => {
    try {
      await readAll(false)
    } catch (error) {
      if (error instanceof SavedWorkspaceError) {
        // The saved workspace stays untouched until the person clears or replaces it.
        publish({
          ready: true,
          mode: await loadMode().catch(() => 'sample' as const),
          unreadable: true,
          error: error.message,
        })
        stopListening ??= subscribeToOtherTabs(follow)
        return
      }
      throw error
    }
    if (!state.saved) {
      await moveLegacyData()
    }
    publish({ ready: true })
    stopListening ??= subscribeToOtherTabs(follow)
    showExistingPersistence()
  })().catch((error: unknown) => {
    initialization = undefined
    publish({
      ready: true,
      error: describeError(
        error,
        'Browser storage is unavailable. Your work is kept for this visit only, so export a file before you leave.',
      ),
    })
  })
  return initialization
}

function persist(workspace: SignalDeskState, unbacked: boolean) {
  writes = writes.then(async () => {
    try {
      revision = await saveWorkspace(toRecord(workspace, unbacked), {
        expectedRevision: revision,
      })
    } catch (error) {
      if (error instanceof WorkspaceConflictError) {
        await readAll().catch(() => undefined)
        publish({
          notice:
            'The workspace changed in another tab, so your last change was not saved. The latest saved version is shown.',
        })
        return
      }
      saveError = saveFailureMessage(error)
      publish({ error: saveError })
      return
    }
    requestPersistence()
    // A later save that works means the earlier failure no longer applies.
    if (saveError && state.error === saveError) {
      publish({ error: '' })
    }
    saveError = ''
  })
  return writes
}

/** Resolves once every save started so far has finished. */
export function settleWrites() {
  return writes
}

/** Resolves once loading, saving and following other tabs have all finished. */
export async function settleStore() {
  await Promise.allSettled([initialization, writes, ...following])
}

/** Applies an action to the data on screen: the sample data or the workspace. */
export function dispatchActive(action: SignalDeskAction) {
  if (state.mode === 'sample') {
    publish({ sample: signalDeskReducer(state.sample, action) })
    return
  }
  dispatchWorkspace(action)
}

/** Applies an action to the workspace, switching to it first. */
export function dispatchWorkspace(action: SignalDeskAction) {
  if (state.unreadable) {
    return
  }
  const next = signalDeskReducer(state.workspace, action)
  if (next === state.workspace) {
    return
  }
  const switching = state.mode !== 'workspace'
  publish({ mode: 'workspace', workspace: next, saved: true, unbacked: true, notice: '' })
  if (switching) {
    void saveMode('workspace').catch(() => undefined)
  }
  void persist(next, true)
}

export async function chooseMode(mode: WorkspaceMode) {
  await initializeStore()
  await saveMode(mode)
  publish({ mode, notice: '' })
}

/** Replaces the workspace with imported data. The file it came from is the backup. */
export async function replaceWorkspace(next: SignalDeskState) {
  await initializeStore()
  await writes
  // An explicit import may replace a workspace that cannot be read.
  revision = await saveWorkspace(toRecord(next, false), { mode: 'workspace' })
  publish({
    mode: 'workspace',
    workspace: next,
    saved: true,
    unbacked: false,
    unreadable: false,
    error: '',
    notice: '',
  })
  requestPersistence()
}

/** Records that the workspace was written to a file, so the backup reminder goes away. */
export async function markBackedUp() {
  await initializeStore()
  await writes
  if (!state.saved || state.unreadable || !state.unbacked) {
    return
  }
  try {
    revision = await saveWorkspace(toRecord(state.workspace, false), {
      expectedRevision: revision,
    })
    publish({ unbacked: false })
  } catch (error) {
    if (error instanceof WorkspaceConflictError) {
      await readAll().catch(() => undefined)
    }
    throw error
  }
}

export async function removeWorkspace() {
  await initializeStore()
  await writes
  revision = await clearWorkspace()
  publish({
    workspace: emptyState(),
    saved: false,
    unbacked: false,
    unreadable: false,
    error: '',
    notice: '',
  })
}

export function resetSample() {
  publish({ sample: initialState })
}

export function dismissNotice() {
  if (state.notice) {
    publish({ notice: '' })
  }
}

/** Test helper: forgets everything this module holds so a test starts clean. */
export function resetStoreForTests() {
  stopListening?.()
  stopListening = undefined
  initialization = undefined
  writes = Promise.resolve()
  saveError = ''
  persistenceAsked = false
  revision = 0
  state = freshState()
  resetWorkspaceDatabase()
  listeners.forEach((listener) => listener())
}
