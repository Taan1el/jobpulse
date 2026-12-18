import type { SignalDeskState } from '../../shared/signaldesk'
import { parseState } from './migrate'

// Version 1 and 2 of the app kept the whole state under this key in
// localStorage. The workspace now lives in IndexedDB (src/local/workspace.ts);
// this module only reads and removes the old copy so it can be moved across.
export const storageKey = 'signaldesk-state-v1'

export type LegacyRead =
  | { status: 'none' }
  | { status: 'ok'; state: SignalDeskState }
  | { status: 'unreadable'; reason: string }

export function parseLegacyState(saved: string | null): LegacyRead {
  if (!saved) {
    return { status: 'none' }
  }

  let parsed: unknown
  try {
    parsed = JSON.parse(saved)
  } catch {
    return { status: 'unreadable', reason: 'it is not valid JSON' }
  }

  const result = parseState(parsed)
  return result.ok
    ? { status: 'ok', state: result.state }
    : { status: 'unreadable', reason: result.error }
}

export function readLegacyState(): LegacyRead {
  try {
    return parseLegacyState(window.localStorage.getItem(storageKey))
  } catch {
    // Accessing localStorage throws when the browser blocks site data.
    return { status: 'none' }
  }
}

export function removeLegacyState() {
  try {
    window.localStorage.removeItem(storageKey)
  } catch {
    // Nothing to remove when storage is blocked.
  }
}
