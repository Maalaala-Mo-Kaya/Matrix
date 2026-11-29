// Mock adapter entry point. Tests import fixtures from here; app code uses `@/shared/api`.
export { createMockApi, mockApi, MOCK_STORAGE_KEYS, type MockApiOptions } from './mockApi'
export * as mockFixtures from './fixtures'
