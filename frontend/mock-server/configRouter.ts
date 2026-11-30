// DEV ONLY: routes /api/config/* to the pure configuration functions. No Node
// imports, so both the Vite mock server and the in-browser mock use it.

import { checkCurriculum, checkFaculty, importCurriculum, importFaculty } from './bulk.ts'
import {
  createPriorityRules,
  createResource,
  createRoomType,
  createSeveralBlocks,
  curriculumOf,
  deleteResource,
  departFaculty,
  isConfigResource,
  listResource,
  lookups,
  setActive,
  setTeacherPriority,
  teacherPriority,
  updateProgram,
  updateResource,
  updateUnitRules,
  usageResult,
  type ConfigResult,
} from './config.ts'
import type { SchoolData } from './school.ts'
import { batchesForBlock, placeTesdaBatch, type PlacementSummary } from './tesda.ts'

export interface ConfigResponse {
  status: number
  /** JSON body; undefined for 204. */
  body?: unknown
  /** Updated school data, or null when nothing changed. */
  next: SchoolData | null
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const fromResult = (result: ConfigResult): ConfigResponse => {
  if (!result.ok) {
    return { status: result.status, body: { ok: false, message: result.message, field: result.field, code: result.code, ...result.extra }, next: null }
  }
  return { status: result.status, body: result.status === 204 ? undefined : result.body, next: result.next }
}

const okBody = (body: unknown): ConfigResponse => ({ status: 200, body, next: null })
const error = (status: number, message: string): ConfigResponse => ({ status, body: { ok: false, message }, next: null })

/**
 * TESDA Placement entry points (flowchart 21): saving a batch places it;
 * saving a block of a TESDA course places the batches it belongs to. The
 * summaries ride along in the response body as `placement`.
 */
function withPlacement(resource: string, response: ConfigResponse, newId: () => string): ConfigResponse {
  if (!response.next || response.status >= 400 || !isRecord(response.body)) return response
  const saved = (Array.isArray(response.body.rows) ? response.body.rows : [response.body.row]).filter(isRecord)
  const ids = saved.map((r) => r.id).filter((id): id is string => typeof id === 'string')
  const current = response.next
  const batchIds =
    resource === 'tesda-batches' ? ids : resource === 'blocks' ? [...new Set(ids.flatMap((id) => batchesForBlock(current, id)))] : []
  if (batchIds.length === 0) return response
  let next = response.next
  const placement: PlacementSummary[] = []
  for (const id of batchIds) {
    const placed = placeTesdaBatch(next, id, newId, Date.now())
    if (placed.next) next = placed.next
    placement.push(placed.summary)
  }
  return { ...response, body: { ...response.body, placement }, next }
}

/** `path` is the part after /api/config/, for example "rooms/r-1/active". The caller checks the session. */
export function routeConfig(method: string, path: string, rawBody: unknown, db: SchoolData, newId: () => string): ConfigResponse {
  const body = (isRecord(rawBody) ? rawBody : {}) as Record<string, unknown>
  const [a, b, c] = path.split('/').filter(Boolean).map(decodeURIComponent)
  const m = method.toUpperCase()

  if (a === 'lookups' && m === 'GET') return okBody(lookups(db))
  if (a === 'programs' && b && m === 'PUT') return fromResult(updateProgram(b, body, db))
  if (a === 'unit-rules' && !b) {
    if (m === 'GET') return okBody({ rows: db.unit_rules })
    if (m === 'PUT') return fromResult(updateUnitRules(body, db))
  }
  if (a === 'room-types' && !b && m === 'POST') return fromResult(createRoomType(body, db, newId()))
  if (a === 'blocks' && b === 'bulk' && m === 'POST') return withPlacement('blocks', fromResult(createSeveralBlocks(body, db, newId)), newId)
  if (a === 'room-priority-rules' && b === 'bulk' && m === 'POST') return fromResult(createPriorityRules(body, db, newId))
  if (a === 'subjects' && b && c === 'priority') {
    if (m === 'GET') return okBody({ rows: teacherPriority(b, db) })
    if (m === 'PUT') return fromResult(setTeacherPriority(b, body, db))
  }
  if (a === 'faculties' && b && c === 'depart' && m === 'POST') return fromResult(departFaculty(b, body, db, newId))
  if (a === 'courses' && b && c === 'curriculum' && m === 'GET') return okBody(curriculumOf(b, db))
  if (a === 'bulk' && m === 'POST' && (b === 'curriculum' || b === 'faculty')) {
    if (c === 'check') {
      const result = b === 'curriculum' ? checkCurriculum(body, db) : checkFaculty(body, db)
      return 'error' in result ? error(400, result.error as string) : okBody(result)
    }
    if (c === 'import') {
      const result = b === 'curriculum' ? importCurriculum(body, db, newId) : importFaculty(body, db, newId)
      if ('error' in result) return error(409, result.error as string)
      return { status: 200, body: { ok: true, summary: result.summary }, next: result.next }
    }
  }

  if (!a || !isConfigResource(a)) return error(404, `No configuration resource "${a ?? ''}".`)
  if (!b) {
    if (m === 'GET') return fromResult(listResource(a, db))
    if (m === 'POST') return withPlacement(a, fromResult(createResource(a, body, db, newId())), newId)
  } else if (!c) {
    if (m === 'PUT') return withPlacement(a, fromResult(updateResource(a, b, body, db)), newId)
    if (m === 'DELETE') return fromResult(deleteResource(a, b, db))
  } else if (c === 'active' && m === 'POST') {
    return withPlacement(a, fromResult(setActive(a, b, body.active === true, db)), newId)
  } else if (c === 'usage' && m === 'GET') {
    return fromResult(usageResult(a, b, db))
  }
  return error(405, `${m} is not allowed on /api/config/${path}.`)
}
