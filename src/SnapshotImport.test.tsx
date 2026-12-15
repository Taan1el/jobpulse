import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { initialState, type ProjectTask, type WorkSignal } from '../shared/signaldesk'
import App from './App'
import { storageKey } from './state/storage'

const importedSignal: WorkSignal = {
  id: 1,
  skill: 'Rust + WebAssembly',
  category: 'Frontend',
  mentions: 7,
  evidence: 'Heavy parsing moved off the main thread.',
  projectAngle: 'Port the CSV parser to a wasm module.',
}

const importedTask: ProjectTask = {
  id: 1,
  title: 'Ship the wasm parser',
  requirement: 'Rust, WebAssembly',
  status: 'Next',
}

function snapshotFile(contents: unknown, name = 'signals.json') {
  const text = typeof contents === 'string' ? contents : JSON.stringify(contents)
  return new File([text], name, { type: 'application/json' })
}

function chooseFile(file: File) {
  fireEvent.change(screen.getByLabelText('Snapshot file to import'), {
    target: { files: [file] },
  })
}

const validSnapshot = {
  exportedAt: '2026-12-15T10:00:00.000Z',
  signals: [importedSignal],
  tasks: [importedTask],
}

describe('Snapshot import', () => {
  beforeEach(() => {
    window.localStorage.clear()
  })

  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
  })

  it('opens the file picker from the Import JSON button', async () => {
    const user = userEvent.setup()
    const click = vi
      .spyOn(HTMLInputElement.prototype, 'click')
      .mockImplementation(() => undefined)

    render(<App />)
    await user.click(screen.getByRole('button', { name: 'Import JSON' }))

    expect(click).toHaveBeenCalledTimes(1)
  })

  it('replaces signals and tasks after confirmation and saves them', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true)

    render(<App />)
    chooseFile(snapshotFile(validSnapshot))

    expect(await screen.findByText('Showing 1 of 1 signal')).toBeInTheDocument()
    expect(confirm).toHaveBeenCalledWith(
      `Replace your ${initialState.signals.length} signals and ${initialState.tasks.length} tasks with the 1 signal and 1 task in signals.json? Export first if you want to keep the current data.`,
    )
    expect(screen.getByRole('button', { name: 'Rust + WebAssembly' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'React + TypeScript' })).not.toBeInTheDocument()
    expect(screen.getByText('Ship the wasm parser')).toBeInTheDocument()
    expect(screen.getByRole('status', { name: 'Notifications' })).toHaveTextContent(
      'Imported signals.json: 1 signal, 1 task',
    )

    const saved = JSON.parse(window.localStorage.getItem(storageKey) ?? '{}')
    expect(saved.signals).toEqual([importedSignal])
    expect(saved.tasks).toEqual([importedTask])
  })

  it('keeps the current data when the confirmation is cancelled', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)

    render(<App />)
    chooseFile(snapshotFile(validSnapshot))

    await waitFor(() => expect(confirm).toHaveBeenCalledTimes(1))
    expect(screen.getByRole('button', { name: 'React + TypeScript' })).toBeInTheDocument()
    expect(screen.queryByText('Ship the wasm parser')).not.toBeInTheDocument()
  })

  it('explains why a file was refused and changes nothing', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true)

    render(<App />)
    chooseFile(
      snapshotFile(
        { ...validSnapshot, tasks: [{ ...importedTask, status: 'Blocked' }] },
        'edited.json',
      ),
    )

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent(
      'edited.json was not imported. Task 1 needs an id, a title, a requirement and a status (Next, In progress or Done).',
    )
    expect(screen.getByRole('button', { name: 'Import JSON' })).toHaveAccessibleDescription(
      alert.textContent ?? '',
    )
    expect(confirm).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'React + TypeScript' })).toBeInTheDocument()

    chooseFile(snapshotFile(validSnapshot))

    expect(await screen.findByText('Showing 1 of 1 signal')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('refuses a file that is not JSON', async () => {
    render(<App />)
    chooseFile(snapshotFile('signals,tasks\n1,2', 'export.csv'))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'export.csv was not imported. The file is not valid JSON.',
    )
  })

  it('round-trips a file written by Export JSON', async () => {
    const user = userEvent.setup()
    let exported: Blob | undefined
    vi.spyOn(URL, 'createObjectURL').mockImplementation((blob) => {
      exported = blob as Blob
      return 'blob:signaldesk'
    })
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined)
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined)
    vi.spyOn(window, 'confirm').mockReturnValue(true)

    render(<App />)
    await user.click(screen.getByRole('button', { name: 'Add mention for React + TypeScript' }))
    await user.click(screen.getByRole('button', { name: 'Export JSON' }))
    const exportedText = await new Promise<string>((resolve) => {
      const reader = new FileReader()
      reader.onload = () => resolve(String(reader.result))
      reader.readAsText(exported as Blob)
    })
    const before = window.localStorage.getItem(storageKey)

    await user.click(screen.getByRole('button', { name: 'Reset sample data' }))
    chooseFile(snapshotFile(exportedText))

    const savedState = () => JSON.parse(window.localStorage.getItem(storageKey) ?? '{}')
    await waitFor(() => expect(savedState()).toEqual(JSON.parse(before ?? '{}')))
    expect(savedState().signals[0].mentions).toBe(initialState.signals[0].mentions + 1)
  })
})
