import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import {
  referenceProfiles,
  type ProjectTask,
  type ScoringSettings,
  type SignalSortOption,
  type WorkSignal,
} from '../shared/signaldesk'
import {
  CsvImportDialog,
  DataPanel,
  Header,
  ProjectQueue,
  ReferenceMatrix,
  ScoringPanel,
  SignalDetail,
  SignalForm,
  SignalList,
  SummaryGrid,
  WorkspaceBar,
} from './components'
import { rankingCsv } from './local/exports'
import { downloadFile, readFileText } from './local/files'
import { describeStorageError } from './local/storageErrors'
import {
  activeState,
  chooseMode,
  dismissNotice,
  dispatchActive,
  dispatchWorkspace,
  getStoreState,
  initializeStore,
  markBackedUp,
  removeWorkspace,
  replaceWorkspace,
  resetSample,
  subscribeStore,
  type WorkspaceMode,
} from './local/store'
import type { MergePreview } from './state/merge'
import { rankSignals, toIsoDate } from './state/scoring'
import { type NewSignal } from './state/signalDeskReducer'
import { maxSnapshotBytes, parseSnapshot, snapshotText } from './state/snapshot'
import { formatCount } from './utils/pluralize'
import './App.css'

const statusMessageDuration = 3500

// A fresh id per message restarts the dismiss timer even when the text repeats.
type StatusMessage = {
  id: number
  text: string
}

function describeFailure(error: unknown) {
  return describeStorageError(error, 'The action failed. Nothing was changed.')
}

