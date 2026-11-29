import { API_MODE } from '@/shared/config'
import { httpApi } from './http/httpApi'
import { mockApi } from './mock/mockApi'
import type { AuthApi } from './types'

export type * from './types'

/** The single API adapter the app uses. API_MODE (@/shared/config) picks it. */
export const api: AuthApi = API_MODE === 'http' ? httpApi : mockApi
