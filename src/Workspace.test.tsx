import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { readFileText } from './local/files'
import { settleWrites } from './local/store'
import { loadMode, loadWorkspace, saveMode, saveWorkspace } from './local/workspace'
import { storageKey } from './state/storage'
import { renderApp } from './test/renderApp'

function csvFile(text: string, name = 'notes.csv') {
  return new File([text], name, { type: 'text/csv' })
}

async function openCsvDialog(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: 'Import CSV' }))
  return screen.findByRole('dialog', { name: 'Import CSV' })
}

function chooseCsv(dialog: HTMLElement, text: string, name?: string) {
  fireEvent.change(within(dialog).getByLabelText('CSV file'), {
    target: { files: [csvFile(text, name)] },
  })
}

const header = 'name,category,mentions,evidence'
const ranked = () => screen.getByLabelText('Ranked signals')

// Captures what Export downloads: the file name and its text.
function captureDownloads() {
  const files: Array<{ name: string; text: Promise<string> }> = []
  let lastBlob: Blob | undefined
  vi.spyOn(URL, 'createObjectURL').mockImplementation((blob) => {
    lastBlob = blob as Blob
    return 'blob:signaldesk'
  })
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined)
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    files.push({ name: this.download, text: readFileText(new File([lastBlob as Blob], 'x')) })
  })
  return files
}

const realNavigator = navigator

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.stubGlobal('navigator', realNavigator)
})

describe('CSV import', () => {
  it('previews counts, lists skipped rows by line number and merges into the workspace on confirm', async () => {
    const user = userEvent.setup()
    await renderApp()

    const dialog = await openCsvDialog(user)
    expect(within(dialog).getByLabelText('CSV file')).toHaveFocus()

    chooseCsv(
      dialog,
      [
        header,
        'Slow export,Issue,3,Two tickets',
        'Dark mode,Request,two,Asked twice',
        'Weekly report,Idea,2,Asked by two teams',
        'Search relevance,Bug,5,Came up in three notes',
      ].join('\r\n'),
      'notes.csv',
    )

    const summary = await within(dialog).findByText(/Merging adds 3 new signals/)
    expect(summary).toHaveTextContent(
      'notes.csv: 4 rows read. Merging adds 3 new signals, updates 0 signals by name and leaves 0 signals unchanged. 1 row will be skipped. Nothing in your workspace is removed. The page switches from the sample data to your workspace.',
    )
    expect(within(dialog).getByText('Skipped rows')).toBeInTheDocument()
    expect(
      within(dialog).getByText('Line 3 mentions must be a whole number from 1 to 1000000, found "two".'),
    ).toBeInTheDocument()
    expect(within(dialog).getByText(/New categories added with weight 1: Bug\./)).toBeInTheDocument()
    // Nothing changed yet.
    expect(screen.getByLabelText('Data source')).toHaveValue('sample')

    await user.click(within(dialog).getByRole('button', { name: 'Merge into workspace' }))

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByLabelText('Data source')).toHaveValue('workspace')
    expect(screen.getByText('Showing 3 of 3 signals')).toBeInTheDocument()
    expect(within(ranked()).getByText('5 mentions x weight 1 x recency 1 = 5')).toBeInTheDocument()
    expect(screen.getByRole('status', { name: 'Notifications' })).toHaveTextContent(
      'Imported notes.csv: 3 new signals, 0 updates',
    )
    // Back on the button that opened the dialog.
    expect(screen.getByRole('button', { name: 'Import CSV' })).toHaveFocus()

    await settleWrites()
    expect(await loadMode()).toBe('workspace')
    const saved = await loadWorkspace<{ state: { signals: unknown[] } }>()
    expect(saved?.data.state.signals).toHaveLength(3)
  })

  it('counts new, updated by name and unchanged rows when merging into saved signals', async () => {
    const user = userEvent.setup()
    await renderApp()
    let dialog = await openCsvDialog(user)
    chooseCsv(dialog, `${header}\nSlow export,Issue,3,Two tickets\nDark mode,Request,2,Asked twice\n`)
    await within(dialog).findByText(/Merging adds 2 new signals/)
    await user.click(within(dialog).getByRole('button', { name: 'Merge into workspace' }))

    dialog = await openCsvDialog(user)
    chooseCsv(
      dialog,
      `${header}\nslow EXPORT,Issue,9,Two tickets\nDark mode,Request,2,Asked twice\nNew one,Idea,1,Fresh\n`,
    )

    expect(await within(dialog).findByText(/Merging adds 1 new signal,/)).toHaveTextContent(
      'Merging adds 1 new signal, updates 1 signal by name and leaves 1 signal unchanged. Nothing in your workspace is removed (it has 2 signals now).',
    )
    expect(within(dialog).queryByText(/switches from the sample data/)).not.toBeInTheDocument()

    await user.click(within(dialog).getByRole('button', { name: 'Merge into workspace' }))

    expect(screen.getByText('Showing 3 of 3 signals')).toBeInTheDocument()
    expect(within(ranked()).getByText('9 mentions x weight 1 x recency 1 = 9')).toBeInTheDocument()
  })

  it('refuses a file with the wrong header, names the columns, and keeps Merge disabled', async () => {
    const user = userEvent.setup()
    await renderApp()
    const dialog = await openCsvDialog(user)

    chooseCsv(dialog, 'title,count\nA,1\n', 'wrong.csv')

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'wrong.csv was not imported. Line 1 is missing the columns name, category, mentions, evidence. Found: title, count.',
    )
    expect(within(dialog).getByRole('button', { name: 'Merge into workspace' })).toBeDisabled()
  })

  it('refuses a file that is mostly bad rows and says nothing was read', async () => {
    const user = userEvent.setup()
    await renderApp()
    const dialog = await openCsvDialog(user)

    chooseCsv(dialog, `${header}\nA,Issue,x,e\nB,Issue,y,e\nC,Issue,1,e\n`)

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      '2 of 3 rows have problems, so nothing was read. First problem: line 2',
    )
  })

  it('does not enable Merge when every row matches what is saved', async () => {
    const user = userEvent.setup()
    await renderApp()
    let dialog = await openCsvDialog(user)
    chooseCsv(dialog, `${header}\nSlow export,Issue,3,Two tickets\n`)
    await within(dialog).findByText(/Merging adds 1 new signal/)
    await user.click(within(dialog).getByRole('button', { name: 'Merge into workspace' }))

    dialog = await openCsvDialog(user)
    chooseCsv(dialog, `${header}\nSlow export,Issue,3,Two tickets\n`)

    expect(await within(dialog).findByText(/There is nothing to merge/)).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Merge into workspace' })).toBeDisabled()
  })

  it('closes with Escape and Cancel without changing anything', async () => {
    const user = userEvent.setup()
    await renderApp()

    await openCsvDialog(user)
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Import CSV' })).toHaveFocus()

    const dialog = await openCsvDialog(user)
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByLabelText('Data source')).toHaveValue('sample')
  })
})

