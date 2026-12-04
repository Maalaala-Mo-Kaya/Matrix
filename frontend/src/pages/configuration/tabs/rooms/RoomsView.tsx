import { useState } from 'react'
import { Link } from 'react-router'
import { ApiError, configApi, type RoomRow } from '@/shared/api'
import { errorMessage, matches, useConfigList } from '@/shared/lib'
import { buttonClassName, DataTable, FormModal, PlusIcon, RowButton, SelectInput, TextInput, useToast } from '@/shared/ui'
import { nameOf, useLookups } from '../../model/lookupsContext'
import { applyAction, upsert } from '../../model/rows'
import { useEditor } from '../../model/useEditor'
import { useRecordAction } from '../../model/useRecordAction'
import { useScheduleCsv } from '../../model/useScheduleCsv'
import { ActiveBadge, Panel } from '../../ui/Panel'

interface Form {
  building_id: string
  name: string
  room_type_id: string
  capacity: string
}

/**
 * Flowchart 17: rooms per building with a type and capacity. Rooms are never
 * deleted (slots, standby rooms and priority rules point to them). The room
 * type list ends with "+ Create New Room Type", which saves and auto-selects.
 */
export function RoomsView() {
  const list = useConfigList<RoomRow>('rooms')
  const { data, reload } = useLookups()
  const exportFile = useScheduleCsv('rooms')
  const [query, setQuery] = useState('')
  const [building, setBuilding] = useState('')
  const [typeModal, setTypeModal] = useState(false)

  const editor = useEditor<RoomRow, Form>('rooms', {
    noun: 'Room',
    empty: () => ({ building_id: building, name: '', room_type_id: '', capacity: '' }),
    toForm: (r) => ({ building_id: r.building_id, name: r.name, room_type_id: r.room_type_id, capacity: String(r.capacity) }),
    toBody: (f) => ({ ...f }),
    onSaved: (row) => {
      list.setRows((rows) => upsert(rows, row))
      reload()
    },
  })
  const action = useRecordAction<RoomRow>('rooms', {
    confirmName: true,
    onDone: (row, updated) => {
      list.setRows((rows) => applyAction(rows, row, updated))
      reload()
    },
  })

  const rows = list.rows
    .filter((r) => (!building || r.building_id === building) && matches(query, r.name, nameOf(data?.room_types, r.room_type_id, (t) => t.name)))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))
  const CREATE = '__create__'

  return (
    <Panel
      title="Rooms"
      description="Classrooms, labs and workshops with their type and capacity. Department priority rules can reserve a room's hours (for example TESDA in the workshop)."
      search={{ value: query, onChange: setQuery, label: 'Search rooms' }}
      onAdd={() => editor.open(null)}
      addLabel="Add room"
      actions={
        <Link to="?tab=rooms&view=priority" className={buttonClassName('secondary')}>
          Priority rules
        </Link>
      }
      error={list.error}
      onRetry={list.reload}
      filters={
        <SelectInput
          label="Building"
          className="w-full sm:w-64"
          value={building}
          onChange={(e) => setBuilding(e.target.value)}
          placeholder="All buildings"
          options={(data?.buildings ?? []).map((b) => ({ value: b.id, label: b.name }))}
        />
      }
    >
      <DataTable
        caption="Rooms"
        columns={[
          { key: 'name', header: 'Room', render: (r) => <span className="font-semibold text-fg">{r.name}</span> },
          { key: 'building', header: 'Building', render: (r) => nameOf(data?.buildings, r.building_id, (b) => b.name) },
          { key: 'type', header: 'Type', render: (r) => nameOf(data?.room_types, r.room_type_id, (t) => t.name) },
          { key: 'cap', header: 'Capacity', render: (r) => r.capacity },
          { key: 'status', header: 'Status', render: (r) => <ActiveBadge active={r.is_active} /> },
        ]}
        rows={rows}
        rowKey={(r) => r.id}
        loading={list.loading}
        muted={(r) => !r.is_active}
        empty={query || building ? 'No room matches.' : 'No rooms yet.'}
        actions={(r) => (
          <>
            <RowButton onClick={() => editor.open(r)} label={`Edit ${r.name}`}>
              Edit
            </RowButton>
            <Link to={`?tab=rooms&view=priority&room=${r.id}`} className="relative inline-flex h-8 items-center rounded-lg px-2.5 text-xs after:absolute after:inset-x-0 after:-inset-y-1.5 after:content-['']  font-semibold text-muted hover:bg-surface-2 hover:text-fg">
              Rules
            </Link>
            <RowButton tone="success" readsOnly onClick={() => void exportFile.run(r.id, r.name)} label={`Export schedule of ${r.name}`}>
              Export
            </RowButton>
            {r.is_active ? (
              <RowButton tone="danger" onClick={() => void action.request('deactivate', r, r.name)} label={`Deactivate ${r.name}`}>
                Deactivate
              </RowButton>
            ) : (
              <RowButton onClick={() => void action.request('reactivate', r, r.name)} label={`Reactivate ${r.name}`}>
                Reactivate
              </RowButton>
            )}
          </>
        )}
      />

      <FormModal
        open={editor.isOpen}
        title={editor.isNew ? 'Add room' : `Edit ${editor.row?.name ?? 'room'}`}
        onClose={editor.close}
        onSubmit={editor.submit}
        pending={editor.pending}
        error={editor.formError}
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <SelectInput
            label="Building"
            required
            value={editor.form.building_id}
            onChange={(e) => editor.set('building_id', e.target.value)}
            error={editor.errors.building_id}
            placeholder="Choose a building"
            options={(data?.buildings ?? []).map((b) => ({ value: b.id, label: b.name }))}
          />
          <TextInput label="Room name" required autoFocus value={editor.form.name} onChange={(e) => editor.set('name', e.target.value)} error={editor.errors.name} placeholder="M101" />
          <SelectInput
            label="Room type"
            required
            value={editor.form.room_type_id}
            onChange={(e) => (e.target.value === CREATE ? setTypeModal(true) : editor.set('room_type_id', e.target.value))}
            error={editor.errors.room_type_id}
            placeholder="Choose a room type"
            options={[...(data?.room_types ?? []).map((t) => ({ value: t.id, label: t.name })), ...(editor.isNew ? [{ value: CREATE, label: '+ Create New Room Type' }] : [])]}
            hint={editor.isNew ? undefined : 'New room types are created from Add room.'}
          />
          <TextInput label="Capacity" type="number" min={1} required value={editor.form.capacity} onChange={(e) => editor.set('capacity', e.target.value)} error={editor.errors.capacity} hint="Seats; must fit the block headcount." />
        </div>
        {!editor.isNew && <p className="text-xs text-muted">Changing the capacity or type does not move existing slots; they stay until the next Re-Generate.</p>}
      </FormModal>

      <RoomTypeModal
        open={typeModal}
        onClose={() => setTypeModal(false)}
        onCreated={(id) => {
          reload()
          editor.set('room_type_id', id)
        }}
      />
      {action.dialog}
      {exportFile.dialog}
    </Panel>
  )
}

/** "+ Create New Room Type" micro-modal (flowchart 17, D2.2): saves, then returns with the new type selected. */
function RoomTypeModal({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: (id: string) => void }) {
  const toast = useToast()
  const [name, setName] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  async function save() {
    setPending(true)
    setError(null)
    try {
      const row = await configApi.createRoomType(name)
      toast.success(`Room type “${row.name}” created.`)
      onCreated(row.id)
      setName('')
      onClose()
    } catch (e) {
      setError(e instanceof ApiError ? e.message : errorMessage(e))
    } finally {
      setPending(false)
    }
  }

  return (
    <FormModal open={open} title="Create new room type" onClose={onClose} onSubmit={save} pending={pending} size="sm" submitLabel="Create and select">
      <TextInput label="Room type name" required autoFocus value={name} onChange={(e) => setName(e.target.value)} error={error} placeholder="Science Lab" />
      <p className="flex items-center gap-1.5 text-xs text-muted">
        <PlusIcon width={14} height={14} /> Room type names are unique.
      </p>
    </FormModal>
  )
}
