import { scheduleCsv, scheduleFileName } from '@/entities/schedule'
import { scheduleApi, type ConfigResource } from '@/shared/api'
import { downloadText, errorMessage } from '@/shared/lib'
import { useToast } from '@/shared/ui'

const KIND = { blocks: 'block', faculties: 'teacher', rooms: 'room' } as const

/**
 * The embedded "Download CSV" buttons on Blocks, Faculties and Rooms
 * (flowchart 23, D5.2). They skip the scope step because the entity is
 * known, export the workspace term, and run the same checks: E5.1 when the
 * entity has no slots, E5.2 when the file cannot be written.
 */
export function useScheduleCsv(resource: Extract<ConfigResource, 'blocks' | 'faculties' | 'rooms'>) {
  const toast = useToast()
  return async (id: string, name: string) => {
    try {
      const view = await scheduleApi.view()
      const slots = view.slots.filter((s) =>
        resource === 'blocks' ? s.blockId === id : resource === 'faculties' ? s.facultyId === id : s.roomId === id,
      )
      if (!view.term || slots.length === 0) {
        toast.info(`No generated schedule found for ${name} in this term (E5.1).`)
        return
      }
      const fileName = scheduleFileName(KIND[resource], view.term, name)
      try {
        downloadText(fileName, scheduleCsv(KIND[resource], slots))
        toast.success(`CSV export complete: ${fileName}`)
      } catch (error) {
        toast.error(`The file could not be saved (E5.2). ${errorMessage(error, 'Try again.')}`)
      }
    } catch (error) {
      toast.error(errorMessage(error))
    }
  }
}
