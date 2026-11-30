import { API_MODE } from '@/shared/config'
import { httpApi } from './http/httpApi'
import { mockApi } from './mock/mockApi'
import type { Api } from './types'

export type * from './types'
export { ApiError, SESSION_EXPIRED_EVENT, SessionExpiredError } from './errors'
export * from './config'

/**
 * The single API adapter the app uses (same rule as API_MODE in @/shared/config).
 * Written with import.meta.env directly so production builds fold the
 * condition and drop the in-browser mock and its sample data.
 */
export const api: Api =
  import.meta.env.VITE_API_MODE === 'mock' || (import.meta.env.MODE === 'test' && import.meta.env.VITE_API_MODE !== 'http') ? mockApi : httpApi
void API_MODE
export * from './schedule'