function App() {
  const store = useSyncExternalStore(subscribeStore, getStoreState, getStoreState)
  const state = activeState(store)
  const [activeCategory, setActiveCategory] = useState('All')
  const [searchQuery, setSearchQuery] = useState('')
  const [sortOption, setSortOption] = useState<SignalSortOption>('score')
  const [selectedSignalId, setSelectedSignalId] = useState<number>()
  const [statusMessage, setStatusMessage] = useState<StatusMessage | null>(null)
  const [importError, setImportError] = useState<string | null>(null)
  const [importingCsv, setImportingCsv] = useState(false)
  const [busy, setBusy] = useState(false)
  const [actionError, setActionError] = useState('')

  useEffect(() => {
    void initializeStore()
  }, [])

  useEffect(() => {
    if (!statusMessage) {
      return
    }

    const timeoutId = window.setTimeout(
      () => setStatusMessage(null),
      statusMessageDuration,
    )

    return () => window.clearTimeout(timeoutId)
  }, [statusMessage])

  function showToast(text: string) {
    setStatusMessage({ id: Date.now(), text })
  }

  const now = new Date()
  const today = toIsoDate(now)
  const categoryNames = state.scoring.categories.map((category) => category.name)
  const categoryFilter =
    activeCategory === 'All' || categoryNames.includes(activeCategory) ? activeCategory : 'All'

  const ranked = rankSignals(state.signals, state.scoring, now)

  const filteredSignals = useMemo(() => {
    let result = ranked

    if (categoryFilter !== 'All') {
      result = result.filter(({ signal }) => signal.category === categoryFilter)
    }

    if (searchQuery.trim()) {
      const query = searchQuery.trim().toLowerCase()
      result = result.filter(
        ({ signal }) =>
          signal.name.toLowerCase().includes(query) ||
          signal.category.toLowerCase().includes(query) ||
          signal.evidence.toLowerCase().includes(query) ||
          signal.nextStep.toLowerCase().includes(query) ||
          (signal.source ?? '').toLowerCase().includes(query),
      )
    }

    const sorted = [...result]
    if (sortOption === 'mentions') {
      sorted.sort(
        (first, second) =>
          second.signal.mentions - first.signal.mentions || first.rank - second.rank,
      )
    } else if (sortOption === 'alphabetical') {
      sorted.sort((first, second) => first.signal.name.localeCompare(second.signal.name))
    }

    return sorted
    // ranked is rebuilt on every render from the state, scoring and the clock.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [categoryFilter, searchQuery, sortOption, state.signals, state.scoring])

  const selected = ranked.find(({ signal }) => signal.id === selectedSignalId) ?? ranked[0]

  const totalMentions = state.signals.reduce(
    (total, signal) => total + signal.mentions,
    0,
  )
  const maxScore = Math.max(0.01, ...ranked.map(({ breakdown }) => breakdown.score))
  const closedTaskCount = state.tasks.filter((task) => task.status === 'Done').length
  const trackedNames = state.signals.map((signal) => signal.name)
  const workspaceHasData =
    store.workspace.signals.length > 0 || store.workspace.tasks.length > 0

  function addSignal(signal: NewSignal) {
    dispatchActive({ type: 'signalAdded', signal, date: today })
    showToast(`Added signal: "${signal.name}"`)
  }

  function increaseMention(signalId: number) {
    const signal = state.signals.find((item) => item.id === signalId)

    if (!signal) {
      return
    }

    dispatchActive({ type: 'mentionAdded', signalId, date: today })
    showToast(`Incremented mentions for ${signal.name}`)
  }

  function advanceTask(taskId: number) {
    dispatchActive({ type: 'taskAdvanced', taskId })
  }

  function saveSignal(signalId: number, signal: NewSignal) {
    dispatchActive({ type: 'signalEdited', signalId, signal })
    showToast(`Saved changes to "${signal.name}"`)
  }

  function deleteSignal(signal: WorkSignal) {
    const confirmed = window.confirm(
      `Delete "${signal.name}" and its ${formatCount(signal.mentions, 'mention')}? This cannot be undone. Export first if you want to keep it.`,
    )
    if (!confirmed) {
      return false
    }

    dispatchActive({ type: 'signalDeleted', signalId: signal.id })
    // The detail panel falls back to the top-ranked signal.
    setSelectedSignalId(undefined)
    showToast(`Deleted signal: "${signal.name}"`)
    return true
  }

  function renameTask(taskId: number, title: string) {
    dispatchActive({ type: 'taskRenamed', taskId, title })
    showToast(`Renamed task to "${title}"`)
  }

  function deleteTask(task: ProjectTask) {
    const confirmed = window.confirm(`Delete the task "${task.title}"? This cannot be undone.`)
    if (!confirmed) {
      return false
    }

    dispatchActive({ type: 'taskDeleted', taskId: task.id })
    showToast(`Deleted task: "${task.title}"`)
    return true
  }

  function queueTop(count: number) {
    const top = ranked.slice(0, count).map(({ signal }) => signal)
    const open = new Set(
      state.tasks
        .filter((task) => task.signalId !== undefined && task.status !== 'Done')
        .map((task) => task.signalId),
    )
    const added = top.filter((signal) => !open.has(signal.id))

    if (added.length === 0) {
      showToast(`The top ${formatCount(top.length, 'signal')} already have open tasks`)
      return
    }

    dispatchActive({
      type: 'tasksQueued',
      signals: top.map(({ id, name, nextStep }) => ({ id, name, nextStep })),
    })
    showToast(`Queued ${formatCount(added.length, 'task')} from the top ${top.length}, in rank order`)
  }

  function saveScoring(scoring: ScoringSettings, renames: Record<string, string>) {
    dispatchActive({ type: 'scoringChanged', scoring, renames })
    showToast('Saved scoring settings')
  }

  function exportRanking() {
    downloadFile('signaldesk-ranking.csv', rankingCsv(state, new Date()), 'text/csv')
    showToast(`Exported the ranking of ${formatCount(state.signals.length, 'signal')} as CSV`)
  }

  async function exportWorkspace() {
    downloadFile(
      'signaldesk-workspace.json',
      snapshotText(state, new Date()),
      'application/json',
    )
    showToast('Exported workspace as JSON')
    if (store.mode === 'workspace') {
      try {
        await markBackedUp()
      } catch (error) {
        setActionError(describeFailure(error))
      }
    }
  }

  function startCsvImport() {
    if (store.unreadable) {
      setImportError(
        'The saved workspace cannot be read, so rows cannot be merged into it. Clear it, or import a workspace file to replace it.',
      )
      return
    }

    setImportError(null)
    setImportingCsv(true)
  }

  function mergeCsv(preview: MergePreview, fileName: string) {
    dispatchWorkspace({ type: 'signalsMerged', preview })
    setImportingCsv(false)
    setSelectedSignalId(undefined)
    showToast(
      `Imported ${fileName}: ${formatCount(preview.added.length, 'new signal')}, ${formatCount(preview.updated.length, 'update')}`,
    )
  }

  async function importSnapshot(file: File) {
    if (file.size > maxSnapshotBytes) {
      setImportError(`${file.name} is larger than 1 MB, so it was not imported.`)
      return
    }

    let text: string
    try {
      text = await readFileText(file)
    } catch {
      setImportError(`${file.name} could not be read.`)
      return
    }

    const result = parseSnapshot(text)
    if (!result.ok) {
      setImportError(`${file.name} was not imported. ${result.error}`)
      return
    }

    const { signals, tasks } = result.state
    if (workspaceHasData || store.unreadable) {
      const replaced = store.unreadable
        ? 'the saved workspace that cannot be read'
        : `your ${formatCount(store.workspace.signals.length, 'signal')} and ${formatCount(store.workspace.tasks.length, 'task')} in your workspace`
      const confirmed = window.confirm(
        `Replace ${replaced} with the ${formatCount(signals.length, 'signal')} and ${formatCount(tasks.length, 'task')} in ${file.name}? Export first if you want to keep the current data.`,
      )
      if (!confirmed) {
        setImportError(null)
        return
      }
    }

    try {
      await replaceWorkspace(result.state)
    } catch (error) {
      setImportError(`${file.name} was not imported. ${describeFailure(error)}`)
      return
    }

    setSelectedSignalId(undefined)
    setImportError(null)
    showToast(
      `Imported ${file.name}${result.migrated ? ' (older format, converted)' : ''}: ${formatCount(signals.length, 'signal')}, ${formatCount(tasks.length, 'task')}`,
    )
  }

  async function run(action: () => Promise<void>) {
    setActionError('')
    setBusy(true)
    try {
      await action()
    } catch (error) {
      setActionError(describeFailure(error))
    } finally {
      setBusy(false)
    }
  }

  function changeMode(mode: WorkspaceMode) {
    setSelectedSignalId(undefined)
    void run(() => chooseMode(mode))
  }

  function resetSampleData() {
    if (!window.confirm('Reset the sample signals and build order back to the seed data? Your workspace is not touched.')) {
      return
    }

    resetSample()
    setSearchQuery('')
    setActiveCategory('All')
    setSortOption('score')
    setSelectedSignalId(undefined)
    setImportError(null)
    showToast('Reset the sample signals and build order')
  }

  function clearWorkspace() {
    const what = store.unreadable
      ? 'the saved workspace that cannot be read'
      : `your ${formatCount(store.workspace.signals.length, 'signal')} and ${formatCount(store.workspace.tasks.length, 'task')}`
    if (!window.confirm(`Remove ${what} from this browser? This cannot be undone. Export first if you want to keep it.`)) {
      return
    }

    void run(async () => {
      await removeWorkspace()
      setSelectedSignalId(undefined)
      showToast('Cleared the workspace')
    })
  }

  const scoringKey = JSON.stringify([store.mode, state.scoring])

  return (
    <div className="app-shell">
      <WorkspaceBar
        busy={busy || !store.ready}
        canClear={store.mode === 'workspace' && (workspaceHasData || store.unreadable || store.saved)}
        error={[store.error, actionError].filter(Boolean).join(' ')}
        mode={store.mode}
        notice={store.notice}
        persistence={store.persistence}
        onClear={clearWorkspace}
        onDismissNotice={dismissNotice}
        onExportWorkspace={() => void exportWorkspace()}
        onModeChange={changeMode}
        onResetSample={resetSampleData}
        unbacked={store.unbacked}
      />
      <div className="masthead">
        <Header />
        <SummaryGrid
          closedTaskCount={closedTaskCount}
          signalCount={state.signals.length}
          totalMentions={totalMentions}
        />
      </div>

      <main className="app-main">
        {!store.ready ? (
          <output className="loading-note">Loading your saved data.</output>
        ) : store.mode === 'workspace' && store.unreadable ? (
          <section aria-labelledby="unreadable-heading" className="data-action">
            <h2 className="section-title" id="unreadable-heading">
              Your workspace cannot be read
            </h2>
            <p>
              Nothing was changed. Use Clear workspace in the bar above to start again, or
              import a workspace file to replace it.
            </p>
            <DataPanel
              importError={importError}
              onExportCsv={exportRanking}
              onExportWorkspace={() => void exportWorkspace()}
              onImportCsv={startCsvImport}
              onImportFile={(file) => void importSnapshot(file)}
            />
          </section>
        ) : (
          <div className="content-grid">
            <div className="main-column">
              <SignalList
                activeCategory={categoryFilter}
                categories={['All', ...categoryNames]}
                maxScore={maxScore}
                onCategoryChange={setActiveCategory}
                onIncreaseMention={increaseMention}
                onSearchChange={setSearchQuery}
                onSelectSignal={setSelectedSignalId}
                onSortChange={setSortOption}
                searchQuery={searchQuery}
                selectedSignalId={selected?.signal.id}
                signals={filteredSignals}
                sortOption={sortOption}
                totalCount={state.signals.length}
              />
              <ScoringPanel
                key={scoringKey}
                onSave={saveScoring}
                scoring={state.scoring}
                signals={state.signals}
              />
              {store.mode === 'sample' && <ReferenceMatrix profiles={referenceProfiles} />}
            </div>

            <aside className="side-column">
              <SignalDetail
                breakdown={selected?.breakdown}
                categories={categoryNames}
                onDelete={deleteSignal}
                onSave={saveSignal}
                signal={selected?.signal}
                trackedNames={trackedNames}
              />
              <ProjectQueue
                onAdvanceTask={advanceTask}
                onDeleteTask={deleteTask}
                onQueueTop={queueTop}
                onRenameTask={renameTask}
                signalCount={state.signals.length}
                tasks={state.tasks}
              />
              <div className="data-actions">
                <DataPanel
                  importError={importError}
                  onExportCsv={exportRanking}
                  onExportWorkspace={() => void exportWorkspace()}
                  onImportCsv={startCsvImport}
                  onImportFile={(file) => void importSnapshot(file)}
                />
              </div>
              <SignalForm
                categories={categoryNames}
                existingNames={trackedNames}
                onAdd={addSignal}
              />
            </aside>
          </div>
        )}

        {importingCsv && (
          <CsvImportDialog
            fromSample={store.mode === 'sample'}
            onClose={() => setImportingCsv(false)}
            onMerge={mergeCsv}
            workspace={store.workspace}
          />
        )}

        {/* Stays mounted so screen readers pick up each new message. */}
        <output aria-label="Notifications" aria-live="polite" className="status-region">
          {statusMessage && (
            <span className="toast-notification" key={statusMessage.id}>
              {statusMessage.text}
            </span>
          )}
        </output>
      </main>
    </div>
  )
}

export default App
