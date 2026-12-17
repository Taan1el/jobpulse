import type {
  ImportedSignal,
  ProjectTask,
  SignalBatch,
  SignalDeskState,
  WorkSignal,
} from '../../shared/signaldesk'

export type NewSignal = Omit<WorkSignal, 'id' | 'mentions'>

export type SignalDeskAction =
  | { type: 'signalAdded'; signal: NewSignal }
  | { type: 'signalEdited'; signalId: number; signal: NewSignal }
  | { type: 'signalDeleted'; signalId: number }
  | { type: 'mentionAdded'; signalId: number }
  | { type: 'taskAdvanced'; taskId: number }
  | { type: 'taskRenamed'; taskId: number; title: string }
  | { type: 'taskDeleted'; taskId: number }
  | { type: 'batchImported'; batch: SignalBatch }
  | { type: 'stateReset'; state: SignalDeskState }

const nextTaskStatus: Record<ProjectTask['status'], ProjectTask['status']> = {
  Next: 'In progress',
  'In progress': 'Done',
  Done: 'Next',
}

export function nextSignalId(signals: WorkSignal[]) {
  return signals.reduce((highestId, signal) => Math.max(highestId, signal.id), 0) + 1
}

// Signals whose skill is not tracked yet, compared case-insensitively.
export function findNewSignals(
  signals: WorkSignal[],
  requirements: ImportedSignal[],
) {
  const trackedSkills = new Set(signals.map((signal) => signal.skill.toLowerCase()))

  return requirements.filter(
    (requirement) => !trackedSkills.has(requirement.skill.toLowerCase()),
  )
}

// Skills that are already tracked get one more mention but keep the evidence
// and project angle the user wrote. New skills are added at the top.
function importSignals(
  signals: WorkSignal[],
  requirements: ImportedSignal[],
): WorkSignal[] {
  const importedSkills = new Set(
    requirements.map((requirement) => requirement.skill.toLowerCase()),
  )
  const firstNewId = nextSignalId(signals)

  const updatedSignals = signals.map((signal) =>
    importedSkills.has(signal.skill.toLowerCase())
      ? { ...signal, mentions: signal.mentions + 1 }
      : signal,
  )
  const newSignals = findNewSignals(signals, requirements).map(
    (requirement, index) => ({
      ...requirement,
      id: firstNewId + index,
      mentions: 1,
    }),
  )

  return [...newSignals, ...updatedSignals]
}

// Another signal already uses this skill, compared case-insensitively. The
// signal being edited may keep its own skill or change only its case.
export function skillTakenByOther(
  signals: WorkSignal[],
  skill: string,
  signalId?: number,
) {
  const wanted = skill.trim().toLowerCase()

  return signals.some(
    (signal) => signal.id !== signalId && signal.skill.toLowerCase() === wanted,
  )
}

function editSignal(state: SignalDeskState, signalId: number, edit: NewSignal) {
  const signal = {
    skill: edit.skill.trim(),
    category: edit.category,
    evidence: edit.evidence.trim(),
    projectAngle: edit.projectAngle.trim(),
  }
  const exists = state.signals.some((item) => item.id === signalId)

  // The form refuses these too; the reducer keeps stored data valid either way.
  if (
    !exists ||
    !signal.skill ||
    !signal.evidence ||
    !signal.projectAngle ||
    skillTakenByOther(state.signals, signal.skill, signalId)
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

export function signalDeskReducer(
  state: SignalDeskState,
  action: SignalDeskAction,
): SignalDeskState {
  switch (action.type) {
    case 'signalAdded':
      return {
        ...state,
        signals: [
          { ...action.signal, id: nextSignalId(state.signals), mentions: 1 },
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
            ? { ...signal, mentions: signal.mentions + 1 }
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
    case 'batchImported':
      // Counting the same batch twice would inflate every mention it touches.
      if (state.importedBatchIds.includes(action.batch.id)) {
        return state
      }

      return {
        ...state,
        importedBatchIds: [...state.importedBatchIds, action.batch.id],
        signals: importSignals(state.signals, action.batch.requirements),
      }
    case 'stateReset':
      return action.state
  }
}
