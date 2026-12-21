import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import type { ProjectTask } from '../../shared/signaldesk'
import { FieldError } from './SignalFields'

type ProjectQueueProps = {
  tasks: ProjectTask[]
  signalCount: number
  // Adds tasks for the top-ranked signals; the app says what it added.
  onQueueTop: (count: number) => void
  onAdvanceTask: (taskId: number) => void
  onRenameTask: (taskId: number, title: string) => void
  // Asks for confirmation and returns whether the task was deleted.
  onDeleteTask: (task: ProjectTask) => boolean
}

// The button names the step it performs; the badge already shows the status.
const actionLabels: Record<ProjectTask['status'], string> = {
  Next: 'Start',
  'In progress': 'Complete',
  Done: 'Reopen',
}

type FocusTarget = { kind: 'rename'; taskId: number } | { kind: 'heading' }

export function ProjectQueue({
  tasks,
  signalCount,
  onQueueTop,
  onAdvanceTask,
  onRenameTask,
  onDeleteTask,
}: ProjectQueueProps) {
  const [renamingId, setRenamingId] = useState<number>()
  const [title, setTitle] = useState('')
  const [showError, setShowError] = useState(false)
  const [topCount, setTopCount] = useState('3')
  const [countError, setCountError] = useState<string>()
  // Set by an event handler, applied once the next render has the element.
  const focusTarget = useRef<FocusTarget | undefined>(undefined)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const listRef = useRef<HTMLOListElement>(null)
  const titleError = showError && !title.trim() ? 'The task title is empty. Enter a title for the task.' : undefined

  useEffect(() => {
    const target = focusTarget.current
    focusTarget.current = undefined

    if (!target) {
      return
    }

    if (target.kind === 'heading') {
      headingRef.current?.focus()
    } else {
      listRef.current
        ?.querySelector<HTMLButtonElement>(`[data-rename-task="${target.taskId}"]`)
        ?.focus()
    }
  })

  function startRenaming(task: ProjectTask) {
    setRenamingId(task.id)
    setTitle(task.title)
    setShowError(false)
  }

  function stopRenaming(taskId: number) {
    setRenamingId(undefined)
    setShowError(false)
    focusTarget.current = { kind: 'rename', taskId }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>, taskId: number) {
    event.preventDefault()

    if (!title.trim()) {
      setShowError(true)
      const field = event.currentTarget.elements.namedItem('title')
      if (field instanceof HTMLElement) {
        field.focus()
      }
      return
    }

    onRenameTask(taskId, title.trim())
    stopRenaming(taskId)
  }

  function handleDelete(task: ProjectTask) {
    if (onDeleteTask(task)) {
      if (renamingId === task.id) {
        setRenamingId(undefined)
      }
      focusTarget.current = { kind: 'heading' }
    }
  }

  return (
    <section aria-labelledby="queue-heading">
      <h3 className="panel-heading" id="queue-heading" ref={headingRef} tabIndex={-1}>
        Build order
      </h3>
      <form
        aria-label="Queue top signals"
        className="queue-top"
        noValidate
        onSubmit={(event) => {
          event.preventDefault()
          const count = Number(topCount)
          if (topCount.trim() !== '' && Number.isInteger(count) && count >= 1 && count <= 10) {
            setCountError(undefined)
            onQueueTop(count)
            return
          }
          setCountError('The number of signals to queue must be a whole number from 1 to 10. Enter a number in that range.')
          const field = event.currentTarget.elements.namedItem('count')
          if (field instanceof HTMLElement) {
            field.focus()
          }
        }}
      >
        <div className="form-group">
          <label htmlFor="queue-top-count">Top signals to queue</label>
          <input
            aria-describedby={countError ? 'queue-top-count-error' : undefined}
            aria-invalid={countError ? true : undefined}
            id="queue-top-count"
            max={10}
            min={1}
            name="count"
            onChange={(event) => {
              setTopCount(event.target.value)
              setCountError(undefined)
            }}
            type="number"
            value={topCount}
          />
          <FieldError id="queue-top-count-error" message={countError} />
        </div>
        <button className="btn btn-secondary" disabled={signalCount === 0} type="submit">
          Queue top signals
        </button>
      </form>
      {tasks.length === 0 ? (
        <p className="queue-empty">No tasks in the build order.</p>
      ) : (
        <ol className="queue-list" ref={listRef}>
          {tasks.map((task) => {
            const statusClass = task.status.toLowerCase().replace(' ', '-')
            const actionLabel = actionLabels[task.status]
            const renaming = renamingId === task.id
            const inputId = `task-title-${task.id}`

            return (
              <li key={task.id}>
                <article className={`queue-item status-${statusClass}`}>
                  {renaming ? (
                    <form
                      aria-label={`Rename ${task.title}`}
                      className="queue-rename"
                      noValidate
                      onSubmit={(event) => handleSubmit(event, task.id)}
                    >
                      <label htmlFor={inputId}>Task title</label>
                      <input
                        aria-describedby={titleError ? `${inputId}-error` : undefined}
                        aria-invalid={titleError ? true : undefined}
                        // The field opens because the user asked to rename this task.
                        // oxlint-disable-next-line jsx-a11y/no-autofocus
                        autoFocus
                        id={inputId}
                        name="title"
                        onChange={(event) => setTitle(event.target.value)}
                        required
                        value={title}
                      />
                      <FieldError id={`${inputId}-error`} message={titleError} />
                      <div className="detail-actions">
                        <button className="btn btn-secondary" type="submit">
                          Save title
                        </button>
                        <button
                          className="btn btn-text"
                          onClick={() => stopRenaming(task.id)}
                          type="button"
                        >
                          Cancel
                        </button>
                      </div>
                    </form>
                  ) : (
                    <>
                      <div className="queue-item-body">
                        <span className={`task-badge status-${statusClass}`}>
                          {task.status}
                        </span>
                        <h3>{task.title}</h3>
                        <p>{task.requirement}</p>
                      </div>
                      <div className="detail-actions">
                        <button
                          aria-label={`${actionLabel}: ${task.title}`}
                          className="queue-action-btn"
                          onClick={() => onAdvanceTask(task.id)}
                          type="button"
                        >
                          {actionLabel}
                        </button>
                        <button
                          aria-label={`Rename: ${task.title}`}
                          className="btn btn-text"
                          data-rename-task={task.id}
                          onClick={() => startRenaming(task)}
                          type="button"
                        >
                          Rename
                        </button>
                        <button
                          aria-label={`Delete: ${task.title}`}
                          className="btn btn-text btn-danger"
                          onClick={() => handleDelete(task)}
                          type="button"
                        >
                          Delete
                        </button>
                      </div>
                    </>
                  )}
                </article>
              </li>
            )
          })}
        </ol>
      )}
    </section>
  )
}
