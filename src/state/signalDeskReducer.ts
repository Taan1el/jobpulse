import type {
  ProjectTask,
  ScoringSettings,
  SignalDeskState,
  WorkSignal,
} from '../../shared/signaldesk'
import { applyMerge, type MergePreview } from './merge'

export type NewSignal = Pick<WorkSignal, 'name' | 'category' | 'evidence' | 'nextStep'>

// The part of a signal a task is built from.
export type QueuedSignal = Pick<WorkSignal, 'id' | 'name' | 'nextStep'>

export type SignalDeskAction =
  // date is today's date, passed in so the reducer stays a pure function.
  | { type: 'signalAdded'; signal: NewSignal; date: string }
  | { type: 'signalEdited'; signalId: number; signal: NewSignal }
  | { type: 'signalDeleted'; signalId: number }
  | { type: 'mentionAdded'; signalId: number; date: string }
  | { type: 'taskAdvanced'; taskId: number }
  | { type: 'taskRenamed'; taskId: number; title: string }
  | { type: 'taskDeleted'; taskId: number }
  | { type: 'tasksQueued'; signals: QueuedSignal[] }
  | { type: 'signalsMerged'; preview: MergePreview }
  // renames maps an old category name to its new one.
  | { type: 'scoringChanged'; scoring: ScoringSettings; renames: Record<string, string> }
  | { type: 'stateReset'; state: SignalDeskState }

const nextTaskStatus: Record<ProjectTask['status'], ProjectTask['status']> = {
  Next: 'In progress',
  'In progress': 'Done',
  Done: 'Next',
}

export function nextSignalId(signals: WorkSignal[]) {
  return signals.reduce((highestId, signal) => Math.max(highestId, signal.id), 0) + 1
}

function nextTaskId(tasks: ProjectTask[]) {
  return tasks.reduce((highestId, task) => Math.max(highestId, task.id), 0) + 1
}

// Another signal already uses this name, compared case-insensitively. The
// signal being edited may keep its own name or change only its case.
export function nameTakenByOther(
  signals: WorkSignal[],
  name: string,
  signalId?: number,
) {
  const wanted = name.trim().toLowerCase()

  return signals.some(
    (signal) => signal.id !== signalId && signal.name.trim().toLowerCase() === wanted,
  )
}

function editSignal(state: SignalDeskState, signalId: number, edit: NewSignal) {
  const signal = {
    name: edit.name.trim(),
    category: edit.category,
    evidence: edit.evidence.trim(),
    nextStep: edit.nextStep.trim(),
  }
  const exists = state.signals.some((item) => item.id === signalId)

  // The form refuses these too; the reducer keeps stored data valid either way.
  if (
    !exists ||
    !signal.name ||
    !signal.evidence ||
    nameTakenByOther(state.signals, signal.name, signalId)
  ) {
    return state
  }

  return {
    ...state,
    signals: state.signals.map((item) =>
      item.id === signalId ? { ...item, ...signal } : item,
    ),
  }
}

function renameTask(state: SignalDeskState, taskId: number, rawTitle: string) {
  const title = rawTitle.trim()

  if (!title || !state.tasks.some((task) => task.id === taskId)) {
    return state
  }

  return {
    ...state,
    tasks: state.tasks.map((task) => (task.id === taskId ? { ...task, title } : task)),
  }
}

// Adds a task per signal, in the order given, to the end of the build order.
// A signal that already has a task that is not Done is skipped.
function queueTasks(state: SignalDeskState, signals: QueuedSignal[]) {
  const open = new Set(
    state.tasks
      .filter((task) => task.signalId !== undefined && task.status !== 'Done')
      .map((task) => task.signalId),
  )
  const firstId = nextTaskId(state.tasks)
  const added = signals
    .filter((signal) => !open.has(signal.id))
    .map((signal, index): ProjectTask => ({
      id: firstId + index,
      title: signal.nextStep.trim() || `Follow up on ${signal.name}`,
      requirement: signal.name,
      status: 'Next',
      signalId: signal.id,
    }))

  return added.length === 0 ? state : { ...state, tasks: [...state.tasks, ...added] }
}

function changeScoring(
  state: SignalDeskState,
  scoring: ScoringSettings,
  renames: Record<string, string>,
) {
  const known = new Set(scoring.categories.map((category) => category.name))
  const signals = state.signals.map((signal) => {
    const category = renames[signal.category] ?? signal.category
    return category === signal.category ? signal : { ...signal, category }
  })

  // A signal may not be left in a category that no longer exists.
  if (scoring.categories.length === 0 || signals.some((signal) => !known.has(signal.category))) {
    return state
  }

  return { ...state, scoring, signals }
}

export function signalDeskReducer(
  state: SignalDeskState,
  action: SignalDeskAction,
): SignalDeskState {
  switch (action.type) {
    case 'signalAdded':
      return {
        ...state,
        signals: [
          {
            ...action.signal,
            id: nextSignalId(state.signals),
            mentions: 1,
            date: action.date,
          },
          ...state.signals,
        ],
      }
    case 'signalEdited':
      return editSignal(state, action.signalId, action.signal)
    case 'signalDeleted':
      if (!state.signals.some((signal) => signal.id === action.signalId)) {
        return state
      }

      return {
        ...state,
        signals: state.signals.filter((signal) => signal.id !== action.signalId),
      }
    case 'taskRenamed':
      return renameTask(state, action.taskId, action.title)
    case 'taskDeleted':
      if (!state.tasks.some((task) => task.id === action.taskId)) {
        return state
      }

      return {
        ...state,
        tasks: state.tasks.filter((task) => task.id !== action.taskId),
      }
    case 'mentionAdded':
      return {
        ...state,
        signals: state.signals.map((signal) =>
          signal.id === action.signalId
            ? { ...signal, mentions: signal.mentions + 1, date: action.date }
            : signal,
        ),
      }
    case 'taskAdvanced':
      return {
        ...state,
        tasks: state.tasks.map((task) =>
          task.id === action.taskId
            ? { ...task, status: nextTaskStatus[task.status] }
            : task,
        ),
      }
    case 'tasksQueued':
      return queueTasks(state, action.signals)
    case 'signalsMerged':
      return applyMerge(state, action.preview)
    case 'scoringChanged':
      return changeScoring(state, action.scoring, action.renames)
    case 'stateReset':
      return action.state
  }
}
