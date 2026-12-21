import { cleanup, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { settleWrites } from './local/store'
import { loadWorkspace } from './local/workspace'
import { renderApp } from './test/renderApp'

describe('SignalDesk', () => {
  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
  })

  it('shows the sample reference sets and the build queue', async () => {
    await renderApp()

    expect(screen.getByRole('heading', { name: 'SignalDesk' })).toBeInTheDocument()
    expect(screen.getByText('Operations Tracker')).toBeInTheDocument()
    expect(screen.getByText('Full-stack dashboard profile')).toBeInTheDocument()
    expect(screen.getByText('High relevance')).toBeInTheDocument()
    expect(screen.getByText('Write component tests')).toBeInTheDocument()
  })

  it('shows no connection states, since nothing is fetched', async () => {
    await renderApp()

    expect(screen.queryByText(/connection state/i)).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Loading' })).not.toBeInTheDocument()
  })

  it('states the scope and where the data stays', async () => {
    await renderApp()

    expect(
      screen.getByText(/Your data stays in this browser: nothing is uploaded\./),
    ).toBeInTheDocument()
    expect(
      screen.getByText(/it does not collect anything for you/),
    ).toBeInTheDocument()
  })

  it('filters signals by category', async () => {
    const user = userEvent.setup()

    await renderApp()

    await user.click(screen.getByRole('button', { name: 'Backend' }))

    const signalList = screen.getByLabelText('Ranked signals')

    expect(within(signalList).getByText('REST integration')).toBeInTheDocument()
    expect(within(signalList).queryByText('React + TypeScript')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Backend' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
  })

  it('shows the formula behind each rank', async () => {
    await renderApp()

    const signalList = screen.getByLabelText('Ranked signals')

    // Frontend weighs 1.1 in the sample data, so 9 mentions score 9.9.
    expect(
      within(signalList).getByText('9 mentions x weight 1.1 x recency 1 = 9.9'),
    ).toBeInTheDocument()
    expect(
      within(signalList).getByText('7 mentions x weight 1 x recency 1 = 7'),
    ).toBeInTheDocument()
  })

  it('adds a new signal to the sample data without saving it', async () => {
    const user = userEvent.setup()

    await renderApp()

    await user.type(screen.getByLabelText('Name'), 'Accessibility')
    await user.selectOptions(screen.getByLabelText('Category'), 'Quality')
    await user.type(
      screen.getByLabelText('Evidence'),
      'Frontend reviews mention accessible interfaces and semantic markup.',
    )
    await user.click(screen.getByRole('button', { name: 'Save signal' }))

    expect(
      within(screen.getByLabelText('Ranked signals')).getByText('Accessibility'),
    ).toBeInTheDocument()
    await settleWrites()
    expect(await loadWorkspace()).toBeNull()
  })

  it('saves a signal added in the workspace in IndexedDB', async () => {
    const user = userEvent.setup()

    await renderApp()
    await user.selectOptions(screen.getByLabelText('Data source'), 'workspace')
    await screen.findByText('No signals yet')

    await user.type(screen.getByLabelText('Name'), 'Dark mode')
    await user.type(screen.getByLabelText('Evidence'), 'Asked for twice this week.')
    await user.click(screen.getByRole('button', { name: 'Save signal' }))

    expect(
      within(screen.getByLabelText('Ranked signals')).getByText('Dark mode'),
    ).toBeInTheDocument()
    await settleWrites()
    const saved = await loadWorkspace<{ state: { signals: Array<{ name: string }> } }>()
    expect(saved?.data.state.signals.map((signal) => signal.name)).toEqual(['Dark mode'])
  })

  it('shows inline errors instead of saving an incomplete signal', async () => {
    const user = userEvent.setup()

    await renderApp()

    await user.type(screen.getByLabelText('Name'), '   ')
    await user.click(screen.getByRole('button', { name: 'Save signal' }))

    const nameInput = screen.getByLabelText('Name')
    const summary = screen.getByRole('region', { name: 'There is a problem' })

    expect(summary).toHaveFocus()
    expect(within(summary).getAllByRole('link').map((link) => link.textContent)).toEqual([
      'The name is empty. Enter a name for the signal.',
      'The evidence is empty. Describe where the signal came up.',
    ])
    expect(nameInput).toHaveAttribute('aria-invalid', 'true')
    expect(nameInput).toHaveAccessibleDescription('The name is empty. Enter a name for the signal.')
    expect(screen.getByLabelText('Evidence')).toHaveAccessibleDescription(
      'The evidence is empty. Describe where the signal came up.',
    )
    // What was typed is kept, and a link takes focus to its field.
    expect(nameInput).toHaveValue('   ')
    await user.click(within(summary).getByRole('link', { name: /^The name is empty/ }))
    expect(nameInput).toHaveFocus()
    expect(screen.getByText('Showing 5 of 5 signals')).toBeInTheDocument()

    await user.type(nameInput, 'GraphQL')

    expect(nameInput).not.toHaveAttribute('aria-invalid')
  })

  it('moves focus back to the summary on every failed submit', async () => {
    const user = userEvent.setup()
    await renderApp()

    await user.click(screen.getByRole('button', { name: 'Save signal' }))
    expect(screen.getByRole('region', { name: 'There is a problem' })).toHaveFocus()

    await user.click(screen.getByLabelText('Next step (optional)'))
    await user.click(screen.getByRole('button', { name: 'Save signal' }))

    expect(screen.getByRole('region', { name: 'There is a problem' })).toHaveFocus()
  })

  it('does not require a next step', async () => {
    const user = userEvent.setup()

    await renderApp()

    await user.type(screen.getByLabelText('Name'), 'GraphQL')
    await user.type(screen.getByLabelText('Evidence'), 'Came up in two notes.')
    await user.click(screen.getByRole('button', { name: 'Save signal' }))

    expect(screen.getByText('Showing 6 of 6 signals')).toBeInTheDocument()
  })

  it('points to Add mention when the name is already tracked', async () => {
    const user = userEvent.setup()

    await renderApp()

    await user.type(screen.getByLabelText('Name'), 'rest integration')
    await user.type(screen.getByLabelText('Evidence'), 'Seen in another project note.')
    await user.click(screen.getByRole('button', { name: 'Save signal' }))

    expect(screen.getByLabelText('Name')).toHaveAccessibleDescription(
      '"rest integration" is already tracked. Use "Add mention" on its row instead.',
    )
    expect(screen.getByText('Showing 5 of 5 signals')).toBeInTheDocument()
  })

  it('moves a task through the build queue', async () => {
    const user = userEvent.setup()
    const task = 'Deploy a preview build'

    await renderApp()

    await user.click(screen.getByRole('button', { name: `Start: ${task}` }))

    const taskCard = screen
      .getByRole('button', { name: `Complete: ${task}` })
      .closest('article')

    expect(taskCard).toHaveTextContent('In progress')

    await user.click(
      within(taskCard as HTMLElement).getByRole('button', { name: `Complete: ${task}` }),
    )

    expect(taskCard).toHaveTextContent('Done')
    expect(
      within(taskCard as HTMLElement).getByRole('button', { name: `Reopen: ${task}` }),
    ).toBeInTheDocument()
  })

  it('queues the top signals in rank order and skips ones already queued', async () => {
    const user = userEvent.setup()

    await renderApp()

    await user.clear(screen.getByLabelText('Top signals to queue'))
    await user.type(screen.getByLabelText('Top signals to queue'), '2')
    await user.click(screen.getByRole('button', { name: 'Queue top signals' }))

    const queue = screen.getByRole('region', { name: 'Build order' })
    const titles = within(queue)
      .getAllByRole('heading', { level: 3 })
      .map((heading) => heading.textContent)

    expect(titles.slice(-2)).toEqual([
      'Build an interactive dashboard with typed components and state.',
      'Show clean loading, error, empty, and saved states around data flows.',
    ])
    expect(screen.getByRole('status', { name: 'Notifications' })).toHaveTextContent(
      'Queued 2 tasks from the top 2, in rank order',
    )

    await user.click(screen.getByRole('button', { name: 'Queue top signals' }))

    expect(screen.getByRole('status', { name: 'Notifications' })).toHaveTextContent(
      'The top 2 signals already have open tasks',
    )
    expect(within(queue).getAllByRole('heading', { level: 3 })).toHaveLength(titles.length)
  })

  it('filters signals using the live search input', async () => {
    const user = userEvent.setup()

    await renderApp()

    await user.type(screen.getByLabelText('Search signals'), 'testing')

    const signalList = screen.getByLabelText('Ranked signals')
    expect(within(signalList).getByText('Testing and linting')).toBeInTheDocument()
    expect(within(signalList).queryByText('React + TypeScript')).not.toBeInTheDocument()
  })

  it('shows an empty state when search query matches nothing', async () => {
    const user = userEvent.setup()

    await renderApp()

    await user.type(screen.getByLabelText('Search signals'), 'NonExistentSignalXYZ')

    expect(screen.getByText('No matching signals')).toBeInTheDocument()
    expect(screen.getByText(/Try adjusting your search query/)).toBeInTheDocument()
  })

  it('sorts signals alphabetically when selected', async () => {
    const user = userEvent.setup()

    await renderApp()

    await user.selectOptions(screen.getByLabelText('Sort by'), 'alphabetical')

    const table = screen.getByLabelText('Ranked signals')
    const nameButtons = within(table).getAllByRole('button', {
      name: (accessibleName) => !accessibleName.startsWith('Add mention'),
    })

    expect(nameButtons[0]).toHaveTextContent('Component systems')
  })

  it('keeps each signal at its overall rank when the list is sorted differently', async () => {
    const user = userEvent.setup()

    await renderApp()

    await user.selectOptions(screen.getByLabelText('Sort by'), 'alphabetical')

    const row = screen.getByRole('button', { name: 'Component systems' }).closest('tr')
    // 4 mentions x 1.1 = 4.4, below Testing and linting at 5.
    expect(row).toHaveTextContent(/^5/)
  })

  it('resets demo data back to default baseline', async () => {
    const user = userEvent.setup()
    vi.spyOn(window, 'confirm').mockReturnValue(true)

    await renderApp()

    // React + TypeScript is the strongest signal, so it starts selected.
    await user.click(screen.getByRole('button', { name: 'Add mention for React + TypeScript' }))
    expect(screen.getByText('10 mentions')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Reset sample data' }))

    expect(screen.getByText('9 mentions')).toBeInTheDocument()
  })

  it('announces actions through a status region that stays mounted', async () => {
    const user = userEvent.setup()

    await renderApp()

    const notifications = screen.getByRole('status', { name: 'Notifications' })
    expect(notifications).toBeEmptyDOMElement()

    await user.click(screen.getByRole('button', { name: 'Add mention for React + TypeScript' }))

    expect(notifications).toHaveTextContent('Incremented mentions for React + TypeScript')
  })

  it('reports how many signals match the current filters', async () => {
    const user = userEvent.setup()

    await renderApp()

    expect(screen.getByText('Showing 5 of 5 signals')).toBeInTheDocument()

    await user.type(screen.getByLabelText('Search signals'), 'testing')

    expect(screen.getByText('Showing 1 of 5 signals')).toBeInTheDocument()
  })
})
