// Browsers report a full disk or an exceeded site quota in different ways.
// This covers the DOMException name, the legacy code and the Firefox name.
const quotaNames = ['QuotaExceededError', 'NS_ERROR_DOM_QUOTA_REACHED']
const quotaCodes = [22, 1014]

export function isQuotaError(error: unknown): boolean {
  if (!error || typeof error !== 'object') {
    return false
  }
  const { name, code } = error as { name?: unknown; code?: unknown }
  return (typeof name === 'string' && quotaNames.includes(name)) || (typeof code === 'number' && quotaCodes.includes(code))
}

export const quotaMessage =
  'This browser has no room left to save your workspace. Your changes are still on screen. Export a backup file now, then free space on this device and try again.'

/** What to show when saving the workspace failed. The changes stay in memory, so the advice is to export. */
export function saveFailureMessage(error: unknown): string {
  if (isQuotaError(error)) {
    return quotaMessage
  }
  const detail = error instanceof Error && error.message ? ` (${error.message.replace(/\.$/, '')})` : ''
  return `The workspace could not be saved in this browser${detail}. Your changes are still on screen. Export a backup file to keep your work.`
}

/** The message for any other storage failure: the full-quota advice, else the error's own text. */
export function describeStorageError(error: unknown, fallback: string): string {
  if (isQuotaError(error)) {
    return quotaMessage
  }
  return error instanceof Error && error.message ? error.message : fallback
}
