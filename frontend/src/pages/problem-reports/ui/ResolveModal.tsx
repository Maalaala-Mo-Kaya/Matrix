import { useEffect, useState } from 'react'
import { ApiError, DAY_LIST, problemsApi, type AssignInput, type OverrideWarning, type ResolveOptions } from '@/shared/api'
import { errorMessage } from '@/shared/lib'
import { Button, CheckboxGroup, FormModal, Modal, SegmentedChoice, SelectInput, Skeleton, TextInput } from '@/shared/ui'
import { OverrideWarningModal } from './OverrideWarningModal'
import { RoomTimeline } from './RoomTimeline'

export interface ResolveTarget {
  kind: 'exception' | 'entry'
  id: string
}

interface ResolveModalProps {
  target: ResolveTarget
  onClose: () => void
  /** Called after a save, with the toast message. */
  onSaved: (message: string) => void
}

/**
 * Resolve one item by hand (flowchart 22, 4.2 to 4.7). Loads the choices for
 * the item, then shows the form. Mount it with a key per target.
 */
export function ResolveModal({ target, onClose, onSaved }: ResolveModalProps) {
  const [loaded, setLoaded] = useState<{ options: ResolveOptions | null; error: string | null }>({ options: null, error: null })

  useEffect(() => {
    let cancelled = false
    problemsApi
      .options(target.kind, target.id)
      .then((options) => {
        if (!cancelled) setLoaded({ options, error: null })
      })
      .catch((error: unknown) => {
        if (!cancelled) setLoaded({ options: null, error: errorMessage(error) })
      })
    return () => {
      cancelled = true
    }
  }, [target.kind, target.id])

  if (loaded.options) return <ResolveForm options={loaded.options} onClose={onClose} onSaved={onSaved} />
  return (
    <Modal
      open
      title="Resolve by hand"
      onClose={onClose}
      footer={
        <Button variant="secondary" onClick={onClose}>
          Close
        </Button>
      }
    >
      {loaded.error ? (
        <p role="alert" className="text-sm text-danger">
          {loaded.error}
        </p>
      ) : (
        <div className="space-y-3" aria-busy="true">
          <Skeleton className="h-10" />
          <Skeleton className="h-10" />
          <Skeleton className="h-10" />
        </div>
      )}
    </Modal>
  )
}

type Mode = 'place' | 'join'

