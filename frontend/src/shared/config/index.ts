export type ApiMode = 'mock' | 'http'

export const API_MODE: ApiMode = import.meta.env.VITE_API_MODE === 'http' ? 'http' : 'mock'

/** True while running under Vitest. */
export const IS_TEST = import.meta.env.MODE === 'test'
