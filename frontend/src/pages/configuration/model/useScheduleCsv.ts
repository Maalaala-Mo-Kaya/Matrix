import { configApi, type ConfigResource } from '@/shared/api'
import { errorMessage } from '@/shared/lib'
import { useToast } from '@/shared/ui'

/**
 * The embedded "Download CSV" buttons on Blocks, Faculties and Rooms
 * (flowchart 23, D5.2). They skip the scope step because the entity is
 * known, and run the same empty check (E5.1). Writing the file arrives with
 * the Archives export once schedules exist.
 */
export function useScheduleCsv(resource: Extract<ConfigResource, 'blocks' | 'faculties' | 'rooms'>) {
  const toast = useToast()
  return async (id: string, name: string) => {
    try {
      const usage = await configApi.usage(resource, id)
      if (!usage['scheduled slots']) {
        toast.info(`No generated schedule found for ${name} (E5.1).`)
        return
      }
      toast.info(`${name} has scheduled slots; the CSV export is built with Archives.`)
    } catch (error) {
      toast.error(errorMessage(error))
    }
  }
}
