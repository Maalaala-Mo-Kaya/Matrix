export type ApiMode = 'mock' | 'http'

/** True while running under Vitest. */
export const IS_TEST = import.meta.env.MODE === 'test'

const requestedMode: unknown = import.meta.env.VITE_API_MODE

/**
 * VITE_API_MODE=mock|http wins when set. Otherwise Vitest uses the in-browser
 * localStorage mock, and everything else uses the HTTP adapter. Under
 * `npm run dev` it talks to the FastAPI backend when API_URL is set, else to the file-backed mock (mock-server/).
 */
export const API_MODE: ApiMode =
  requestedMode === 'mock' || requestedMode === 'http' ? requestedMode : IS_TEST ? 'mock' : 'http'
export { configLinkForCheck, configLinkForKpi } from './links'
