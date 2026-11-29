import { API_MODE } from '@/shared/config'
import { httpApi } from './http/httpApi'
import { mockApi } from './mock/mockApi'
import type { AuthApi } from './types'

export type * from './types'

/** The single API adapter the app uses. Set VITE_API_MODE=http to switch to the real backend. */
export const api: AuthApi = API_MODE === 'http' ? httpApi : mockApi
