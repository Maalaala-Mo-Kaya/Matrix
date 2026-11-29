import { API_MODE } from '@/shared/config'
import { httpApi } from './http/httpApi'
import { mockApi } from './mock/mockApi'
import type { Api } from './types'

export type * from './types'
export { SessionExpiredError } from './errors'

/** The single API adapter the app uses. API_MODE (@/shared/config) picks it. */
export const api: Api = API_MODE === 'http' ? httpApi : mockApi
