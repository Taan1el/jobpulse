import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { initialState } from '../shared/signaldesk'
import App from './App'
import { storageKey } from './state/storage'

function saved() {
  return JSON.parse(window.localStorage.getItem(storageKey) ?? '{}')
}

function detailPanel() {
  return screen.getByRole('region', { name: 'Selected signal' })
}

function buildOrder() {
  return screen.getByRole('region', { name: 'Build order' })
}

function notifications() {
  return screen.getByRole('status', { name: 'Notifications' })
}

describe('Editing and deleting signals', () => {
  beforeEach(() => {
    window.localStorage.clear()
  })

  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
  })

  it('edits the selected signal, keeps its mentions and saves it', async () => {
    const user = userEvent.setup()
    render(<App />)

    await user.click(screen.getByRole('button', { name: 'REST integration' }))
    await user.click(screen.getByRole('button', { name: 'Edit signal: REST integration' }))

    const form = screen.getByRole('form', { name: 'Edit REST integration' })
    const skill = within(form).getByLabelText('Skill')
    expect(skill).toHaveFocus()
    expect(skill).toHaveValue('REST integration')
    expect(within(form).getByText('Editing keeps its 7 mentions.')).toBeInTheDocument()

    await user.clear(skill)
    await user.type(skill, 'REST and GraphQL clients')
    await user.selectOptions(within(form).getByLabelText('Category'), 'Frontend')
    await user.click(within(form).getByRole('button', { name: 'Save changes' }))

    expect(screen.queryByRole('form', { name: /^Edit / })).not.toBeInTheDocument()
    expect(
      within(detailPanel()).getByRole('heading', { name: 'REST and GraphQL clients' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Edit signal: REST and GraphQL clients' }),
    ).toHaveFocus()
    expect(notifications()).toHaveTextContent('Saved changes to "REST and GraphQL clients"')

    const edited = saved().signals.find((signal: { id: number }) => signal.id === 2)
    expect(edited).toMatchObject({
      skill: 'REST and GraphQL clients',
      category: 'Frontend',
      mentions: 7,
    })
  })

  it('refuses a blank field or a skill another signal tracks', async () => {
    const user = userEvent.setup()
    render(<App />)

    await user.click(screen.getByRole('button', { name: 'Edit signal: React + TypeScript' }))
    const form = screen.getByRole('form', { name: 'Edit React + TypeScript' })
    const skill = within(form).getByLabelText('Skill')

    await user.clear(skill)
    await user.type(skill, 'rest integration')
    await user.clear(within(form).getByLabelText('Evidence'))
    await user.click(within(form).getByRole('button', { name: 'Save changes' }))

    expect(skill).toHaveFocus()
    expect(skill).toHaveAccessibleDescription(
      'Another signal already tracks "rest integration".',
    )
    expect(within(form).getByLabelText('Evidence')).toHaveAccessibleDescription(
      'Describe where the requirement appeared.',
    )
    expect(saved().signals[0].skill).toBe('React + TypeScript')
  })

  it('lets a signal keep its own skill in another case', async () => {
    const user = userEvent.setup()
    render(<App />)

    await user.click(screen.getByRole('button', { name: 'Edit signal: React + TypeScript' }))
    const form = screen.getByRole('form', { name: 'Edit React + TypeScript' })
    const editSkill = within(form).getByLabelText('Skill')

    await user.clear(editSkill)
    await user.type(editSkill, 'react + typescript')
    await user.click(within(form).getByRole('button', { name: 'Save changes' }))

    expect(
      within(detailPanel()).getByRole('heading', { name: 'react + typescript' }),
    ).toBeInTheDocument()
  })

  it('cancels an edit without changing the signal', async () => {
    const user = userEvent.setup()
    render(<App />)

    await user.click(screen.getByRole('button', { name: 'Edit signal: React + TypeScript' }))
    const form = screen.getByRole('form', { name: 'Edit React + TypeScript' })
    await user.type(within(form).getByLabelText('Skill'), ' changed')
    await user.click(within(form).getByRole('button', { name: 'Cancel' }))

    expect(
      within(detailPanel()).getByRole('heading', { name: 'React + TypeScript' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Edit signal: React + TypeScript' })).toHaveFocus()
  })

  it('leaves edit mode when another signal is selected', async () => {
    const user = userEvent.setup()
    render(<App />)

    await user.click(screen.getByRole('button', { name: 'Edit signal: React + TypeScript' }))
    await user.click(screen.getByRole('button', { name: 'SaaS workflows' }))

    expect(screen.queryByRole('form', { name: /^Edit / })).not.toBeInTheDocument()
    expect(
      within(detailPanel()).getByRole('heading', { name: 'SaaS workflows' }),
    ).toBeInTheDocument()
  })

  it('deletes a signal after confirmation and selects the top signal', async () => {
    const user = userEvent.setup()
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true)
    render(<App />)

    await user.click(screen.getByRole('button', { name: 'React + TypeScript' }))
    await user.click(screen.getByRole('button', { name: 'Delete signal: React + TypeScript' }))

    expect(confirm).toHaveBeenCalledWith(
      'Delete "React + TypeScript" and its 9 mentions? This cannot be undone. Export first if you want to keep it.',
    )
    expect(screen.queryByRole('button', { name: 'React + TypeScript' })).not.toBeInTheDocument()
    expect(screen.getByText('Showing 4 of 4 signals')).toBeInTheDocument()
    const heading = within(detailPanel()).getByRole('heading', { name: 'REST integration' })
    expect(heading).toHaveFocus()
    expect(notifications()).toHaveTextContent('Deleted signal: "React + TypeScript"')
    expect(saved().signals.map((signal: { id: number }) => signal.id)).toEqual([2, 3, 4, 5])
  })

  it('keeps the signal when the deletion is cancelled', async () => {
    const user = userEvent.setup()
    vi.spyOn(window, 'confirm').mockReturnValue(false)
    render(<App />)

    await user.click(screen.getByRole('button', { name: 'Delete signal: React + TypeScript' }))

    expect(screen.getByRole('button', { name: 'React + TypeScript' })).toBeInTheDocument()
    expect(screen.getByText('Showing 5 of 5 signals')).toBeInTheDocument()
  })

  it('says how to add a signal once every signal is deleted', async () => {
    const user = userEvent.setup()
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    render(<App />)

    for (let count = initialState.signals.length; count > 0; count -= 1) {
      await user.click(screen.getByRole('button', { name: /^Delete signal: / }))
    }

    expect(screen.getByText('No signals yet')).toBeInTheDocument()
    expect(
      within(detailPanel()).getByText('Add a technical signal to see its detail here.'),
    ).toHaveFocus()
  })
})

describe('Renaming and deleting tasks', () => {
  beforeEach(() => {
    window.localStorage.clear()
  })

  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
  })

  it('renames a task in place and keeps its status', async () => {
    const user = userEvent.setup()
    render(<App />)

    await user.click(screen.getByRole('button', { name: 'Rename: Write component tests' }))
    const field = within(buildOrder()).getByLabelText('Task title')
    expect(field).toHaveFocus()

    await user.clear(field)
    await user.type(field, 'Write reducer and component tests')
    await user.click(within(buildOrder()).getByRole('button', { name: 'Save title' }))

    expect(
      within(buildOrder()).getByRole('heading', { name: 'Write reducer and component tests' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Rename: Write reducer and component tests' }),
    ).toHaveFocus()
    expect(notifications()).toHaveTextContent('Renamed task to "Write reducer and component tests"')
    expect(saved().tasks[2]).toMatchObject({
      title: 'Write reducer and component tests',
      status: 'In progress',
    })
  })

  it('refuses a blank title and cancels back to the Rename button', async () => {
    const user = userEvent.setup()
    render(<App />)

    await user.click(screen.getByRole('button', { name: 'Rename: Write component tests' }))
    const field = within(buildOrder()).getByLabelText('Task title')
    await user.clear(field)
    await user.click(within(buildOrder()).getByRole('button', { name: 'Save title' }))

    expect(field).toHaveFocus()
    expect(field).toHaveAccessibleDescription('Enter a task title.')

    await user.click(within(buildOrder()).getByRole('button', { name: 'Cancel' }))

    expect(screen.getByRole('button', { name: 'Rename: Write component tests' })).toHaveFocus()
  })

  it('deletes a task after confirmation and keeps it when cancelled', async () => {
    const user = userEvent.setup()
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValue(true)
    render(<App />)

    await user.click(screen.getByRole('button', { name: 'Delete: Deploy a preview build' }))
    expect(within(buildOrder()).getByText('Deploy a preview build')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Delete: Deploy a preview build' }))

    expect(confirm).toHaveBeenLastCalledWith(
      'Delete the task "Deploy a preview build"? This cannot be undone.',
    )
    expect(within(buildOrder()).queryByText('Deploy a preview build')).not.toBeInTheDocument()
    expect(within(buildOrder()).getByRole('heading', { name: 'Build order' })).toHaveFocus()
    expect(notifications()).toHaveTextContent('Deleted task: "Deploy a preview build"')
    expect(saved().tasks).toHaveLength(initialState.tasks.length - 1)
  })
})
