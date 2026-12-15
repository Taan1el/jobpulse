import type { ProjectTask, SignalDeskState, WorkSignal } from '../../shared/signaldesk'
import { isProjectTask, isRecord, isWorkSignal } from './storage'

// Limits keep a hand-edited or unrelated file from freezing the page.
export const maxSnapshotBytes = 1_000_000
export const maxSnapshotEntries = 500

export type Snapshot = {
  exportedAt: string
  signals: WorkSignal[]
  tasks: ProjectTask[]
  importedBatchIds: string[]
}

export type SnapshotParseResult =
  | { ok: true; state: SignalDeskState }
  | { ok: false; error: string }

export function createSnapshot(state: SignalDeskState, now: Date): Snapshot {
  return {
    exportedAt: now.toISOString(),
    signals: state.signals,
    tasks: state.tasks,
    importedBatchIds: state.importedBatchIds,
  }
}

function fail(error: string): SnapshotParseResult {
  return { ok: false, error }
}

function findRepeatedId(items: Array<{ id: number }>) {
  const seen = new Set<number>()

  for (const item of items) {
    if (seen.has(item.id)) {
      return item.id
    }
    seen.add(item.id)
  }

  return undefined
}

// Reads a file written by Export JSON, or a hand-edited copy of one. Unlike
// saved data, which quietly falls back to the samples, an import names the
// first problem it finds so the file can be fixed, and nothing is replaced.
export function parseSnapshot(text: string): SnapshotParseResult {
  if (text.length > maxSnapshotBytes) {
    return fail('The file is larger than 1 MB, so it was not imported.')
  }

  let parsed: unknown

  try {
    parsed = JSON.parse(text)
  } catch {
    return fail('The file is not valid JSON.')
  }

  if (!isRecord(parsed) || !Array.isArray(parsed.signals) || !Array.isArray(parsed.tasks)) {
    return fail('The file needs a "signals" list and a "tasks" list, like a file from Export JSON.')
  }

  const { signals, tasks } = parsed

  if (signals.length > maxSnapshotEntries || tasks.length > maxSnapshotEntries) {
    return fail(`A snapshot can hold at most ${maxSnapshotEntries} signals and ${maxSnapshotEntries} tasks.`)
  }

  const badSignal = signals.findIndex(
    (signal) =>
      !isWorkSignal(signal) || signal.skill.trim() === '' || signal.mentions < 1,
  )
  if (badSignal !== -1) {
    return fail(
      `Signal ${badSignal + 1} needs an id, a skill name, a category (Frontend, Backend, Product or Quality), at least 1 mention, evidence and a project angle.`,
    )
  }

  const badTask = tasks.findIndex(
    (task) => !isProjectTask(task) || task.title.trim() === '',
  )
  if (badTask !== -1) {
    return fail(
      `Task ${badTask + 1} needs an id, a title, a requirement and a status (Next, In progress or Done).`,
    )
  }

  const validSignals = signals as WorkSignal[]
  const validTasks = tasks as ProjectTask[]

  const repeatedSignalId = findRepeatedId(validSignals)
  if (repeatedSignalId !== undefined) {
    return fail(`More than one signal uses id ${repeatedSignalId}.`)
  }

  const repeatedTaskId = findRepeatedId(validTasks)
  if (repeatedTaskId !== undefined) {
    return fail(`More than one task uses id ${repeatedTaskId}.`)
  }

  const seenSkills = new Set<string>()
  for (const signal of validSignals) {
    const key = signal.skill.trim().toLowerCase()
    if (seenSkills.has(key)) {
      return fail(`The skill "${signal.skill}" is listed more than once.`)
    }
    seenSkills.add(key)
  }

  // Files exported before batch tracking have no importedBatchIds.
  const importedBatchIds = Array.isArray(parsed.importedBatchIds)
    ? parsed.importedBatchIds.filter((id): id is string => typeof id === 'string')
    : []

  return {
    ok: true,
    state: { signals: validSignals, tasks: validTasks, importedBatchIds },
  }
}
