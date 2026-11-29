// DEV ONLY: `npm run mockdb:reset` copies seed.json over db.json.
// Runs directly on Node (type stripping), so it uses erasable TypeScript only.

import { DEFAULT_DB_PATHS, resetDb } from './db.ts'

try {
  await resetDb()
  console.log(`Mock DB reset: ${DEFAULT_DB_PATHS.dbPath} now matches seed.json.`)
} catch (error) {
  console.error(`Mock DB reset failed: ${error instanceof Error ? error.message : String(error)}`)
  process.exitCode = 1
}
