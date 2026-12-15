import { useRef } from 'react'

type ImportPanelProps = {
  requirementCount: number
  imported: boolean
  onImport: () => void
}

export function ImportPanel({ requirementCount, imported, onImport }: ImportPanelProps) {
  return (
    <section aria-labelledby="import-heading" className="data-action">
      <h3 className="panel-heading" id="import-heading">
        Signal batch
      </h3>
      <p>
        {imported
          ? 'The sample batch is already in your signals. Reset the demo data to import it again.'
          : `Add ${requirementCount} requirements from a sample signal batch.`}
      </p>
      <button className="btn btn-secondary" disabled={imported} onClick={onImport} type="button">
        {imported ? 'Sample batch imported' : 'Import sample batch'}
      </button>
    </section>
  )
}

type SnapshotPanelProps = {
  importError: string | null
  onExport: () => void
  onImportFile: (file: File) => void
}

export function SnapshotPanel({ importError, onExport, onImportFile }: SnapshotPanelProps) {
  const fileInputRef = useRef<HTMLInputElement>(null)

  return (
    <section aria-labelledby="snapshot-heading" className="data-action">
      <h3 className="panel-heading" id="snapshot-heading">
        Snapshot
      </h3>
      <p>
        Download the current signals and build queue as JSON, or load a file exported
        earlier. Importing replaces what is on this page.
      </p>
      <div className="data-action-buttons">
        <button className="btn btn-secondary" onClick={onExport} type="button">
          Export JSON
        </button>
        <button
          aria-describedby={importError ? 'snapshot-import-error' : undefined}
          className="btn btn-secondary"
          onClick={() => fileInputRef.current?.click()}
          type="button"
        >
          Import JSON
        </button>
      </div>
      <input
        accept="application/json,.json"
        aria-label="Snapshot file to import"
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0]
          // Clearing the value lets the same file be picked again after a fix.
          event.target.value = ''
          if (file) {
            onImportFile(file)
          }
        }}
        ref={fileInputRef}
        type="file"
      />
      {importError && (
        <p className="field-error" id="snapshot-import-error" role="alert">
          {importError}
        </p>
      )}
    </section>
  )
}
