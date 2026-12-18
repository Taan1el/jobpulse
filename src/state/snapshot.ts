import type { SignalDeskState } from '../../shared/signaldesk'
import { maxEntries, parseState, stateVersion } from './migrate'

// Limits keep a hand-edited or unrelated file from freezing the page.
export const maxSnapshotBytes = 1_000_000
export const maxSnapshotEntries = maxEntries

export type Snapshot = SignalDeskState & {
  app: 'signaldesk'
  version: number
  exportedAt: string
}

export type SnapshotParseResult =
  | { ok: true; state: SignalDeskState; migrated: boolean }
  | { ok: false; error: string }

export function createSnapshot(state: SignalDeskState, now: Date): Snapshot {
  return {
    app: 'signaldesk',
    version: stateVersion,
    exportedAt: now.toISOString(),
    signals: state.signals,
    tasks: state.tasks,
    scoring: state.scoring,
  }
}

export function snapshotText(state: SignalDeskState, now: Date) {
  return JSON.stringify(createSnapshot(state, now), null, 2)
}

// Reads a file written by Export workspace, or a hand-edited copy of one. Files
// from before user-defined categories (skill and projectAngle fields, no
// scoring) load too. Unlike saved data, an import names the first problem it
// finds so the file can be fixed, and nothing is replaced.
export function parseSnapshot(text: string): SnapshotParseResult {
  if (text.length > maxSnapshotBytes) {
    return { ok: false, error: 'The file is larger than 1 MB, so it was not imported.' }
  }

  let parsed: unknown

  try {
    parsed = JSON.parse(text.replace(/^﻿/, ''))
  } catch {
    return { ok: false, error: 'The file is not valid JSON.' }
  }

  return parseState(parsed)
}
