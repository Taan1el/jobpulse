import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'
import { saveMode, saveWorkspace } from './local/workspace'
import { findViolations } from './test/axe'
import App from './App'
import { renderApp } from './test/renderApp'

function csvFile(text: string, name = 'notes.csv') {
  return new File([text], name, { type: 'text/csv' })
}

describe('SignalDesk accessibility', () => {
  afterEach(() => {
    cleanup()
  })

  it('has no axe violations on first load', async () => {
    const { container } = await renderApp()

    expect(await findViolations(container)).toEqual([])
  }, 15000)

  it('has no axe violations in an empty workspace', async () => {
    const user = userEvent.setup()
    const { container } = await renderApp()

    await user.selectOptions(screen.getByLabelText('Data source'), 'workspace')
    await screen.findByText('No signals yet')

    expect(await findViolations(container)).toEqual([])
  }, 15000)

  it('has no axe violations when a search matches nothing', async () => {
    const user = userEvent.setup()
    const { container } = await renderApp()

    await user.type(screen.getByLabelText('Search signals'), 'no-such-signal')

    expect(await findViolations(container)).toEqual([])
  }, 15000)

  it('has no axe violations while the form shows errors', async () => {
    const user = userEvent.setup()
    const { container } = await renderApp()

    await user.click(screen.getByRole('button', { name: 'Save signal' }))

    expect(await findViolations(container)).toEqual([])
  }, 15000)

  it('has no axe violations while a signal and a task are being edited', async () => {
    const user = userEvent.setup()
    const { container } = await renderApp()

    await user.click(screen.getByRole('button', { name: 'Edit signal: React + TypeScript' }))
    await user.clear(
      within(screen.getByRole('form', { name: 'Edit React + TypeScript' })).getByLabelText('Name'),
    )
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    await user.click(screen.getByRole('button', { name: 'Rename: Write component tests' }))
    await user.clear(screen.getByLabelText('Task title'))
    await user.click(screen.getByRole('button', { name: 'Save title' }))

    // The name error appears in the summary and beside the field; the task title error beside its field.
    expect(screen.getAllByText(/^The (name is empty\. Enter a name for the signal|task title is empty)/)).toHaveLength(3)
    expect(await findViolations(container)).toEqual([])
  }, 15000)

  it('has no axe violations while a refused workspace file import is explained', async () => {
    const { container } = await renderApp()

    fireEvent.change(screen.getByLabelText('Workspace file to import'), {
      target: { files: [new File(['not json'], 'broken.json', { type: 'application/json' })] },
    })
    await screen.findByRole('alert')

    expect(await findViolations(container)).toEqual([])
  }, 15000)

  it('has no axe violations in the CSV import dialog, before and after choosing a file', async () => {
    const user = userEvent.setup()
    const { container } = await renderApp()

    await user.click(screen.getByRole('button', { name: 'Import CSV' }))
    const dialog = await screen.findByRole('dialog', { name: 'Import CSV' })

    expect(await findViolations(container)).toEqual([])

    fireEvent.change(within(dialog).getByLabelText('CSV file'), {
      target: {
        files: [
          csvFile(
            'name,category,mentions,evidence\nSlow export,Issue,3,Two tickets\nBad row,Issue,many,x\nDark mode,Request,2,Asked twice\n',
          ),
        ],
      },
    })
    await within(dialog).findByText('Skipped rows')

    expect(await findViolations(container)).toEqual([])
  }, 15000)

  it('has no axe violations when the CSV import refuses a file', async () => {
    const user = userEvent.setup()
    const { container } = await renderApp()

    await user.click(screen.getByRole('button', { name: 'Import CSV' }))
    const dialog = await screen.findByRole('dialog', { name: 'Import CSV' })
    fireEvent.change(within(dialog).getByLabelText('CSV file'), {
      target: { files: [csvFile('title,count\nA,1\n', 'wrong.csv')] },
    })
    await within(dialog).findByRole('alert')

    expect(await findViolations(container)).toEqual([])
  }, 15000)

  it('has no axe violations while the scoring form shows an error', async () => {
    const user = userEvent.setup()
    const { container } = await renderApp()

    await user.clear(screen.getByLabelText('Recency half-life in days (optional)'))
    await user.type(screen.getByLabelText('Recency half-life in days (optional)'), 'soon')
    await user.click(screen.getByRole('button', { name: 'Save scoring' }))
    await screen.findByText(/half-life must be a whole number/)

    expect(await findViolations(container)).toEqual([])
  }, 15000)

  it('has no axe violations with the backup reminder and a notice showing', async () => {
    const user = userEvent.setup()
    const { container } = await renderApp()

    await user.selectOptions(screen.getByLabelText('Data source'), 'workspace')
    await user.type(screen.getByLabelText('Name'), 'Dark mode')
    await user.type(screen.getByLabelText('Evidence'), 'Asked twice.')
    await user.click(screen.getByRole('button', { name: 'Save signal' }))
    await screen.findByText(/Changes are saved in this browser only/)

    expect(await findViolations(container)).toEqual([])
  }, 15000)

  it('has no axe violations when the saved workspace cannot be read', async () => {
    await saveWorkspace({ version: 9, state: null, unbacked: false }, { mode: 'workspace' })
    await saveMode('workspace')
    const { container } = render(<App />)

    await screen.findByText('Your workspace cannot be read')

    expect(await findViolations(container)).toEqual([])
  }, 15000)
})
