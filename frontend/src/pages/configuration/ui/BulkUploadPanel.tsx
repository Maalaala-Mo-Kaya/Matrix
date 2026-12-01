import { useId, useState, type ReactNode } from 'react'
import { configApi } from '@/shared/api'
import { downloadText, errorMessage, toCsv } from '@/shared/lib'
import { Button, ConfirmDialog, DownloadIcon, Spinner, UploadIcon, useToast } from '@/shared/ui'
import type { useStaging } from '../model/useStaging'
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
}

/**
 * One bulk upload (flowchart 14 / 15A): pick the file, review the staging
 * table, then Confirm & Save. Saving stays locked until every flagged row is
 * edited, deleted or marked reviewed; then all rows are saved, or none.
 */
export function BulkUploadPanel(props: BulkUploadPanelProps) {
  const { staging, columns, kind } = props
  const toast = useToast()
  const fileId = useId()
  const [fileError, setFileError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [confirmCancel, setConfirmCancel] = useState(false)
  const [confirmSave, setConfirmSave] = useState(false)

  async function onFile(file: File | undefined) {
    setFileError(null)
    if (!file) return
    if (!/\.csv$/i.test(file.name) && file.type !== 'text/csv') {
      setFileError('Choose a .csv file. Save the spreadsheet as CSV first.')
      return
    }
    if (file.size > 2 * 1024 * 1024) {
      setFileError('The file is larger than 2 MB.')
      return
    }
    try {
      const problem = staging.loadCsv(await file.text())
      if (problem) setFileError(`${problem}`)
    } catch {
      setFileError('The file could not be read. Try again.')
    }
  }

  function downloadTemplate() {
    downloadText(`${kind}_upload_template.csv`, toCsv([columns.map((c) => c.key), ...props.template]))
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
          <p className="mt-3 font-semibold text-fg">Upload a CSV file</p>
          <p className="mx-auto mt-1 max-w-md text-sm text-muted">
            Columns: {columns.map((c) => c.key).join(', ')}. The first row must be the header.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <label
              htmlFor={fileId}
              className={`inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg bg-accent px-4 text-base font-semibold text-accent-fg transition-colors duration-200 hover:brightness-110 ${props.setupReady ? '' : 'pointer-events-none opacity-50'}`}
            >
              <UploadIcon width={16} height={16} /> Choose file
            </label>
            <input
              id={fileId}
              type="file"
              accept=".csv,text/csv"
              className="sr-only"
              disabled={!props.setupReady}
              onChange={(e) => {
                void onFile(e.target.files?.[0])
                e.target.value = ''
              }}
            />
            <Button variant="secondary" onClick={downloadTemplate}>
              <DownloadIcon width={16} height={16} /> Template
            </Button>
          </div>
          {!props.setupReady && <p className="mt-3 text-xs text-warn">Fill in the fields above first.</p>}
          {props.fileNote && <p className="mx-auto mt-3 max-w-md text-xs text-muted">{props.fileNote}</p>}
          {fileError && (
            <p role="alert" className="mx-auto mt-3 max-w-md rounded-lg bg-brand-red-soft px-4 py-2 text-sm text-danger">
              {fileError}
            </p>
          )}
        </div>
      ) : (
        <>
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
    </Panel>
  )
}
