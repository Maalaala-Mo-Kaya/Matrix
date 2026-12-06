import { httpApi } from './http/httpApi'
import type { Api } from './types'

/** The single API adapter the app uses: the FastAPI backend over HTTP. */
export const api: Api = httpApi