describe('scoring panel', () => {
  it('applies a category weight to every signal in it and shows the new formula', async () => {
    const user = userEvent.setup()
    await renderApp()

    const weight = screen.getByLabelText('Weight', { selector: '#scoring-weight-1' })
    await user.clear(weight)
    await user.type(weight, '2')
    await user.click(screen.getByRole('button', { name: 'Save scoring' }))

    expect(within(ranked()).getByText('7 mentions x weight 2 x recency 1 = 14')).toBeInTheDocument()
    // REST integration now outranks React + TypeScript.
    expect(within(ranked()).getAllByRole('row')[1]).toHaveTextContent('REST integration')
    expect(screen.getByRole('status', { name: 'Notifications' })).toHaveTextContent('Saved scoring settings')
  })

  it('renames a category on its signals and adds a new one', async () => {
    const user = userEvent.setup()
    await renderApp()

    const name = screen.getByLabelText('Category name', { selector: '#scoring-name-0' })
    await user.clear(name)
    await user.type(name, 'Interface')
    await user.click(screen.getByRole('button', { name: 'Add category' }))
    const added = screen.getByLabelText('Category name', { selector: '#scoring-name-4' })
    await user.type(added, 'Research')
    await user.click(screen.getByRole('button', { name: 'Save scoring' }))

    expect(screen.getByRole('button', { name: 'Interface' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Frontend' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Research' })).toBeInTheDocument()
    expect(within(ranked()).getAllByText('Interface')).toHaveLength(2)
  })

  it('keeps Remove disabled for a category that signals use and removes an unused one', async () => {
    const user = userEvent.setup()
    await renderApp()

    expect(screen.getByRole('button', { name: /^Remove Frontend \(used by 2 signals/ })).toBeDisabled()

    await user.click(screen.getByRole('button', { name: 'Add category' }))
    await user.type(screen.getByLabelText('Category name', { selector: '#scoring-name-4' }), 'Temporary')
    await user.click(screen.getByRole('button', { name: 'Remove Temporary' }))

    expect(screen.queryByLabelText('Category name', { selector: '#scoring-name-4' })).not.toBeInTheDocument()
  })

  it('explains an invalid weight, a duplicate name and a bad half-life in a summary that takes focus', async () => {
    const user = userEvent.setup()
    await renderApp()

    const weight = screen.getByLabelText('Weight', { selector: '#scoring-weight-0' })
    await user.clear(weight)
    await user.type(weight, '0')
    await user.click(screen.getByRole('button', { name: 'Save scoring' }))

    const summary = screen.getByRole('region', { name: 'There is a problem' })
    expect(summary).toHaveFocus()
    expect(summary).toHaveTextContent('The weight for "Frontend" must be a number above 0 and at most 100.')
    expect(weight).toHaveValue('0')
    expect(weight).toHaveAttribute('aria-invalid', 'true')
    await user.click(within(summary).getByRole('link'))
    expect(weight).toHaveFocus()

    await user.clear(weight)
    await user.type(weight, '1')
    const second = screen.getByLabelText('Category name', { selector: '#scoring-name-1' })
    await user.clear(second)
    await user.type(second, 'frontend')
    await user.click(screen.getByRole('button', { name: 'Save scoring' }))

    expect(screen.getByRole('region', { name: 'There is a problem' })).toHaveTextContent('The category "frontend" is listed twice. Rename or remove one of them.')

    await user.clear(second)
    await user.type(second, 'Backend')
    await user.type(screen.getByLabelText('Recency half-life in days (optional)'), '0')
    await user.click(screen.getByRole('button', { name: 'Save scoring' }))

    const last = screen.getByRole('region', { name: 'There is a problem' })
    expect(last).toHaveTextContent('The half-life must be a whole number of days from 1 to 3650')
    expect(last).toHaveFocus()
    await user.click(within(last).getByRole('link'))
    expect(screen.getByLabelText('Recency half-life in days (optional)')).toHaveFocus()
  })

  it('turns recency on, so an old dated signal counts for less and an undated one does not', async () => {
    const user = userEvent.setup()
    await renderApp()
    const dialog = await openCsvDialog(user)
    chooseCsv(dialog, `${header},date\nOld note,Topic,3,From long ago,2000-01-01\nUndated note,Topic,3,No date,\n`)
    await within(dialog).findByText(/Merging adds 2 new signals/)
    await user.click(within(dialog).getByRole('button', { name: 'Merge into workspace' }))

    await user.type(screen.getByLabelText('Recency half-life in days (optional)'), '30')
    await user.click(screen.getByRole('button', { name: 'Save scoring' }))

    expect(within(ranked()).getByText('3 mentions x weight 1 x recency 0 = 0')).toBeInTheDocument()
    expect(within(ranked()).getByText('3 mentions x weight 1 x recency 1 = 3')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Old note' }))
    expect(screen.getByText(/Recency 0 because the last mention was \d+ days ago and a mention counts half as much after 30 days/)).toBeInTheDocument()
  })
})

describe('workspace bar', () => {
  it('reminds about a backup after a change and clears the reminder on export', async () => {
    const user = userEvent.setup()
    const files = captureDownloads()
    await renderApp()

    await user.selectOptions(screen.getByLabelText('Data source'), 'workspace')
    expect(screen.queryByText(/Changes are saved in this browser only/)).not.toBeInTheDocument()

    await user.type(screen.getByLabelText('Name'), 'Dark mode')
    await user.type(screen.getByLabelText('Evidence'), 'Asked twice.')
    await user.click(screen.getByRole('button', { name: 'Save signal' }))

    const reminder = await screen.findByText(/Changes are saved in this browser only/)
    await user.click(within(reminder.closest('p') as HTMLElement).getByRole('button', { name: 'Export a backup file' }))

    await waitFor(() => expect(screen.queryByText(/Changes are saved in this browser only/)).not.toBeInTheDocument())
    expect(files[0].name).toBe('signaldesk-workspace.json')
    expect(JSON.parse(await files[0].text).signals[0].name).toBe('Dark mode')
  })

  it('shows no reminder in sample mode, where nothing is saved', async () => {
    const user = userEvent.setup()
    await renderApp()

    await user.click(screen.getByRole('button', { name: 'Add mention for React + TypeScript' }))

    expect(screen.queryByText(/Changes are saved in this browser only/)).not.toBeInTheDocument()
  })

  it('keeps the workspace when the sample data is reset', async () => {
    const user = userEvent.setup()
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    await renderApp()
    const dialog = await openCsvDialog(user)
    chooseCsv(dialog, `${header}\nSlow export,Issue,3,Two tickets\n`)
    await within(dialog).findByText(/Merging adds 1 new signal/)
    await user.click(within(dialog).getByRole('button', { name: 'Merge into workspace' }))
    await user.selectOptions(screen.getByLabelText('Data source'), 'sample')

    await user.click(screen.getByRole('button', { name: 'Add mention for React + TypeScript' }))
    await user.click(screen.getByRole('button', { name: 'Reset sample data' }))

    expect(screen.getByText('9 mentions')).toBeInTheDocument()
    await user.selectOptions(screen.getByLabelText('Data source'), 'workspace')
    expect(within(ranked()).getByText('Slow export')).toBeInTheDocument()
  })

  it('shows the reference sets only with the sample data', async () => {
    const user = userEvent.setup()
    await renderApp()

    expect(screen.getByText('Operations Tracker')).toBeInTheDocument()

    await user.selectOptions(screen.getByLabelText('Data source'), 'workspace')

    expect(screen.queryByText('Operations Tracker')).not.toBeInTheDocument()
  })

  it('asks before clearing the workspace and says what it holds', async () => {
    const user = userEvent.setup()
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValue(true)
    await renderApp()
    const dialog = await openCsvDialog(user)
    chooseCsv(dialog, `${header}\nSlow export,Issue,3,Two tickets\n`)
    await within(dialog).findByText(/Merging adds 1 new signal/)
    await user.click(within(dialog).getByRole('button', { name: 'Merge into workspace' }))

    await user.click(screen.getByRole('button', { name: 'Clear workspace' }))
    expect(screen.getByText('Showing 1 of 1 signal')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Clear workspace' }))

    expect(confirm).toHaveBeenLastCalledWith(
      'Remove your 1 signal and 0 tasks from this browser? This cannot be undone. Export first if you want to keep it.',
    )
    expect(await screen.findByText('No signals yet')).toBeInTheDocument()
    await settleWrites()
    expect(await loadWorkspace()).toBeNull()
  })

  it('moves focus to the data source control when Clear workspace removes itself', async () => {
    const user = userEvent.setup()
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    await renderApp()
    const dialog = await openCsvDialog(user)
    chooseCsv(dialog, `${header}\nSlow export,Issue,3,Two tickets\n`)
    await within(dialog).findByText(/Merging adds 1 new signal/)
    await user.click(within(dialog).getByRole('button', { name: 'Merge into workspace' }))

    await user.click(screen.getByRole('button', { name: 'Clear workspace' }))

    await waitFor(() => expect(screen.queryByRole('button', { name: 'Clear workspace' })).not.toBeInTheDocument())
    await waitFor(() => expect(screen.getByLabelText('Data source')).toHaveFocus())
  })

  it('moves focus to the data source control after Export a backup file removes itself', async () => {
    const user = userEvent.setup()
    captureDownloads()
    await renderApp()
    const dialog = await openCsvDialog(user)
    chooseCsv(dialog, `${header}\nSlow export,Issue,3,Two tickets\n`)
    await within(dialog).findByText(/Merging adds 1 new signal/)
    await user.click(within(dialog).getByRole('button', { name: 'Merge into workspace' }))

    await user.click(await screen.findByRole('button', { name: 'Export a backup file' }))

    await waitFor(() => expect(screen.queryByRole('button', { name: 'Export a backup file' })).not.toBeInTheDocument())
    await waitFor(() => expect(screen.getByLabelText('Data source')).toHaveFocus())
  })

  it('reopens on the workspace with the saved signals', async () => {
    const user = userEvent.setup()
    const first = await renderApp()
    const dialog = await openCsvDialog(user)
    chooseCsv(dialog, `${header}\nSlow export,Issue,3,Two tickets\n`)
    await within(dialog).findByText(/Merging adds 1 new signal/)
    await user.click(within(dialog).getByRole('button', { name: 'Merge into workspace' }))
    await settleWrites()
    first.unmount()

    const { resetStoreForTests } = await import('./local/store')
    resetStoreForTests()
    await renderApp()

    expect(screen.getByLabelText('Data source')).toHaveValue('workspace')
    expect(within(ranked()).getByText('Slow export')).toBeInTheDocument()
  })

  it('tells the person that earlier data was moved, and the notice can be dismissed', async () => {
    const user = userEvent.setup()
    window.localStorage.setItem(
      storageKey,
      JSON.stringify({
        signals: [
          { id: 1, skill: 'Slow export', category: 'Backend', mentions: 4, evidence: 'Tickets.', projectAngle: 'Profile it.' },
        ],
        tasks: [],
      }),
    )

    await renderApp()

    expect(screen.getByText(/Signals saved by an earlier version were moved into your workspace\./)).toBeInTheDocument()
    expect(within(ranked()).getByText('Slow export')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Dismiss' }))

    expect(screen.queryByText(/were moved into your workspace/)).not.toBeInTheDocument()
    expect(screen.getByLabelText('Data source')).toHaveFocus()
  })

  it('says plainly whether the browser agreed to keep the saved workspace', async () => {
    const user = userEvent.setup()
    const persist = vi.fn<() => Promise<boolean>>(async () => false)
    vi.stubGlobal('navigator', { ...navigator, storage: { persist, persisted: async () => false } })
    await renderApp()
    expect(screen.queryByText(/Your browser may clear this workspace/)).not.toBeInTheDocument()

    const dialog = await openCsvDialog(user)
    chooseCsv(dialog, `${header}\nSlow export,Issue,3,Two tickets\n`)
    await within(dialog).findByText(/Merging adds 1 new signal/)
    await user.click(within(dialog).getByRole('button', { name: 'Merge into workspace' }))

    expect(
      await screen.findByText('Your browser may clear this workspace when it runs low on space. Export a backup file to keep a copy.'),
    ).toBeInTheDocument()
    expect(persist).toHaveBeenCalledTimes(1)
  })

  it('explains a workspace that cannot be read and clears it', async () => {
    const user = userEvent.setup()
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    await saveWorkspace({ version: 2, state: { signals: 'oops', tasks: [] }, unbacked: false }, { mode: 'workspace' })
    await saveMode('workspace')

    render(<App />)

    expect(await screen.findByText('Your workspace cannot be read')).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('The workspace saved in this browser cannot be read (signals: expected a list of signals, found "oops")')

    await user.click(screen.getByRole('button', { name: 'Clear workspace' }))

    expect(await screen.findByText('No signals yet')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('refuses to merge a CSV into a workspace that cannot be read', async () => {
    const user = userEvent.setup()
    await saveWorkspace({ version: 2, state: 'broken', unbacked: false }, { mode: 'workspace' })
    await saveMode('workspace')

    render(<App />)
    await screen.findByText('Your workspace cannot be read')
    await user.click(screen.getByRole('button', { name: 'Import CSV' }))

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getAllByRole('alert').some((alert) => /rows cannot be merged into it/.test(alert.textContent ?? ''))).toBe(true)
  })
})

describe('exports', () => {
  it('downloads the ranking as CSV that Import CSV reads back', async () => {
    const user = userEvent.setup()
    const files = captureDownloads()
    await renderApp()

    await user.click(screen.getByRole('button', { name: 'Export ranking CSV' }))

    expect(files[0].name).toBe('signaldesk-ranking.csv')
    const text = await files[0].text
    expect(text.startsWith('rank,name,category,mentions,evidence,source,date,weight,applied_weight,recency,score,formula\r\n')).toBe(true)
    expect(text).toContain('9 mentions x weight 1.1 x recency 1 = 9.9')
    expect(screen.getByRole('status', { name: 'Notifications' })).toHaveTextContent('Exported the ranking of 5 signals as CSV')

    // Feed the downloaded file straight back into the importer.
    const dialog = await openCsvDialog(user)
    chooseCsv(dialog, text, 'signaldesk-ranking.csv')
    expect(await within(dialog).findByText(/Merging adds 5 new signals/)).toBeInTheDocument()
    expect(within(dialog).getByText(/Columns not read: rank, applied_weight, recency, score, formula\./)).toBeInTheDocument()
  })
})
