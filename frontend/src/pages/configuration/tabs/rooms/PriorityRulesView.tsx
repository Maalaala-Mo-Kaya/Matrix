import { useSearchParams } from 'react-router'
import { configApi, DAY_LIST, type Day, type RoomPriorityRuleRow } from '@/shared/api'
import { useConfigList } from '@/shared/lib'
import { CheckboxGroup, DataTable, FormModal, RowButton, SelectInput, TextInput } from '@/shared/ui'
import { nameOf, useLookups } from '../../model/lookupsContext'
import { applyAction, formatTime, upsert } from '../../model/rows'
import { useEditor } from '../../model/useEditor'
import { useRecordAction } from '../../model/useRecordAction'
import { Panel } from '../../ui/Panel'

interface Form {
  room_id: string
  department_id: string
  days: string[]
  start_time: string
  end_time: string
}

/**
 * Room Priority Rules (flowchart 17A): a room reserved for a department on
 * some days and hours. Choosing several days saves one rule per day; rules of
 * the same room cannot overlap on a day. They only reserve hours in a term
 * that has a TESDA batch with dates. Rules are deleted, not deactivated.
 */
export function PriorityRulesView() {
  const list = useConfigList<RoomPriorityRuleRow>('room-priority-rules')
  const { data } = useLookups()
  const [params, setParams] = useSearchParams()
  const roomId = params.get('room') ?? ''

  const editor = useEditor<RoomPriorityRuleRow, Form>('room-priority-rules', {
    noun: 'Priority rule',
    empty: () => ({ room_id: roomId, department_id: '', days: [], start_time: '08:00', end_time: '17:00' }),
    toForm: (r) => ({ room_id: r.room_id, department_id: r.department_id, days: [r.day], start_time: r.start_time, end_time: r.end_time }),
    toBody: (f) => ({ room_id: f.room_id, department_id: f.department_id, day: f.days[0], start_time: f.start_time, end_time: f.end_time }),
    // Adding with several days creates one rule per day.
    save: async (f, row) => {
      const body = { room_id: f.room_id, department_id: f.department_id, start_time: f.start_time, end_time: f.end_time }
      if (row) return configApi.update<RoomPriorityRuleRow>('room-priority-rules', row.id, { ...body, day: f.days[0] })
      const created = await configApi.createPriorityRules({ ...body, days: f.days })
      list.setRows((rows) => created.reduce(upsert, rows))
      return created[created.length - 1]
    },
    onSaved: (row) => list.setRows((rows) => upsert(rows, row)),
  })
  const action = useRecordAction<RoomPriorityRuleRow>('room-priority-rules', {
    onDone: (row, updated) => list.setRows((rows) => applyAction(rows, row, updated)),
  })

  const rooms = (data?.rooms ?? []).filter((r) => r.is_active || r.id === roomId)
  const roomName = (id: string) => nameOf(data?.rooms, id, (r) => r.name)
  const order = (d: Day) => DAY_LIST.indexOf(d)
  const rows = list.rows.filter((r) => !roomId || r.room_id === roomId).sort((a, b) => roomName(a.room_id).localeCompare(roomName(b.room_id)) || order(a.day) - order(b.day))

  return (
    <Panel
      title="Room Priority Rules"
      back={{ to: '?tab=rooms', label: 'Rooms' }}
      description="Reserve a room for a department on certain days and hours, for example TESDA in the workshop, Monday to Friday, 8 AM to 5 PM."
      onAdd={() => editor.open(null)}
      addLabel="Add rule"
      error={list.error}
      onRetry={list.reload}
      filters={
        <SelectInput
          label="Room"
          className="w-full sm:w-64"
          value={roomId}
          onChange={(e) => setParams(e.target.value ? { tab: 'rooms', view: 'priority', room: e.target.value } : { tab: 'rooms', view: 'priority' })}
          placeholder="All rooms"
          options={rooms.map((r) => ({ value: r.id, label: `${r.name} · ${nameOf(data?.room_types, r.room_type_id, (t) => t.name)}` }))}
        />
      }
    >
      <DataTable
        caption="Room priority rules"
        columns={[
          { key: 'room', header: 'Room', render: (r) => <span className="font-semibold text-fg">{roomName(r.room_id)}</span> },
          { key: 'dept', header: 'Department', render: (r) => nameOf(data?.departments, r.department_id, (d) => d.name) },
          { key: 'day', header: 'Day', render: (r) => r.day },
          { key: 'time', header: 'Hours', render: (r) => `${formatTime(r.start_time)} – ${formatTime(r.end_time)}` },
        ]}
        rows={rows}
        rowKey={(r) => r.id}
        loading={list.loading}
        empty={roomId ? 'This room has no priority rules.' : 'No priority rules yet.'}
        actions={(r) => (
          <>
            <RowButton onClick={() => editor.open(r)} label={`Edit ${roomName(r.room_id)} ${r.day} rule`}>
              Edit
            </RowButton>
            <RowButton tone="danger" onClick={() => void action.request('delete', r, `the ${r.day} rule of ${roomName(r.room_id)}`)}>
              Delete
            </RowButton>
          </>
        )}
      />

      <FormModal
        open={editor.isOpen}
        title={editor.isNew ? 'Add priority rule' : 'Edit priority rule'}
        onClose={editor.close}
        onSubmit={editor.submit}
        pending={editor.pending}
        error={editor.formError ?? editor.errors.day ?? null}
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <SelectInput
            label="Room"
            required
            value={editor.form.room_id}
            onChange={(e) => editor.set('room_id', e.target.value)}
            error={editor.errors.room_id}
            placeholder="Choose a room"
            disabled={!editor.isNew}
            options={rooms.map((r) => ({ value: r.id, label: r.name }))}
          />
          <SelectInput
            label="Department"
            required
            value={editor.form.department_id}
            onChange={(e) => editor.set('department_id', e.target.value)}
            error={editor.errors.department_id}
            placeholder="Choose a department"
            options={(data?.departments ?? []).filter((d) => d.is_active || d.id === editor.form.department_id).map((d) => ({ value: d.id, label: d.name }))}
          />
        </div>
        {editor.isNew ? (
          <CheckboxGroup
            legend="Days"
            columns={3}
            options={DAY_LIST.map((d) => ({ value: d, label: d }))}
            value={editor.form.days}
            onChange={(v) => editor.set('days', v)}
            error={editor.errors.days}
            hint="One rule is saved per day."
          />
        ) : (
          <SelectInput label="Day" required value={editor.form.days[0] ?? ''} onChange={(e) => editor.set('days', [e.target.value])} options={DAY_LIST.map((d) => ({ value: d, label: d }))} />
        )}
        <div className="grid grid-cols-2 gap-3">
          <TextInput label="From" type="time" required value={editor.form.start_time} onChange={(e) => editor.set('start_time', e.target.value)} error={editor.errors.start_time} />
          <TextInput label="To" type="time" required value={editor.form.end_time} onChange={(e) => editor.set('end_time', e.target.value)} error={editor.errors.end_time} />
        </div>
        <p className="text-xs text-muted">A rule only reserves the room in a term that has a TESDA batch with dates; it is ignored in other terms.</p>
      </FormModal>
      {action.dialog}
    </Panel>
  )
}
