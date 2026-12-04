import { useRef, useState, type ReactNode } from 'react'
import { configApi } from '@/shared/api'
import { downloadTable, errorMessage, formatLabel, type SheetFormat } from '@/shared/lib'
import { Button, CameraIcon, ConfirmDialog, DownloadIcon, Spinner, UploadIcon, useFormatChoice, useToast } from '@/shared/ui'
import type { useStaging } from '../model/useStaging'
import { ImportModal } from './ImportModal'
import { Panel } from './Panel'
import { StagingTable, type StagingColumn } from './StagingTable'

interface BulkUploadPanelProps {
  kind: 'curriculum' | 'faculty'
  title: string
  description: ReactNode
  back: { to: string; label: string }
  staging: ReturnType<typeof useStaging>
  columns: StagingColumn[]
  /** Example rows for the template file. */
  template: string[][]
  /** Fields chosen before the file (for example the course and school year). */
  setup?: ReactNode
  /** False until the setup fields are filled in. */
  setupReady: boolean
  /** Extra body for the import call. */
  importBody: () => Record<string, unknown>
  onSaved: (summary: Record<string, number | string>) => void
  /** Note under the file picker, for example about prospectus images. */
  fileNote?: ReactNode
  /** A second source beside the spreadsheet: read a photo (the curriculum prospectus). */
  photo?: { label: string; read: (file: File, signal: AbortSignal) => Promise<void> }
  /** Shown above the staging table, for example where the rows came from. */
  notice?: ReactNode
}

/**
 * One bulk upload (flowchart 14 / 15A): pick the file, review the staging
 * table, then Confirm & Save. Saving stays locked until every flagged row is
 * edited, deleted or marked reviewed; then all rows are saved, or none.
 */
