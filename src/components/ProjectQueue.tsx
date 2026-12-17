import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import type { ProjectTask } from '../../shared/signaldesk'
import { FieldError } from './SignalFields'

type ProjectQueueProps = {
  tasks: ProjectTask[]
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
  onAdvanceTask,
  onRenameTask,
  onDeleteTask,
}: ProjectQueueProps) {
  const [renamingId, setRenamingId] = useState<number>()
  const [title, setTitle] = useState('')
  const [showError, setShowError] = useState(false)
  // Set by an event handler, applied once the next render has the element.
  const focusTarget = useRef<FocusTarget | undefined>(undefined)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const listRef = useRef<HTMLOListElement>(null)
  const titleError = showError && !title.trim() ? 'Enter a task title.' : undefined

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
