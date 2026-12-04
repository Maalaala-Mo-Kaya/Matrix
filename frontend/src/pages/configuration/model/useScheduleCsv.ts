import { scheduleFileName, scheduleSheet } from '@/entities/schedule'
import { scheduleApi, type ConfigResource } from '@/shared/api'
import { downloadTable, errorMessage, formatLabel } from '@/shared/lib'
import { useFormatChoice, useToast } from '@/shared/ui'

const KIND = { blocks: 'block', faculties: 'teacher', rooms: 'room' } as const

/**
 * The embedded "Export" buttons on Blocks, Faculties and Rooms
 * (flowchart 23, D5.2). They skip the scope step because the entity is
 * known, export the workspace term, and run the same checks: E5.1 when the
 * entity has no slots, E5.2 when the file cannot be written. The user first
 * picks CSV or Excel. Render `dialog` once in the page.
 */
export function useScheduleCsv(resource: Extract<ConfigResource, 'blocks' | 'faculties' | 'rooms'>) {
  const toast = useToast()
  const { choose, dialog } = useFormatChoice('Export schedule', 'Choose a file format.')

  async function load(id: string, name: string) {
    const view = await scheduleApi.view()
    const slots = view.slots.filter((s) =>
      resource === 'blocks' ? s.blockId === id : resource === 'faculties' ? s.facultyId === id : s.roomId === id,
    )
    if (!view.term || slots.length === 0) {
      toast.info(`No generated schedule found for ${name} in this term.`)
      return null
    }
    return { term: view.term, slots }
  }

  async function run(id: string, name: string) {
    try {
      const found = await load(id, name)
      if (!found) return
      choose(async (format) => {
        try {
          const fileName = await downloadTable(scheduleFileName(KIND[resource], found.term, name), format, scheduleSheet(KIND[resource], found.slots))
          toast.success(`${formatLabel(format)} export complete: ${fileName}`)
        } catch (error) {
          toast.error(`The file could not be written. Close the file if it is open in a spreadsheet, or check the download folder, then retry. (${errorMessage(error, 'The browser refused the download.')})`)
        }
      })
    } catch (error) {
      toast.error(errorMessage(error))
    }
  }

  return { run, dialog }
}
