import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import axe from 'axe-core'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import App from './App'

// jsdom has no layout engine and no canvas. Without layout axe cannot measure
// color contrast. Without a canvas, label-content-name-mismatch cannot tell
// icon ligatures from text, so axe 4.14 and newer report it as an error
// ("error-occurred") on the first button it checks. Both need a real browser.
const rulesJsdomCannotCheck = new Set(['color-contrast', 'label-content-name-mismatch'])

// axe reports some problems, such as aria-label on an element without a role,
// as "incomplete" instead of a violation, so both lists are treated as failures.
// Returns "rule-id: selector" strings so a failing test shows what to fix.
async function findViolations(container: HTMLElement) {
  const results = await axe.run(container)

  return [...results.violations, ...results.incomplete]
    .filter((result) => !rulesJsdomCannotCheck.has(result.id))
    .map(
      (result) =>
        `${result.id}: ${result.nodes.map((node) => node.target.join(' ')).join(', ')}`,
    )
}

describe('SignalDesk accessibility', () => {
  beforeEach(() => {
    window.localStorage.clear()
  })

  afterEach(() => {
    cleanup()
  })

  it('has no axe violations on first load', async () => {
    const { container } = render(<App />)

    expect(await findViolations(container)).toEqual([])
  }, 15000)

  it('has no axe violations when a search matches nothing', async () => {
    const user = userEvent.setup()
    const { container } = render(<App />)

    await user.type(
      screen.getByLabelText('Search skills & requirements'),
      'no-such-skill',
    )

    expect(await findViolations(container)).toEqual([])
  }, 15000)

  it('has no axe violations while the form shows errors', async () => {
    const user = userEvent.setup()
    const { container } = render(<App />)

    await user.click(screen.getByRole('button', { name: 'Save signal' }))

    expect(await findViolations(container)).toEqual([])
  }, 15000)

  it('has no axe violations while a signal and a task are being edited', async () => {
    const user = userEvent.setup()
    const { container } = render(<App />)

    await user.click(screen.getByRole('button', { name: 'Edit signal: React + TypeScript' }))
    await user.clear(
      within(screen.getByRole('form', { name: 'Edit React + TypeScript' })).getByLabelText('Skill'),
    )
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    await user.click(screen.getByRole('button', { name: 'Rename: Write component tests' }))
    await user.clear(screen.getByLabelText('Task title'))
    await user.click(screen.getByRole('button', { name: 'Save title' }))

    expect(screen.getAllByText(/^Enter (the skill|a task title)/)).toHaveLength(2)
    expect(await findViolations(container)).toEqual([])
  }, 15000)

  it('has no axe violations while a refused snapshot import is explained', async () => {
    const { container } = render(<App />)

    fireEvent.change(screen.getByLabelText('Snapshot file to import'), {
      target: { files: [new File(['not json'], 'broken.json', { type: 'application/json' })] },
    })
    await screen.findByRole('alert')

    expect(await findViolations(container)).toEqual([])
  }, 15000)
})
