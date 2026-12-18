import { useRef, useState } from 'react'
import type { SignalDeskState } from '../../shared/signaldesk'
import { maxCsvBytes, parseSignalCsv, type SkippedRow } from '../local/csv'
import { readFileText } from '../local/files'
import { previewMerge, type MergePreview } from '../state/merge'
import { formatCount } from '../utils/pluralize'
import { Dialog } from './Dialog'

type CsvImportDialogProps = {
  // The workspace the file is merged into.
  workspace: SignalDeskState
  // True when the page shows the sample data, which the merge does not touch.
  fromSample: boolean
  onClose: () => void
  onMerge: (preview: MergePreview, fileName: string) => void
}

type Loaded = {
  fileName: string
  preview: MergePreview
  skipped: SkippedRow[]
  ignoredColumns: string[]
  rowCount: number
}

const shownProblems = 10

// Reads a CSV file, shows what merging it would do, and merges only after the
// counts are confirmed. A bad header or a mostly bad file is refused whole.
export function CsvImportDialog({ workspace, fromSample, onClose, onMerge }: CsvImportDialogProps) {
  const [loaded, setLoaded] = useState<Loaded>()
  const [error, setError] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)

  async function choose(file: File | undefined) {
    setLoaded(undefined)
    setError('')
    if (!file) {
      return
    }
    if (file.size > maxCsvBytes) {
      setError(`${file.name} is larger than 1 MB, so it was not read.`)
      return
    }

    let text: string
    try {
      text = await readFileText(file)
    } catch {
      setError(`${file.name} could not be read.`)
      return
    }

    const result = parseSignalCsv(text)
    if (!result.ok) {
      setError(`${file.name} was not imported. ${result.error}`)
      return
    }

    setLoaded({
      fileName: file.name,
      preview: previewMerge(workspace, result.rows),
      skipped: result.skipped,
      ignoredColumns: result.ignoredColumns,
      rowCount: result.rowCount,
    })
  }

  const changes = loaded ? loaded.preview.added.length + loaded.preview.updated.length : 0

  return (
    <Dialog
      footer={
        <>
          <button className="btn btn-secondary" onClick={onClose} type="button">
            Cancel
          </button>
          <button
            className="btn btn-primary"
            disabled={!loaded || changes === 0}
            onClick={() => loaded && onMerge(loaded.preview, loaded.fileName)}
            type="button"
          >
            Merge into workspace
          </button>
        </>
      }
      initialFocusRef={fileRef}
      onClose={onClose}
      title="Import CSV"
    >
      <p>
        Choose a CSV file with the header <code>name,category,mentions,evidence</code>. The
        columns <code>source</code>, <code>date</code> (YYYY-MM-DD) and <code>weight</code> are
        optional. Rows are matched to your signals by name.
      </p>
      <div className="form-group">
        <label htmlFor="csv-file">CSV file</label>
        <input
          accept=".csv,text/csv"
          id="csv-file"
          onChange={(event) => void choose(event.target.files?.[0])}
          ref={fileRef}
          type="file"
        />
      </div>
      {/* The summary holds paragraphs and a list, which an output element cannot. */}
      {/* oxlint-disable-next-line jsx-a11y/prefer-tag-over-role */}
      <div role="status">
        {loaded && (
          <>
            <p className="import-summary">
              <strong>{loaded.fileName}</strong>: {formatCount(loaded.rowCount, 'row')} read.
              Merging adds {formatCount(loaded.preview.added.length, 'new signal')}, updates{' '}
              {formatCount(loaded.preview.updated.length, 'signal')} by name and leaves{' '}
              {formatCount(loaded.preview.unchanged.length, 'signal')} unchanged.
              {loaded.skipped.length > 0 &&
                ` ${formatCount(loaded.skipped.length, 'row')} will be skipped.`}{' '}
              {changes === 0
                ? 'There is nothing to merge.'
                : `Nothing in your workspace is removed${
                    workspace.signals.length > 0
                      ? ` (it has ${formatCount(workspace.signals.length, 'signal')} now)`
                      : ''
                  }.`}
              {fromSample && ' The page switches from the sample data to your workspace.'}
            </p>
            {loaded.preview.newCategories.length > 0 && (
              <p>
                New categories added with weight 1: {loaded.preview.newCategories.join(', ')}.
              </p>
            )}
            {loaded.ignoredColumns.length > 0 && (
              <p>Columns not read: {loaded.ignoredColumns.join(', ')}.</p>
            )}
            {loaded.skipped.length > 0 && (
              <div className="problem-box">
                <p>
                  <strong>Skipped rows</strong>
                </p>
                <ul className="problem-list">
                  {loaded.skipped.slice(0, shownProblems).map((row) => (
                    <li key={row.line}>
                      Line {row.line} {row.reason}.
                    </li>
                  ))}
                </ul>
                {loaded.skipped.length > shownProblems && (
                  <p>And {loaded.skipped.length - shownProblems} more.</p>
                )}
              </div>
            )}
          </>
        )}
      </div>
      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}
    </Dialog>
  )
}
