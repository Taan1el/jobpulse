import { useEffect, useMemo, useReducer, useState } from 'react'
import {
  initialState,
  integrationScenarios,
  referenceProfiles,
  sampleSignalBatch,
  type ProjectTask,
  type SignalCategory,
  type SignalSortOption,
  type WorkSignal,
} from '../shared/signaldesk'
import {
  DemoBanner,
  Header,
  ImportPanel,
  IntegrationStates,
  ProjectQueue,
  ReferenceMatrix,
  SignalDetail,
  SignalForm,
  SignalList,
  SnapshotPanel,
  SummaryGrid,
} from './components'
import {
  findNewSignals,
  signalDeskReducer,
  type NewSignal,
} from './state/signalDeskReducer'
import { createSnapshot, maxSnapshotBytes, parseSnapshot } from './state/snapshot'
import { loadState, saveState } from './state/storage'
import { formatCount } from './utils/pluralize'
import './App.css'

const statusMessageDuration = 3500

const categories: Array<'All' | SignalCategory> = [
  'All',
  'Frontend',
  'Backend',
  'Product',
  'Quality',
]

const signalCategories = categories.filter(
  (category): category is SignalCategory => category !== 'All',
)

// FileReader instead of File.text(), which some test environments lack.
function readFileText(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error)
    reader.readAsText(file)
  })
}

// A fresh id per message restarts the dismiss timer even when the text repeats.
type StatusMessage = {
  id: number
  text: string
}

