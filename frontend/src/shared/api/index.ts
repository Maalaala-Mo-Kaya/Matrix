import { httpApi } from './http/httpApi'
import type { Api } from './types'

export type * from './types'
export { ApiError, SESSION_EXPIRED_EVENT, SessionExpiredError } from './errors'
export * from './config'

/** The single API adapter the app uses: the FastAPI backend over HTTP. */
export const api: Api = httpApi
export * from './schedule'
