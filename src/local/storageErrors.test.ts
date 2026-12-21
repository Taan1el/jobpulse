import { describe, expect, it } from 'vitest'
import { describeStorageError, isQuotaError, quotaMessage, saveFailureMessage } from './storageErrors'

describe('storage error messages', () => {
  it('recognises a full quota however the browser reports it', () => {
    expect(isQuotaError(new DOMException('full', 'QuotaExceededError'))).toBe(true)
    expect(isQuotaError({ name: 'NS_ERROR_DOM_QUOTA_REACHED' })).toBe(true)
    expect(isQuotaError({ code: 22 })).toBe(true)
    expect(isQuotaError({ code: 1014 })).toBe(true)
    expect(isQuotaError(new Error('The disk is fine'))).toBe(false)
    expect(isQuotaError(undefined)).toBe(false)
    expect(isQuotaError('QuotaExceededError')).toBe(false)
  })

  it('tells the person to export a backup and free space when the quota is full', () => {
    const message = saveFailureMessage(new DOMException('full', 'QuotaExceededError'))
    expect(message).toBe(quotaMessage)
    expect(message).toMatch(/Export a backup file/)
    expect(message).toMatch(/free space/)
    expect(message).toMatch(/still on screen/)
  })

  it('names the browser reason for any other failed save and still says to export', () => {
    expect(saveFailureMessage(new Error('Browser storage write failed.'))).toBe(
      'The workspace could not be saved in this browser (Browser storage write failed). Your changes are still on screen. Export a backup file to keep your work.',
    )
    expect(saveFailureMessage(undefined)).toMatch(/could not be saved in this browser\. Your changes are still on screen/)
  })

  it('keeps the error text for other storage actions and falls back when there is none', () => {
    expect(describeStorageError(new Error('Nope.'), 'Fallback.')).toBe('Nope.')
    expect(describeStorageError(null, 'Fallback.')).toBe('Fallback.')
    expect(describeStorageError(new DOMException('full', 'QuotaExceededError'), 'Fallback.')).toBe(quotaMessage)
  })
})
