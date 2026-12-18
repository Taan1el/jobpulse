import { useRef } from 'react'
import { Download, FileUp, Upload } from 'lucide-react'

type DataPanelProps = {
  importError: string | null
  onImportCsv: () => void
  onImportFile: (file: File) => void
  onExportCsv: () => void
  onExportWorkspace: () => void
}

export function DataPanel({
  importError,
  onImportCsv,
  onImportFile,
  onExportCsv,
  onExportWorkspace,
}: DataPanelProps) {
  const fileInputRef = useRef<HTMLInputElement>(null)

  return (
    <section aria-labelledby="data-heading" className="data-action">
      <h3 className="panel-heading" id="data-heading">
        Import and export
      </h3>
      <p>
        Import CSV merges rows into your workspace by name. Import workspace file loads
        a file from Export workspace and replaces your workspace. Both always go to
        your workspace, never to the sample data.
      </p>
      <div className="data-action-buttons">
        <button className="btn btn-secondary" onClick={onImportCsv} type="button">
          <Upload aria-hidden="true" size={16} />
          Import CSV
        </button>
        <button
          aria-describedby={importError ? 'snapshot-import-error' : undefined}
          className="btn btn-secondary"
          onClick={() => fileInputRef.current?.click()}
          type="button"
        >
          <FileUp aria-hidden="true" size={16} />
          Import workspace file
        </button>
        <button className="btn btn-secondary" onClick={onExportCsv} type="button">
          <Download aria-hidden="true" size={16} />
          Export ranking CSV
        </button>
        <button className="btn btn-secondary" onClick={onExportWorkspace} type="button">
          <Download aria-hidden="true" size={16} />
          Export workspace
        </button>
      </div>
      <input
        accept="application/json,.json"
        aria-label="Workspace file to import"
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
