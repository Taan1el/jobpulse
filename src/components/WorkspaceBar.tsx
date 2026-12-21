import { useEffect, useRef } from 'react'
import type { MouseEvent } from 'react'
import type { WorkspaceMode } from '../local/store'

type WorkspaceBarProps = {
  mode: WorkspaceMode
  busy: boolean
  // The workspace has changes that no exported file holds yet.
  unbacked: boolean
  // The workspace holds data, or a record that cannot be read, that Clear removes.
  canClear: boolean
  // Whether the browser agreed to keep the saved workspace.
  persistence: 'unknown' | 'granted' | 'denied'
  notice: string
  error: string
  onModeChange: (mode: WorkspaceMode) => void
  onResetSample: () => void
  onClear: () => void
  onExportWorkspace: () => void
  onDismissNotice: () => void
}

export function WorkspaceBar({
  mode,
  busy,
  unbacked,
  canClear,
  persistence,
  notice,
  error,
  onModeChange,
  onResetSample,
  onClear,
  onExportWorkspace,
  onDismissNotice,
}: WorkspaceBarProps) {
  const sourceRef = useRef<HTMLSelectElement>(null)
  // A control that removes itself when used: Clear workspace, Export a backup file, Dismiss.
  const leaving = useRef<HTMLElement | null>(null)

  // Once such a control is gone, focus goes to the first control of the bar instead of the page body.
  useEffect(() => {
    const control = leaving.current
    const source = sourceRef.current
    if (!control || !source) {
      return
    }
    if (!control.isConnected) {
      // The select is disabled while an action is running; the next render tries again.
      if (!source.disabled) {
        leaving.current = null
        source.focus()
      }
    } else if (!busy && document.activeElement !== control) {
      // The person moved on without the control going away.
      leaving.current = null
    }
  })

  const removing = (action: () => void) => (event: MouseEvent<HTMLElement>) => {
    leaving.current = event.currentTarget
    action()
  }

  return (
    <section aria-label="Workspace" className="demo-bar">
      <div className="demo-bar-inner workspace-controls">
        <div className="workspace-mode">
          <label htmlFor="workspace-data-source">Data source</label>
          <select
            disabled={busy}
            id="workspace-data-source"
            onChange={(event) => onModeChange(event.target.value as WorkspaceMode)}
            ref={sourceRef}
            value={mode}
          >
            <option value="sample">Sample data</option>
            <option value="workspace">Your workspace</option>
          </select>
        </div>
        <span className="demo-bar-links">
          {mode === 'sample' && (
            <button className="link-btn" onClick={onResetSample} type="button">
              Reset sample data
            </button>
          )}
          {canClear && (
            <button className="link-btn" disabled={busy} onClick={removing(onClear)} type="button">
              Clear workspace
            </button>
          )}
          <a href="https://github.com/Taan1el/jobpulse" rel="noreferrer" target="_blank">
            Source on GitHub
          </a>
        </span>
      </div>
      <div className="demo-bar-inner workspace-notes">
        <p>
          Your data stays in this browser: nothing is uploaded. SignalDesk ranks what you
          enter; it does not collect anything for you.
        </p>
        {/* The messages are paragraphs, which an output element cannot hold. */}
        {/* oxlint-disable-next-line jsx-a11y/prefer-tag-over-role */}
        <div aria-live="polite" role="status">
          {mode === 'workspace' && unbacked && (
            <p>
              Changes are saved in this browser only.{' '}
              <button className="link-btn" onClick={removing(onExportWorkspace)} type="button">
                Export a backup file
              </button>
            </p>
          )}
          {mode === 'workspace' && persistence === 'granted' && (
            <p>Your browser has agreed to keep this workspace unless you clear site data.</p>
          )}
          {mode === 'workspace' && persistence === 'denied' && (
            <p>
              Your browser may clear this workspace when it runs low on space. Export a backup
              file to keep a copy.
            </p>
          )}
          {notice && (
            <p>
              {notice}{' '}
              <button className="link-btn" onClick={removing(onDismissNotice)} type="button">
                Dismiss
              </button>
            </p>
          )}
        </div>
        {error && (
          <p className="field-error" role="alert">
            {error}
          </p>
        )}
      </div>
    </section>
  )
}
