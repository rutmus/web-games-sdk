/** A storage driver must perform the version check and write atomically. */
export interface Snapshot<State> {
  version: number
  state: State
}
export interface RoomStore<State> {
  create(id: string, state: State): Promise<boolean>
  read(id: string): Promise<Snapshot<State> | null>
  replace(id: string, version: number, state: State): Promise<boolean>
}
export function memoryRooms<State>(): RoomStore<State> {
  const rooms = new Map<string, Snapshot<State>>()
  return {
    async create(id, state) {
      if (rooms.has(id)) return false
      rooms.set(id, { version: 0, state: structuredClone(state) })
      return true
    },
    async read(id) {
      return structuredClone(rooms.get(id) ?? null)
    },
    async replace(id, version, state) {
      if (rooms.get(id)?.version !== version) return false
      rooms.set(id, { version: version + 1, state: structuredClone(state) })
      return true
    },
  }
}

export const schema =
  'CREATE TABLE IF NOT EXISTS sdk_rooms (id TEXT PRIMARY KEY, version INTEGER NOT NULL, state TEXT NOT NULL)'
interface SQLStatement {
  bind(...values: (string | number)[]): SQLStatement
  first(): Promise<unknown>
  run(): Promise<{ meta: { changes: number } }>
}
export function d1Rooms<State>(db: { prepare(sql: string): SQLStatement }): RoomStore<State> {
  return {
    async create(id, state) {
      return (
        (
          await db
            .prepare('INSERT OR IGNORE INTO sdk_rooms (id,version,state) VALUES (?,0,?)')
            .bind(id, JSON.stringify(state))
            .run()
        ).meta.changes === 1
      )
    },
    async read(id) {
      const row = (await db
        .prepare('SELECT version,state FROM sdk_rooms WHERE id=?')
        .bind(id)
        .first()) as { version: number; state: string } | null
      return row ? { version: row.version, state: JSON.parse(row.state) as State } : null
    },
    async replace(id, version, state) {
      return (
        (
          await db
            .prepare('UPDATE sdk_rooms SET state=?,version=version+1 WHERE id=? AND version=?')
            .bind(JSON.stringify(state), id, version)
            .run()
        ).meta.changes === 1
      )
    },
  }
}
export interface RoomRules<State, View> {
  /** Return an authorized seat, or null to deny. Called on reads and writes. */
  authorize(request: Request, id: string, state: State): Promise<string | null> | string | null
  view(state: State, seat: string): View
  /** Validate the untrusted action and turn. Return null for an illegal move. */
  move(state: State, seat: string, action: unknown): State | null
}
function reply(status: number, value: unknown = { error: status }) {
  return Response.json(value, { status, headers: { 'Cache-Control': 'no-store' } })
}
/** Mount under an application-owned route, with authentication and limits at the edge. */
export function roomHandler<State, View>(store: RoomStore<State>, rules: RoomRules<State, View>) {
  return async (request: Request, id: string) => {
    if (!/^[a-z0-9_-]{1,64}$/i.test(id)) return reply(400)
    if (request.method !== 'GET' && request.method !== 'POST') return reply(405)
    const url = new URL(request.url)
    const origin = request.headers.get('Origin')
    if (origin !== null && origin !== url.origin) return reply(403)
    const row = await store.read(id)
    if (!row) return reply(404)
    const seat = await rules.authorize(request, id, row.state)
    if (!seat) return reply(403)
    if (request.method === 'GET')
      return reply(200, { version: row.version, state: rules.view(row.state, seat) })
    if (request.headers.get('content-type')?.split(';')[0]?.trim() !== 'application/json')
      return reply(415)
    const limit = 16384
    if (Number(request.headers.get('content-length')) > limit) return reply(413)
    if (!request.body) return reply(400)
    let body: unknown
    try {
      const reader = request.body.getReader(),
        decoder = new TextDecoder('utf-8', { fatal: true })
      let size = 0,
        text = ''
      for (;;) {
        const { value, done } = await reader.read()
        if (done) break
        size += value.byteLength
        if (size > limit) {
          void reader.cancel().catch(() => {})
          return reply(413)
        }
        text += decoder.decode(value, { stream: true })
      }
      body = JSON.parse(text + decoder.decode())
    } catch {
      return reply(400)
    }
    if (
      !body ||
      typeof body !== 'object' ||
      !('version' in body) ||
      !('action' in body) ||
      !Number.isSafeInteger(body.version)
    )
      return reply(400)
    if (row.version !== body.version) return reply(409)
    const next = rules.move(row.state, seat, body.action)
    if (next === null) return reply(422)
    if (!(await store.replace(id, row.version, next))) return reply(409)
    return reply(200, { version: row.version + 1, state: rules.view(next, seat) })
  }
}
