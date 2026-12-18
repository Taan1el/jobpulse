import type { WorkspaceMode } from '../local/store'

type WorkspaceBarProps = {
  mode: WorkspaceMode
  busy: boolean
  // The workspace has changes that no exported file holds yet.
  unbacked: boolean
  // The workspace holds data, or a record that cannot be read, that Clear removes.
  canClear: boolean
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
  notice,
  error,
  onModeChange,
  onResetSample,
  onClear,
  onExportWorkspace,
  onDismissNotice,
}: WorkspaceBarProps) {
  return (
    <section aria-label="Workspace" className="demo-bar">
      <div className="demo-bar-inner workspace-controls">
        <div className="workspace-mode">
          <label htmlFor="workspace-data-source">Data source</label>
          <select
            disabled={busy}
            id="workspace-data-source"
            onChange={(event) => onModeChange(event.target.value as WorkspaceMode)}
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
            <button className="link-btn" disabled={busy} onClick={onClear} type="button">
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
              <button className="link-btn" onClick={onExportWorkspace} type="button">
                Export a backup file
              </button>
            </p>
          )}
          {notice && (
            <p>
              {notice}{' '}
              <button className="link-btn" onClick={onDismissNotice} type="button">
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