export function BulkUploadPanel(props: BulkUploadPanelProps) {
  const { staging, columns, kind } = props
  const toast = useToast()
  const [importFormat, setImportFormat] = useState<SheetFormat | null>(null)
  const importChoice = useFormatChoice('Import from', 'What type of file are you importing?')
  const templateChoice = useFormatChoice('Download template', 'Choose a file format for the template.')
  const [saving, setSaving] = useState(false)
  const [confirmCancel, setConfirmCancel] = useState(false)
  const [confirmSave, setConfirmSave] = useState(false)
  const [reading, setReading] = useState<AbortController | null>(null)
  const photoInput = useRef<HTMLInputElement>(null)

  async function readPhoto(file: File) {
    if (!props.photo) return
    const controller = new AbortController()
    setReading(controller)
    try {
      await props.photo.read(file, controller.signal)
    } catch (error) {
      if (!controller.signal.aborted) toast.error(errorMessage(error, 'The photo could not be read. Try again.'))
    } finally {
      setReading(null)
    }
  }

  async function downloadTemplate(format: SheetFormat) {
    const note = typeof props.fileNote === 'string' ? props.fileNote : ''
    try {
      const fileName = await downloadTable(`${kind}_upload_template`, format, {
        sheetName: kind === 'faculty' ? 'Faculties' : 'Curriculum',
        rows: [columns.map((c) => c.key), ...props.template],
        instructions: [
          `${props.title}: how to fill in this file`,
          'Keep the first row (the column names) exactly as it is, and write one record per row.',
          `Columns: ${columns.map((c) => c.key).join(', ')}.`,
          ...(note ? [note] : []),
          'The rows under the header are examples. Replace or delete them, then import this file again.',
        ],
      })
      toast.success(`${formatLabel(format)} template downloaded: ${fileName}`)
    } catch (error) {
      toast.error(`The file could not be saved. ${errorMessage(error, 'Try again.')}`)
    }
  }

  async function save() {
    setSaving(true)
    try {
      const result = await configApi.bulkImport(kind, { ...props.importBody(), rows: staging.inputs })
      staging.clear()
      setConfirmSave(false)
      props.onSaved(result.summary)
    } catch (error) {
      setConfirmSave(false)
      toast.error(errorMessage(error))
    } finally {
      setSaving(false)
    }
  }

  const hasRows = staging.inputs.length > 0

  return (
    <Panel title={props.title} back={props.back} description={props.description} inset>
      {props.setup && <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{props.setup}</div>}

      {!hasRows ? (
        <div className="rounded-lg border border-dashed border-line p-6 text-center sm:p-10">
          <span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-accent-soft text-accent">
            <UploadIcon />
          </span>
          <p className="mt-3 font-semibold text-fg">{props.photo ? 'Import a spreadsheet or a photo' : 'Import a spreadsheet'}</p>
          <p className="mx-auto mt-1 max-w-md text-sm text-muted">
            Columns: {columns.map((c) => c.key).join(', ')}. The first row must be the header.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <Button disabled={!props.setupReady || reading !== null} onClick={() => importChoice.choose(setImportFormat)}>
              <UploadIcon width={16} height={16} /> Import
            </Button>
            {props.photo && (
              <>
                <Button variant="secondary" disabled={!props.setupReady || reading !== null} onClick={() => photoInput.current?.click()}>
                  <CameraIcon width={16} height={16} /> {props.photo.label}
                </Button>
                <input
                  ref={photoInput}
                  type="file"
                  accept="image/jpeg,image/png"
                  className="sr-only"
                  tabIndex={-1}
                  aria-hidden="true"
                  onChange={(e) => {
                    const file = e.target.files?.[0]
                    e.target.value = ''
                    if (file) void readPhoto(file)
                  }}
                />
              </>
            )}
            <Button variant="secondary" onClick={() => templateChoice.choose((f) => void downloadTemplate(f))}>
              <DownloadIcon width={16} height={16} /> Template
            </Button>
          </div>
          {reading && (
            <div role="status" className="mt-4 flex flex-wrap items-center justify-center gap-3 text-sm text-fg">
              <span className="inline-flex items-center gap-2">
                <Spinner className="h-4 w-4" /> Reading the prospectus… this usually takes under 10 seconds.
              </span>
              <Button variant="secondary" onClick={() => reading.abort()}>
                Cancel
              </Button>
            </div>
          )}
          {!props.setupReady && <p className="mt-3 text-xs text-warn">Fill in the fields above first.</p>}
          {props.fileNote && <p className="mx-auto mt-3 max-w-md text-xs text-muted">{props.fileNote}</p>}
        </div>
      ) : (
        <>
          {props.notice}
          {staging.resumed && (
            <div
              role="status"
              className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-accent-soft px-4 py-3 text-sm text-fg"
            >
              <p>
                You have an unsaved batch of {staging.inputs.length} {staging.inputs.length === 1 ? 'row' : 'rows'} from your last visit.
                Save it, or discard it to start over.
              </p>
              <Button variant="secondary" onClick={() => setConfirmCancel(true)}>
                Discard
              </Button>
            </div>
          )}
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="font-semibold text-fg">{staging.inputs.length} rows</span>
              {staging.flaggedCount > 0 ? (
                <span className="font-medium text-warn">{staging.flaggedCount} need attention</span>
              ) : (
                staging.rows.length > 0 && !staging.checking && <span className="font-medium text-ok">All rows ready</span>
              )}
              {staging.checking && (
                <span className="inline-flex items-center gap-1.5 text-muted">
                  <Spinner className="h-4 w-4" /> Checking…
                </span>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" onClick={() => setConfirmCancel(true)}>
                Cancel upload
              </Button>
              <Button disabled={!staging.canSave || !props.setupReady} onClick={() => setConfirmSave(true)}>
                Confirm &amp; Save
              </Button>
            </div>
          </div>
          {staging.error && (
            <p role="alert" className="mb-3 rounded-lg bg-brand-red-soft px-4 py-2 text-sm text-danger">
              {staging.error}
            </p>
          )}
          {!staging.canSave && !staging.checking && staging.flaggedCount > 0 && (
            <p className="mb-3 text-sm text-muted">
              Confirm &amp; Save unlocks when every flagged row is edited, deleted, or marked reviewed. Nothing is merged or changed for you.
            </p>
          )}
          <StagingTable
            columns={columns}
            rows={staging.rows}
            onEdit={staging.edit}
            onDelete={staging.remove}
            onReview={staging.review}
            onUseExisting={kind === 'curriculum' ? staging.useExisting : undefined}
          />
        </>
      )}

      <ConfirmDialog
        open={confirmCancel}
        title="Cancel this upload?"
        confirmLabel="Discard rows"
        onCancel={() => setConfirmCancel(false)}
        onConfirm={() => {
          staging.clear()
          setConfirmCancel(false)
        }}
      >
        The staged rows are discarded. Nothing has been saved yet.
      </ConfirmDialog>
      <ConfirmDialog
        open={confirmSave}
        title={`Save ${staging.inputs.length} rows?`}
        confirmLabel="Save all"
        pending={saving}
        onCancel={() => setConfirmSave(false)}
        onConfirm={() => void save()}
      >
        All rows are saved together. If anything fails, nothing is saved.
      </ConfirmDialog>
      {importChoice.dialog}
      {templateChoice.dialog}
      {importFormat && (
        <ImportModal
          open
          format={importFormat}
          onClose={() => setImportFormat(null)}
          onImport={(tables) => staging.loadTables(tables)}
        />
      )}
    </Panel>
  )
}
