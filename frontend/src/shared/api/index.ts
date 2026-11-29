import { API_MODE } from '@/shared/config'
import { httpApi } from './http/httpApi'
import { mockApi } from './mock/mockApi'
import type { Api } from './types'

export type * from './types'
export { ApiError, SESSION_EXPIRED_EVENT, SessionExpiredError } from './errors'
export * from './config'

/** The single API adapter the app uses. API_MODE (@/shared/config) picks it. */
export const api: Api = API_MODE === 'http' ? httpApi : mockApi
