import { describe, expect, it } from 'vitest'
import { initialState, legacyCategories } from '../../shared/signaldesk'
import { parseState } from './migrate'
import { parseLegacyState, readLegacyState, removeLegacyState, storageKey } from './storage'

// What version 1 of the app saved, with its field names.
const legacySignal = {
  id: 1,
  skill: 'React + TypeScript',
  category: 'Frontend',
  mentions: 9,
  evidence: 'Recent project reviews repeatedly highlight typed React interfaces.',
  projectAngle: 'Build an interactive dashboard with typed components and state.',
}
const legacyTask = {
  id: 1,
  title: 'Build a typed dashboard',
  requirement: 'React, TypeScript, state management',
  status: 'Done',
}
const legacyState = {
  signals: [legacySignal],
  tasks: [legacyTask],
  importedBatchIds: ['sample-batch'],
}

describe('migrating version 1 data', () => {
  it('renames skill to name and projectAngle to nextStep', () => {
    const result = parseState(legacyState)

    expect(result).toMatchObject({ ok: true, migrated: true })
    expect(result.ok && result.state.signals).toEqual([
      {
        id: 1,
        name: 'React + TypeScript',
        category: 'Frontend',
        mentions: 9,
        evidence: legacySignal.evidence,
        nextStep: legacySignal.projectAngle,
      },
    ])
  })

  it('gives old data the four fixed categories at weight 1 and no recency', () => {
    const result = parseState(legacyState)

    expect(result.ok && result.state.scoring).toEqual({
      categories: legacyCategories,
      halfLifeDays: null,
    })
  })

  it('drops the imported batch list and keeps the tasks', () => {
    const result = parseState(legacyState)

    expect(result.ok && result.state).not.toHaveProperty('importedBatchIds')
    expect(result.ok && result.state.tasks).toEqual([legacyTask])
  })

  it('reads a mix of old and new field names in one signal list', () => {
    const result = parseState({
      ...legacyState,
      signals: [
        legacySignal,
        { id: 2, name: 'Slow search', category: 'Product', mentions: 2, evidence: 'Support tickets.' },
      ],
    })

    expect(result.ok && result.state.signals.map((signal) => signal.name)).toEqual([
      'React + TypeScript',
      'Slow search',
    ])
    expect(result.ok && result.state.signals[1].nextStep).toBe('')
  })

  it('still refuses an old file with a category outside the four it knew', () => {
    const result = parseState({ ...legacyState, signals: [{ ...legacySignal, category: 'Design' }] })

    expect(result).toEqual({
      ok: false,
      error:
        'signals[0].category: expected one of Frontend, Backend, Product, Quality, found "Design".',
    })
  })

  it('names the old field in the message when the old name is blank', () => {
    const result = parseState({ ...legacyState, signals: [{ ...legacySignal, skill: ' ' }] })

    expect(result.ok === false && result.error).toMatch(/^signals\[0\]\.skill:/)
  })

  it('does not count current data as migrated', () => {
    const result = parseState({ ...JSON.parse(JSON.stringify(initialState)), version: 2 })

    expect(result).toMatchObject({ ok: true, migrated: false })
  })
})

describe('old localStorage data', () => {
  it('reports nothing saved as none', () => {
    expect(parseLegacyState(null)).toEqual({ status: 'none' })
  })

  it('migrates a version 1 save', () => {
    const read = parseLegacyState(JSON.stringify(legacyState))

    expect(read.status).toBe('ok')
    expect(read.status === 'ok' && read.state.signals[0].name).toBe('React + TypeScript')
  })

  it('reports unreadable JSON and unexpected shapes without throwing', () => {
    expect(parseLegacyState('{not json')).toMatchObject({ status: 'unreadable' })
    expect(parseLegacyState(JSON.stringify({ signals: [{}], tasks: [] }))).toMatchObject({
      status: 'unreadable',
      reason: 'signals[0].id: expected a whole number, found nothing.',
    })
  })

  it('reads and removes the saved key', () => {
    window.localStorage.setItem(storageKey, JSON.stringify(legacyState))

    expect(readLegacyState().status).toBe('ok')

    removeLegacyState()

    expect(window.localStorage.getItem(storageKey)).toBeNull()
    expect(readLegacyState()).toEqual({ status: 'none' })
  })
})