function App() {
  const [state, dispatch] = useReducer(signalDeskReducer, undefined, loadState)
  const [activeCategory, setActiveCategory] =
    useState<(typeof categories)[number]>('All')
  const [searchQuery, setSearchQuery] = useState('')
  const [sortOption, setSortOption] = useState<SignalSortOption>('mentions')
  const [activeScenarioId, setActiveScenarioId] = useState(1)
  const [selectedSignalId, setSelectedSignalId] = useState<number>()
  const [statusMessage, setStatusMessage] = useState<StatusMessage | null>(null)
  const [importError, setImportError] = useState<string | null>(null)

  useEffect(() => {
    saveState(state)
  }, [state])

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

  const filteredSignals = useMemo(() => {
    let result = state.signals

    if (activeCategory !== 'All') {
      result = result.filter((signal) => signal.category === activeCategory)
    }

    if (searchQuery.trim()) {
      const query = searchQuery.trim().toLowerCase()
      result = result.filter(
        (signal) =>
          signal.skill.toLowerCase().includes(query) ||
          signal.category.toLowerCase().includes(query) ||
          signal.evidence.toLowerCase().includes(query) ||
          signal.projectAngle.toLowerCase().includes(query),
      )
    }

    const sorted = [...result]
    if (sortOption === 'mentions') {
      sorted.sort((first, second) => second.mentions - first.mentions)
    } else if (sortOption === 'alphabetical') {
      sorted.sort((first, second) => first.skill.localeCompare(second.skill))
    }

    return sorted
  }, [activeCategory, searchQuery, sortOption, state.signals])

  const topSignal = useMemo(
    () =>
      [...state.signals].sort((first, second) => second.mentions - first.mentions)[0],
    [state.signals],
  )

  const selectedSignal =
    state.signals.find((signal) => signal.id === selectedSignalId) ?? topSignal

  const totalMentions = state.signals.reduce(
    (total, signal) => total + signal.mentions,
    0,
  )
  const maxMentions = Math.max(1, ...state.signals.map((signal) => signal.mentions))
  const closedTaskCount = state.tasks.filter((task) => task.status === 'Done').length
  const trackedSkills = state.signals.map((signal) => signal.skill)
  const sampleBatchImported = state.importedBatchIds.includes(sampleSignalBatch.id)
  const activeScenario =
    integrationScenarios.find((scenario) => scenario.id === activeScenarioId) ??
    integrationScenarios[0]

  function addSignal(signal: NewSignal) {
    dispatch({ type: 'signalAdded', signal })
    showToast(`Added signal: "${signal.skill}"`)
  }

  function increaseMention(signalId: number) {
    const signal = state.signals.find((item) => item.id === signalId)

    if (!signal) {
      return
    }

    dispatch({ type: 'mentionAdded', signalId })
    showToast(`Incremented mentions for ${signal.skill}`)
  }

  function advanceTask(taskId: number) {
    dispatch({ type: 'taskAdvanced', taskId })
  }

  function saveSignal(signalId: number, signal: NewSignal) {
    dispatch({ type: 'signalEdited', signalId, signal })
    showToast(`Saved changes to "${signal.skill}"`)
  }

  function deleteSignal(signal: WorkSignal) {
    const confirmed = window.confirm(
      `Delete "${signal.skill}" and its ${formatCount(signal.mentions, 'mention')}? This cannot be undone. Export first if you want to keep it.`,
    )
    if (!confirmed) {
      return false
    }

    dispatch({ type: 'signalDeleted', signalId: signal.id })
    // The detail panel falls back to the signal with the most mentions.
    setSelectedSignalId(undefined)
    showToast(`Deleted signal: "${signal.skill}"`)
    return true
  }

  function renameTask(taskId: number, title: string) {
    dispatch({ type: 'taskRenamed', taskId, title })
    showToast(`Renamed task to "${title}"`)
  }

  function deleteTask(task: ProjectTask) {
    const confirmed = window.confirm(`Delete the task "${task.title}"? This cannot be undone.`)
    if (!confirmed) {
      return false
    }

    dispatch({ type: 'taskDeleted', taskId: task.id })
    showToast(`Deleted task: "${task.title}"`)
    return true
  }

  function importSampleBatch() {
    if (sampleBatchImported) {
      return
    }

    const { requirements } = sampleSignalBatch
    const newCount = findNewSignals(state.signals, requirements).length

    dispatch({ type: 'batchImported', batch: sampleSignalBatch })
    showToast(
      `Imported sample batch: ${newCount} new, ${requirements.length - newCount} already tracked`,
    )
  }

  function exportSignals() {
    const snapshot = createSnapshot(state, new Date())
    const blob = new Blob([JSON.stringify(snapshot, null, 2)], {
      type: 'application/json',
    })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')

    link.href = url
    link.download = 'signaldesk-signals.json'
    link.click()
    URL.revokeObjectURL(url)
    showToast('Exported signals snapshot as JSON')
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
    const confirmed = window.confirm(
      `Replace your ${formatCount(state.signals.length, 'signal')} and ${formatCount(state.tasks.length, 'task')} with the ${formatCount(signals.length, 'signal')} and ${formatCount(tasks.length, 'task')} in ${file.name}? Export first if you want to keep the current data.`,
    )
    if (!confirmed) {
      setImportError(null)
      return
    }

    dispatch({ type: 'stateReset', state: result.state })
    setSelectedSignalId(undefined)
    setImportError(null)
    showToast(
      `Imported ${file.name}: ${formatCount(signals.length, 'signal')}, ${formatCount(tasks.length, 'task')}`,
    )
  }

  function resetDemoData() {
    dispatch({ type: 'stateReset', state: initialState })
    setSearchQuery('')
    setActiveCategory('All')
    setSortOption('mentions')
    setSelectedSignalId(undefined)
    setImportError(null)
    showToast('Reset all signals and queue to default demo state')
  }

  return (
    <div className="app-shell">
      <DemoBanner onReset={resetDemoData} />
      <div className="masthead">
        <Header />
        <SummaryGrid
          closedTaskCount={closedTaskCount}
          signalCount={state.signals.length}
          totalMentions={totalMentions}
        />
      </div>

      <main className="app-main">
        <div className="content-grid">
          <div className="main-column">
            <SignalList
              activeCategory={activeCategory}
              categories={categories}
              onCategoryChange={setActiveCategory}
              onIncreaseMention={increaseMention}
              onSearchChange={setSearchQuery}
              onSelectSignal={setSelectedSignalId}
              onSortChange={setSortOption}
              searchQuery={searchQuery}
              selectedSignalId={selectedSignal?.id}
              signals={filteredSignals}
              sortOption={sortOption}
              maxMentions={maxMentions}
              totalCount={state.signals.length}
            />
            <ReferenceMatrix profiles={referenceProfiles} />
            <IntegrationStates
              activeScenario={activeScenario}
              onScenarioChange={setActiveScenarioId}
              scenarios={integrationScenarios}
            />
          </div>

          <aside className="side-column">
            <SignalDetail
              categories={signalCategories}
              onDelete={deleteSignal}
              onSave={saveSignal}
              signal={selectedSignal}
              trackedSkills={trackedSkills}
            />
            <ProjectQueue
              onAdvanceTask={advanceTask}
              onDeleteTask={deleteTask}
              onRenameTask={renameTask}
              tasks={state.tasks}
            />
            <div className="data-actions">
              <ImportPanel
                imported={sampleBatchImported}
                onImport={importSampleBatch}
                requirementCount={sampleSignalBatch.requirements.length}
              />
              <SnapshotPanel
                importError={importError}
                onExport={exportSignals}
                onImportFile={importSnapshot}
              />
            </div>
            <SignalForm
              categories={signalCategories}
              existingSkills={trackedSkills}
              onAdd={addSignal}
            />
          </aside>
        </div>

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
