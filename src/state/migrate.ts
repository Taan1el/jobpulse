import {
  legacyCategories,
  type CategoryWeight,
  type ProjectTask,
  type ScoringSettings,
  type SignalDeskState,
  type WorkSignal,
} from '../../shared/signaldesk'
import { isValidWeight, maxHalfLifeDays, parseIsoDate } from './scoring'

// Version 1 is everything before user-defined categories: signals with a
// skill and a project angle, four fixed categories, no scoring settings.
// Version 2 is the shape in shared/signaldesk.ts.
export const stateVersion = 2

// A workspace holds at most this many signals and tasks.
export const maxEntries = 500

const taskStatuses: ReadonlySet<string> = new Set(['Next', 'In progress', 'Done'])

export type StateParseResult =
  | { ok: true; state: SignalDeskState; migrated: boolean }
  | { ok: false; error: string }

type Fail = { ok: false; error: string }

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function describe(value: unknown) {
  if (typeof value === 'string') {
    return `"${value.length > 40 ? `${value.slice(0, 40)}...` : value}"`
  }
  if (value === undefined) {
    return 'nothing'
  }
  const text = JSON.stringify(value)
  return text.length > 40 ? `${text.slice(0, 40)}...` : text
}

function problem(path: string, expected: string, value: unknown): Fail {
  return { ok: false, error: `${path}: expected ${expected}, found ${describe(value)}.` }
}

function readScoring(value: unknown): ScoringSettings | Fail {
  if (value === undefined) {
    return {
      categories: legacyCategories.map((category) => ({ ...category })),
      halfLifeDays: null,
    }
  }
  if (!isRecord(value)) {
    return problem('scoring', 'an object with "categories" and "halfLifeDays"', value)
  }

  const { categories, halfLifeDays } = value
  if (!Array.isArray(categories)) {
    return problem('scoring.categories', 'a list of categories', categories)
  }
  if (categories.length === 0 || categories.length > 50) {
    return problem('scoring.categories', 'between 1 and 50 categories', categories.length)
  }

  const seen = new Set<string>()
  const result: CategoryWeight[] = []
  for (const [index, category] of categories.entries()) {
    const path = `scoring.categories[${index}]`
    if (!isRecord(category) || typeof category.name !== 'string' || !category.name.trim()) {
      return problem(`${path}.name`, 'a category name', isRecord(category) ? category.name : category)
    }
    if (!isValidWeight(category.weight)) {
      return problem(`${path}.weight`, 'a weight above 0 and at most 100', category.weight)
    }
    const key = category.name.trim().toLowerCase()
    if (seen.has(key)) {
      return problem(`${path}.name`, 'a category name used once', category.name)
    }
    seen.add(key)
    result.push({ name: category.name.trim(), weight: category.weight })
  }

  if (
    halfLifeDays !== null &&
    halfLifeDays !== undefined &&
    !(
      typeof halfLifeDays === 'number' &&
      Number.isInteger(halfLifeDays) &&
      halfLifeDays >= 1 &&
      halfLifeDays <= maxHalfLifeDays
    )
  ) {
    return problem(
      'scoring.halfLifeDays',
      `null or a whole number of days from 1 to ${maxHalfLifeDays}`,
      halfLifeDays,
    )
  }

  return { categories: result, halfLifeDays: halfLifeDays ?? null }
}

function readSignal(value: unknown, index: number, scoring: ScoringSettings) {
  const path = `signals[${index}]`

  if (!isRecord(value)) {
    return problem(path, 'a signal object', value)
  }
  if (!Number.isInteger(value.id)) {
    return problem(`${path}.id`, 'a whole number', value.id)
  }

  // Version 1 files call the name "skill" and the next step "projectAngle".
  const name = value.name ?? value.skill
  const nextStep = value.nextStep ?? value.projectAngle
  const nameField = value.name === undefined && value.skill !== undefined ? 'skill' : 'name'

  if (typeof name !== 'string' || !name.trim()) {
    return problem(`${path}.${nameField}`, 'a name that is not blank', name)
  }
  if (typeof value.category !== 'string') {
    return problem(`${path}.category`, 'a category from the category list', value.category)
  }
  const category = scoring.categories.find(
    (item) => item.name.toLowerCase() === (value.category as string).trim().toLowerCase(),
  )
  if (!category) {
    return problem(
      `${path}.category`,
      `one of ${scoring.categories.map((item) => item.name).join(', ')}`,
      value.category,
    )
  }
  if (!Number.isInteger(value.mentions) || (value.mentions as number) < 1) {
    return problem(`${path}.mentions`, 'a whole number of at least 1', value.mentions)
  }
  if (typeof value.evidence !== 'string') {
    return problem(`${path}.evidence`, 'text', value.evidence)
  }
  if (nextStep !== undefined && typeof nextStep !== 'string') {
    return problem(`${path}.nextStep`, 'text', nextStep)
  }
  if (value.source !== undefined && typeof value.source !== 'string') {
    return problem(`${path}.source`, 'text', value.source)
  }
  if (
    value.date !== undefined &&
    (typeof value.date !== 'string' || parseIsoDate(value.date) === undefined)
  ) {
    return problem(`${path}.date`, 'a date written YYYY-MM-DD', value.date)
  }
  if (value.weight !== undefined && !isValidWeight(value.weight)) {
    return problem(`${path}.weight`, 'a weight above 0 and at most 100', value.weight)
  }

  const signal: WorkSignal = {
    id: value.id as number,
    name,
    category: category.name,
    mentions: value.mentions as number,
    evidence: value.evidence,
    nextStep: typeof nextStep === 'string' ? nextStep : '',
  }
  if (value.source !== undefined) signal.source = value.source as string
  if (value.date !== undefined) signal.date = value.date as string
  if (value.weight !== undefined) signal.weight = value.weight

  return signal
}

