// DEV ONLY: load/save helpers for the file-backed mock database.
// seed.json is committed; db.json is the gitignored runtime copy, created from
// the seed on first use. Every request re-reads db.json, so hand edits apply
// immediately, and writes go through a temp file + rename so a crash never
// leaves a half-written file behind.

import { randomBytes } from 'node:crypto'
import { readFile, rename, rm, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { needsSchoolUpgrade, parseDb, type Db } from './schema.ts'
import { SCHOOL_KEYS, type SchoolData } from './school.ts'

export interface DbPaths {
  seedPath: string
  dbPath: string
}

export const DEFAULT_DB_PATHS: DbPaths = {
  seedPath: fileURLToPath(new URL('./seed.json', import.meta.url)),
  dbPath: fileURLToPath(new URL('./db.json', import.meta.url)),
}

const RENAME_RETRIES = 5
const RENAME_RETRY_DELAY_MS = 20

const isMissingFile = (error: unknown) =>
  error instanceof Error && (error as NodeJS.ErrnoException).code === 'ENOENT'

async function readRaw(path: string): Promise<unknown> {
  const text = await readFile(path, 'utf8')
  try {
    return JSON.parse(text)
  } catch (error) {
    // The parser message can quote nearby text, which may be a dev secret, so it is not repeated.
    throw new Error(`${path} is not valid JSON. Fix it or run npm run mockdb:reset.`, { cause: error })
  }
}

function parseAt(path: string, raw: unknown, fallback: Db | null = null): Db {
  try {
    return parseDb(raw, fallback)
  } catch (error) {
    throw new Error(`${path} is malformed: ${(error as Error).message}`, { cause: error })
  }
}

export async function loadSeed(paths: DbPaths = DEFAULT_DB_PATHS): Promise<Db> {
  return parseAt(paths.seedPath, await readRaw(paths.seedPath))
}

/** Writes db.json atomically: temp file in the same folder, then rename over the target. */
export async function saveDb(db: Db, paths: DbPaths = DEFAULT_DB_PATHS): Promise<void> {
  const tempPath = `${paths.dbPath}.${process.pid}.${randomBytes(4).toString('hex')}.tmp`
  await writeFile(tempPath, `${JSON.stringify(db, null, 2)}\n`, 'utf8')
  for (let attempt = 1; ; attempt++) {
    try {
      await rename(tempPath, paths.dbPath)
      return
    } catch (error) {
      // Windows can briefly refuse the rename while an editor or scanner holds db.json open.
      const code = (error as NodeJS.ErrnoException).code
      if (attempt >= RENAME_RETRIES || (code !== 'EPERM' && code !== 'EBUSY')) {
        await rm(tempPath, { force: true })
        throw error
      }
      await new Promise((resolve) => setTimeout(resolve, RENAME_RETRY_DELAY_MS * attempt))
    }
  }
}

/**
 * Reads db.json, creating it from seed.json when it does not exist yet. When
 * the school tables are missing or from an older schema_version, they are all
 * replaced from the seed (and saved); the password, questions and sessions
 * survive the upgrade.
 */
export async function loadDb(paths: DbPaths = DEFAULT_DB_PATHS): Promise<Db> {
  let raw: unknown
  try {
    raw = await readRaw(paths.dbPath)
  } catch (error) {
    if (!isMissingFile(error)) throw error
    const seed = await loadSeed(paths)
    await saveDb(seed, paths)
    return seed
  }

  if (!needsSchoolUpgrade(raw)) return parseAt(paths.dbPath, raw)
  const current = parseAt(paths.dbPath, raw)
  const seed = await loadSeed(paths)
  const school = Object.fromEntries(SCHOOL_KEYS.map((key) => [key, seed[key]])) as unknown as SchoolData
  const upgraded: Db = { ...current, ...school }
  await saveDb(upgraded, paths)
  return upgraded
}

/** Copies seed.json over db.json. */
export async function resetDb(paths: DbPaths = DEFAULT_DB_PATHS): Promise<void> {
  await saveDb(await loadSeed(paths), paths)
}

export interface DbStore {
  /**
   * Runs `operation` against a fresh read of db.json. Operations run one at a
   * time (an in-process queue), so concurrent requests never clobber each
   * other. When the operation returns `next`, it is saved before the queue moves on.
   */
  transact<T>(operation: (db: Db) => { result: T; next: Db | null }): Promise<T>
}

export function createDbStore(paths: DbPaths = DEFAULT_DB_PATHS): DbStore {
  let tail: Promise<unknown> = Promise.resolve()

  return {
    transact(operation) {
      const run = tail.then(async () => {
        const { result, next } = operation(await loadDb(paths))
        if (next) await saveDb(next, paths)
        return result
      })
      tail = run.catch(() => undefined)
      return run
    },
  }
}