function ResolveForm({ options, onClose, onSaved }: { options: ResolveOptions; onClose: () => void; onSaved: (message: string) => void }) {
  const d = options.defaults
  const [mode, setMode] = useState<Mode>('place')
  const [days, setDays] = useState<string[]>(d.days)
  const [start, setStart] = useState(d.start)
  const [end, setEnd] = useState(d.end)
  const [roomId, setRoomId] = useState(d.roomId)
  const [facultyId, setFacultyId] = useState(d.facultyId)
  const [joinId, setJoinId] = useState(options.joinable[0]?.entryId ?? '')
  const [pending, setPending] = useState(false)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [warnings, setWarnings] = useState<OverrideWarning[] | null>(null)

  const input = (): AssignInput => ({
    ...(options.kind === 'entry' ? { entry_id: options.targetId } : { exception_id: options.targetId }),
    mode,
    ...(mode === 'join'
      ? { join_entry_id: joinId }
      : { days: days as AssignInput['days'], start, end, room_id: roomId, faculty_id: facultyId }),
  })

  async function save(confirm: boolean) {
    setPending(true)
    setErrors({})
    setFormError(null)
    try {
      const result = await problemsApi.assign({ ...input(), confirm_override: confirm })
      setWarnings(null)
      onSaved(result.overridden ? 'Override saved and locked. It breaks the rules shown, so check the grid.' : 'Saved and locked as a manual override.')
    } catch (error) {
      if (error instanceof ApiError && error.code === 'OVERRIDE_WARNINGS') {
        setWarnings((error.data.warnings as OverrideWarning[]) ?? [])
      } else if (error instanceof ApiError && error.field) {
        setWarnings(null)
        setErrors({ [error.field]: error.message })
      } else {
        setWarnings(null)
        setFormError(errorMessage(error))
      }
    } finally {
      setPending(false)
    }
  }

  const teacherOptions = options.teachers.map((t) => ({
    value: t.id,
    label: `${t.name} · ${t.load}/${t.maxUnits} units${t.qualified ? '' : ' · not qualified'}`,
  }))
  const roomOptions = options.rooms.map((r) => ({
    value: r.id,
    label: `${r.name} · ${r.typeName} · ${r.capacity} seats${r.typeMatches ? '' : ' · wrong type'}${r.capacity < options.headcount ? ' · too small' : ''}`,
  }))

  return (
    <>
      <FormModal
        open
        title={options.kind === 'entry' ? 'Manual override' : 'Resolve by hand'}
        description={`${options.label} · ${options.headcount} students · ${options.units} ${options.units === 1 ? 'unit' : 'units'}`}
        size="lg"
        onClose={onClose}
        onSubmit={() => save(false)}
        submitLabel="Force Assign / Lock"
        pending={pending && warnings === null}
        error={formError ?? undefined}
      >
        {options.joinable.length > 0 && (
          <SegmentedChoice
            legend="Change"
            value={mode}
            onChange={setMode}
            options={[
              { value: 'place', label: 'Teacher, room and time' },
              { value: 'join', label: 'Join another section' },
            ]}
          />
        )}

        {mode === 'join' ? (
          <SelectInput
            label="Class to join"
            hint="The block joins this class at the same time, room and teacher (a merged class)."
            value={joinId}
            onChange={(e) => setJoinId(e.target.value)}
            options={options.joinable.map((j) => ({ value: j.entryId, label: j.label }))}
            error={errors.join_entry_id}
          />
        ) : (
          <>
            {options.multiDay ? (
              <CheckboxGroup
                legend="Days"
                columns={3}
                value={days}
                onChange={setDays}
                options={DAY_LIST.map((day) => ({ value: day, label: day }))}
                error={errors.days}
                hint="The suggestion uses paired days, as the engine does."
              />
            ) : (
              <SelectInput
                label="Day"
                value={days[0] ?? ''}
                onChange={(e) => setDays([e.target.value])}
                options={DAY_LIST.map((day) => ({ value: day, label: day }))}
                error={errors.days}
              />
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              <TextInput label="Start" type="time" step={1800} value={start} onChange={(e) => setStart(e.target.value)} error={errors.start} required />
              <TextInput label="End" type="time" step={1800} value={end} onChange={(e) => setEnd(e.target.value)} error={errors.end} required />
            </div>
            <SelectInput label="Room" value={roomId} onChange={(e) => setRoomId(e.target.value)} options={roomOptions} error={errors.room_id} required />
            {roomId && (
              <RoomTimeline
                roomId={roomId}
                roomName={options.rooms.find((r) => r.id === roomId)?.name ?? 'this room'}
                days={days}
                start={start}
                end={end}
                ignoreEntryId={options.kind === 'entry' ? options.targetId : undefined}
              />
            )}
            <SelectInput
              label="Teacher"
              hint="Qualified teachers come first, in the engine's order."
              value={facultyId}
              onChange={(e) => setFacultyId(e.target.value)}
              options={teacherOptions}
              placeholder={teacherOptions.length === 0 ? 'No active teachers' : undefined}
              error={errors.faculty_id}
              required
            />
          </>
        )}
        <p className="text-xs text-muted">
          Force Assign checks for time clashes, room capacity and room priority rules first. A saved change is locked, so Re-Generate keeps it.
        </p>
      </FormModal>

      {warnings && (
        <OverrideWarningModal
          warnings={warnings}
          pending={pending}
          onModify={() => setWarnings(null)}
          onCancel={onClose}
          onConfirm={() => void save(true)}
        />
      )}
    </>
  )
}
