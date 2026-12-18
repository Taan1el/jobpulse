import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { initialState, type ProjectTask, type WorkSignal } from '../shared/signaldesk'
import { readFileText } from './local/files'
import { settleWrites } from './local/store'
import { loadWorkspace } from './local/workspace'
import { renderApp } from './test/renderApp'

const importedSignal: WorkSignal = {
  id: 1,
  name: 'Rust + WebAssembly',
  category: 'Frontend',
  mentions: 7,
  evidence: 'Heavy parsing moved off the main thread.',
  nextStep: 'Port the CSV parser to a wasm module.',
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
  fireEvent.change(screen.getByLabelText('Workspace file to import'), {
    target: { files: [file] },
  })
}

const validSnapshot = {
  version: 2,
  exportedAt: '2026-12-15T10:00:00.000Z',
  signals: [importedSignal],
  tasks: [importedTask],
  scoring: initialState.scoring,
}

// The shape written before user-defined categories existed.
const legacySnapshot = {
  exportedAt: '2026-12-15T10:00:00.000Z',
  signals: [
    {
      id: 4,
      skill: 'Accessibility',
      category: 'Quality',
      mentions: 3,
      evidence: 'Keyboard support came up in reviews.',
      projectAngle: 'Add focus styles.',
    },
  ],
  tasks: [importedTask],
  importedBatchIds: ['sample-batch'],
}

describe('Workspace file import', () => {
  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
  })

  it('opens the file picker from the Import workspace file button', async () => {
    const user = userEvent.setup()
    const click = vi
      .spyOn(HTMLInputElement.prototype, 'click')
      .mockImplementation(() => undefined)

    await renderApp()
    await user.click(screen.getByRole('button', { name: 'Import workspace file' }))

    expect(click).toHaveBeenCalledTimes(1)
  })

  it('loads a file into an empty workspace without asking, switches to it and saves it', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true)

    await renderApp()
    chooseFile(snapshotFile(validSnapshot))

    expect(await screen.findByText('Showing 1 of 1 signal')).toBeInTheDocument()
    expect(confirm).not.toHaveBeenCalled()
    expect(screen.getByLabelText('Data source')).toHaveValue('workspace')
    expect(screen.getByRole('button', { name: 'Rust + WebAssembly' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'React + TypeScript' })).not.toBeInTheDocument()
    expect(screen.getByText('Ship the wasm parser')).toBeInTheDocument()
    await waitFor(() =>
      expect(screen.getByRole('status', { name: 'Notifications' })).toHaveTextContent(
        'Imported signals.json: 1 signal, 1 task',
      ),
    )

    const saved = await loadWorkspace<{ state: typeof validSnapshot; unbacked: boolean }>()
    expect(saved?.data.state.signals).toEqual([importedSignal])
    expect(saved?.data.state.tasks).toEqual([importedTask])
    expect(saved?.data.unbacked).toBe(false)
  })

  it('asks before replacing a saved workspace, naming what it holds', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true)

    await renderApp()
    chooseFile(snapshotFile(validSnapshot))
    await screen.findByText('Showing 1 of 1 signal')

    chooseFile(snapshotFile(legacySnapshot, 'older.json'))
    await screen.findByRole('button', { name: 'Accessibility' })

    expect(confirm).toHaveBeenCalledWith(
      'Replace your 1 signal and 1 task in your workspace with the 1 signal and 1 task in older.json? Export first if you want to keep the current data.',
    )
  })

  it('keeps the saved workspace when the confirmation is cancelled', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)

    await renderApp()
    chooseFile(snapshotFile(validSnapshot))
    await screen.findByText('Showing 1 of 1 signal')

    chooseFile(snapshotFile(legacySnapshot, 'older.json'))

    await waitFor(() => expect(confirm).toHaveBeenCalledTimes(1))
    expect(screen.getByRole('button', { name: 'Rust + WebAssembly' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Accessibility' })).not.toBeInTheDocument()
  })

  it('does not touch the sample data when a file is imported', async () => {
    const user = userEvent.setup()

    await renderApp()
    chooseFile(snapshotFile(validSnapshot))
    await screen.findByText('Showing 1 of 1 signal')

    await user.selectOptions(screen.getByLabelText('Data source'), 'sample')

    expect(screen.getByText('Showing 5 of 5 signals')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'React + TypeScript' })).toBeInTheDocument()
  })

  it('names the file, the path and the expected value when it refuses a file', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true)

    await renderApp()
    chooseFile(
      snapshotFile(
        { ...validSnapshot, tasks: [{ ...importedTask, status: 'Blocked' }] },
        'edited.json',
      ),
    )

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent(
      'edited.json was not imported. tasks[0].status: expected Next, In progress or Done, found "Blocked".',
    )
    expect(
      screen.getByRole('button', { name: 'Import workspace file' }),
    ).toHaveAccessibleDescription(alert.textContent ?? '')
    expect(confirm).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'React + TypeScript' })).toBeInTheDocument()

    chooseFile(snapshotFile(validSnapshot))

    expect(await screen.findByText('Showing 1 of 1 signal')).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument())
  })

  it('refuses a file that is not JSON', async () => {
    await renderApp()
    chooseFile(snapshotFile('signals,tasks\n1,2', 'export.csv'))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'export.csv was not imported. The file is not valid JSON.',
    )
  })

  it('loads a file with the old skill and project angle fields and says it was converted', async () => {
    await renderApp()
    chooseFile(snapshotFile(legacySnapshot, 'older.json'))

    expect(await screen.findByRole('button', { name: 'Accessibility' })).toBeInTheDocument()
    await waitFor(() =>
      expect(screen.getByRole('status', { name: 'Notifications' })).toHaveTextContent(
        'Imported older.json (older format, converted): 1 signal, 1 task',
      ),
    )
    expect(screen.getByText('Add focus styles.')).toBeInTheDocument()
  })

  it('reads back a workspace file written by Export workspace', async () => {
    const user = userEvent.setup()
    let exported: Blob | undefined
    vi.spyOn(URL, 'createObjectURL').mockImplementation((blob) => {
      exported = blob as Blob
      return 'blob:signaldesk'
    })
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined)
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined)
    vi.spyOn(window, 'confirm').mockReturnValue(true)

    await renderApp()
    await user.click(screen.getByRole('button', { name: 'Add mention for React + TypeScript' }))
    await user.click(screen.getByRole('button', { name: 'Export workspace' }))
    const exportedText = await readFileText(new File([exported as Blob], 'x.json'))

    await user.click(screen.getByRole('button', { name: 'Reset sample data' }))
    expect(screen.getByText('9 mentions')).toBeInTheDocument()
    chooseFile(snapshotFile(exportedText, 'signaldesk-workspace.json'))

    await screen.findByText('Imported signaldesk-workspace.json: 5 signals, 5 tasks')
    const row = within(screen.getByLabelText('Ranked signals'))
      .getByRole('button', { name: 'React + TypeScript' })
      .closest('tr')
    expect(row).toHaveTextContent('10 mentions x weight 1.1 x recency 1 = 11')
    await settleWrites()
  })
})