function readTask(value: unknown, index: number): ProjectTask | Fail {
  const path = `tasks[${index}]`

  if (!isRecord(value)) {
    return problem(path, 'a task object', value)
  }
  if (!Number.isInteger(value.id)) {
    return problem(`${path}.id`, 'a whole number', value.id)
  }
  if (typeof value.title !== 'string' || !value.title.trim()) {
    return problem(`${path}.title`, 'a title that is not blank', value.title)
  }
  if (typeof value.requirement !== 'string') {
    return problem(`${path}.requirement`, 'text', value.requirement)
  }
  if (typeof value.status !== 'string' || !taskStatuses.has(value.status)) {
    return problem(`${path}.status`, 'Next, In progress or Done', value.status)
  }
  if (value.signalId !== undefined && !Number.isInteger(value.signalId)) {
    return problem(`${path}.signalId`, 'a whole number', value.signalId)
  }

  const task: ProjectTask = {
    id: value.id as number,
    title: value.title,
    requirement: value.requirement,
    status: value.status as ProjectTask['status'],
  }
  if (value.signalId !== undefined) task.signalId = value.signalId as number

  return task
}

function isFail(value: unknown): value is Fail {
  return isRecord(value) && value.ok === false
}

// Checks a parsed value and turns anything from an older version into the
// current shape. The first problem found is named with its path and what was
// expected, so a hand-edited file can be fixed; nothing is partly accepted.
export function parseState(value: unknown): StateParseResult {
  if (!isRecord(value)) {
    return problem('file', 'an object with "signals" and "tasks" lists', value)
  }
  if (!Array.isArray(value.signals)) {
    return problem('signals', 'a list of signals', value.signals)
  }
  if (!Array.isArray(value.tasks)) {
    return problem('tasks', 'a list of tasks', value.tasks)
  }
  if (
    value.version !== undefined &&
    !(Number.isInteger(value.version) && (value.version as number) >= 1)
  ) {
    return problem('version', 'a whole number', value.version)
  }
  if (typeof value.version === 'number' && value.version > stateVersion) {
    return {
      ok: false,
      error: `version: this file is version ${value.version}, which is newer than this app reads (up to ${stateVersion}).`,
    }
  }
  if (value.signals.length > maxEntries || value.tasks.length > maxEntries) {
    return {
      ok: false,
      error: `signals and tasks: a workspace holds at most ${maxEntries} of each.`,
    }
  }

  const scoring = readScoring(value.scoring)
  if (isFail(scoring)) {
    return scoring
  }

  const signals: WorkSignal[] = []
  const signalIds = new Set<number>()
  const signalNames = new Set<string>()
  for (const [index, item] of value.signals.entries()) {
    const signal = readSignal(item, index, scoring)
    if (isFail(signal)) {
      return signal
    }
    if (signalIds.has(signal.id)) {
      return problem(`signals[${index}].id`, 'an id used once', signal.id)
    }
    const key = signal.name.trim().toLowerCase()
    if (signalNames.has(key)) {
      return problem(`signals[${index}].name`, 'a name used once', signal.name)
    }
    signalIds.add(signal.id)
    signalNames.add(key)
    signals.push(signal)
  }

  const tasks: ProjectTask[] = []
  const taskIds = new Set<number>()
  for (const [index, item] of value.tasks.entries()) {
    const task = readTask(item, index)
    if (isFail(task)) {
      return task
    }
    if (taskIds.has(task.id)) {
      return problem(`tasks[${index}].id`, 'an id used once', task.id)
    }
    taskIds.add(task.id)
    tasks.push(task)
  }

  return {
    ok: true,
    state: { signals, tasks, scoring },
    migrated: value.version !== stateVersion,
  }
}
