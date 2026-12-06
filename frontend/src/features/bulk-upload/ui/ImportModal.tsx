import { useId, useState } from 'react'
import { formatLabel, formatOfFile, readTable, type SheetFormat } from '@/shared/lib'
import { Button, IconButton, Modal, Spinner, UploadIcon, XIcon } from '@/shared/ui'

const MAX_BYTES = 2 * 1024 * 1024

export interface ImportedTable {
  name: string
  rows: string[][]
}

interface ImportModalProps {
  open: boolean
  /** The format chosen in the step before. */
  format: SheetFormat
  onClose: () => void
  /** Gets every file's rows; returns a message when the data is not usable (the modal stays open). */
  onImport: (tables: ImportedTable[]) => string | null
}

const sizeLabel = (bytes: number) => (bytes < 1024 * 100 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`)

/**
 * The import window: pick or drag and drop one or more files of the chosen
 * format. Nothing is read until Import is pressed; a file of the other
 * format or over 2 MB is refused on the spot.
 */
export function ImportModal({ open, format, onClose, onImport }: ImportModalProps) {
  const inputId = useId()
  const [files, setFiles] = useState<File[]>([])
  const [problem, setProblem] = useState<string | null>(null)
  const [dragging, setDragging] = useState(false)
  const [busy, setBusy] = useState(false)

  function close() {
    if (busy) return
    setFiles([])
    setProblem(null)
    setDragging(false)
    onClose()
  }

  function add(list: FileList | File[]) {
    const refused: string[] = []
    const accepted: File[] = []
    for (const file of Array.from(list)) {
      if (formatOfFile(file) !== format) refused.push(`${file.name} is not ${format === 'csv' ? 'a CSV' : 'an Excel'} file.`)
      else if (file.size > MAX_BYTES) refused.push(`${file.name} is larger than 2 MB.`)
      else if (!files.some((f) => f.name === file.name && f.size === file.size)) accepted.push(file)
    }
    setProblem(refused.length > 0 ? refused.join(' ') : null)
    if (accepted.length > 0) setFiles((current) => [...current, ...accepted])
  }

  async function run() {
    setBusy(true)
    setProblem(null)
    try {
      const tables: ImportedTable[] = []
      for (const file of files) tables.push({ name: file.name, rows: await readTable(file) })
      const refused = onImport(tables)
      if (refused) setProblem(refused)
      else {
        setFiles([])
        onClose()
      }
    } catch {
      setProblem('A file could not be read. Check that it is a valid file and try again.')
    } finally {
      setBusy(false)
    }
  }

  const accept = format === 'xlsx' ? '.xlsx' : '.csv,text/csv'

  return (
    <Modal
      open={open}
      title={`Import ${formatLabel(format)} files`}
      description="Choose one or more files, or drop them here."
      size="md"
      busy={busy}
      onClose={close}
      footer={
        <>
          <Button variant="secondary" size="lg" onClick={close} disabled={busy}>
            Cancel
          </Button>
          <Button size="lg" onClick={() => void run()} loading={busy} disabled={files.length === 0}>
            Import {files.length > 1 ? `${files.length} files` : ''}
          </Button>
        </>
      }
    >
      <div
        onDragOver={(e) => {
          e.preventDefault()
          setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault()
          setDragging(false)
          add(e.dataTransfer.files)
        }}
        className={`rounded-lg border-2 border-dashed p-6 text-center transition-colors duration-200 ${dragging ? 'border-accent bg-accent-soft' : 'border-line-strong'}`}
      >
        <span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-accent-soft text-accent">
          <UploadIcon />
        </span>
        <p className="mt-3 font-semibold text-fg">Drag and drop {formatLabel(format)} files here</p>
        <p className="mt-1 text-sm text-muted">or</p>
        <label
          htmlFor={inputId}
          className="mt-2 inline-flex h-11 cursor-pointer items-center gap-2 rounded-lg border border-line-strong bg-surface px-4 text-base font-semibold text-fg shadow-[var(--shadow-button)] transition-colors duration-200 hover:bg-surface-2"
        >
          Choose files
        </label>
        <input
          id={inputId}
          type="file"
          multiple
          accept={accept}
          className="sr-only"
          onChange={(e) => {
            if (e.target.files) add(e.target.files)
            e.target.value = ''
          }}
        />
        <p className="mt-3 text-xs text-muted">Up to 2 MB per file. Files with the same columns are combined into one batch.</p>
      </div>

      {problem && (
        <p role="alert" className="mt-3 rounded-lg bg-brand-red-soft px-4 py-2 text-sm text-danger">
          {problem}
        </p>
      )}

      {files.length > 0 && (
        <ul className="mt-4 divide-y divide-line rounded-lg border border-line">
          {files.map((file) => (
            <li key={`${file.name}-${file.size}`} className="flex items-center justify-between gap-3 px-3 py-1.5 text-sm">
              <span className="min-w-0 truncate font-medium text-fg">{file.name}</span>
              <span className="flex shrink-0 items-center gap-2 text-muted">
                {sizeLabel(file.size)}
                <IconButton label={`Remove ${file.name}`} icon={<XIcon />} size="sm" disabled={busy} onClick={() => setFiles((c) => c.filter((f) => f !== file))} />
              </span>
            </li>
          ))}
        </ul>
      )}
      {busy && (
        <p className="mt-3 inline-flex items-center gap-2 text-sm text-muted">
          <Spinner className="h-4 w-4" /> Reading files…
        </p>
      )}
    </Modal>
  )
}
