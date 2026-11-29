// DEV ONLY: Vite plugin that serves the mock REST API under /api during `vite dev`.
// vite.config.ts leaves it out when API_URL is set (requests are proxied to
// the real backend instead) and under Vitest.

import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Plugin } from 'vite'
import { createDbStore, DEFAULT_DB_PATHS, type DbPaths } from './db.ts'
import { handleApiRequest, type ApiResponse } from './handler.ts'

export const MAX_BODY_BYTES = 10 * 1024

class HttpError extends Error {
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

/** Reads and parses a JSON body, rejecting anything over MAX_BODY_BYTES. */
async function readJsonBody(req: IncomingMessage): Promise<unknown> {
  const declared = Number(req.headers['content-length'] ?? 0)
  if (declared > MAX_BODY_BYTES) throw new HttpError(413, `Request body exceeds ${MAX_BODY_BYTES} bytes.`)

  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of req) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as string)
    size += buffer.length
    if (size > MAX_BODY_BYTES) throw new HttpError(413, `Request body exceeds ${MAX_BODY_BYTES} bytes.`)
    chunks.push(buffer)
  }

  const text = Buffer.concat(chunks).toString('utf8').trim()
  if (text === '') return undefined
  try {
    return JSON.parse(text)
  } catch {
    throw new HttpError(400, 'Request body is not valid JSON.')
  }
}

function send(res: ServerResponse, response: ApiResponse): void {
  res.statusCode = response.status
  res.setHeader('Cache-Control', 'no-store')
  if (response.setCookie) res.setHeader('Set-Cookie', response.setCookie)
  if (response.status === 204 || response.body === undefined) {
    res.end()
    return
  }
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.end(JSON.stringify(response.body))
}

export interface MockApiPluginOptions {
  paths?: DbPaths
}

export function mockApiPlugin(options: MockApiPluginOptions = {}): Plugin {
  const store = createDbStore(options.paths ?? DEFAULT_DB_PATHS)

  return {
    name: 'matrix-mock-api',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = new URL(req.url ?? '/', 'http://localhost')
        if (url.pathname !== '/api' && !url.pathname.startsWith('/api/')) {
          next()
          return
        }

        const respond = async () => {
          const body = await readJsonBody(req)
          const request = { method: req.method ?? 'GET', path: url.pathname, cookie: req.headers.cookie, body }
          const response = await store.transact((db) => {
            const result = handleApiRequest(request, db)
            return { result: result.response, next: result.next }
          })
          send(res, response)
        }

        respond().catch((error: unknown) => {
          const status = error instanceof HttpError ? error.status : 500
          const message = error instanceof Error ? error.message : String(error)
          if (status === 500) server.config.logger.error(`[mock-api] ${message}`)
          send(res, { status, body: { ok: false, message } })
        })
      })
    },
  }
}
