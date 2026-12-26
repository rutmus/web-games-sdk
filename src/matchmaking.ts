// Server only. The game validates its own moves and projects a seat-specific view.
export type Seat = 0 | 1
export type MatchAction = 'find' | 'create' | 'join' | 'poll' | 'leave' | 'move' | 'rematch'
export interface MatchRequest {
  action: MatchAction
  code?: string
  mode?: string
}
export const queueMs = 20_000,
  inviteMs = 300_000,
  rematchMs = 120_000
export interface MatchRow {
  created: number
  code: string
  kind: 'public' | 'private'
  mode: string
  status: 'waiting' | 'active' | 'over'
  version: number
  deadline: number
  host: string
  host_name: string
  guest: string | null
  guest_name: string | null
  game: string | null
  reason: string | null
  starter: Seat
  votes: number
  closed: number
}
interface Statement {
  bind(...values: (string | number | null)[]): Statement
  first(): Promise<unknown>
  run(): Promise<{ meta: { changes: number } }>
}
export interface MatchDB {
  prepare(sql: string): Statement
  batch(list: Statement[]): Promise<{ results: unknown[] }[]>
}
export class MatchError extends Error {
  readonly status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}
function check(ok: unknown, msg: string, status = 400): asserts ok {
  if (!ok) throw new MatchError(status, msg)
}
/** Only pass a high-entropy random seat secret. A public name is never a seat. */
export async function seatKey(token: string) {
  check(
    typeof token === 'string' && /^[a-zA-Z0-9_-]{32,128}$/.test(token),
    'Invalid player key.',
    403,
  )
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))
  return Array.from(new Uint8Array(hash), (n) => n.toString(16).padStart(2, '0')).join('')
}
const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
function code() {
  return Array.from(crypto.getRandomValues(new Uint8Array(6)), (n) => alphabet[n % 32]).join('')
}
export interface MatchRules<G> {
  modes: readonly string[]
  /** Initial turn or setup timeout. The game controls later turns. */
  turnMs: number
  start: (starter: Seat, mode: string, previous?: G) => G
  /** Update the authoritative state in place. Return false for a read-only result.
   * Use finishMatch to start a rematch window. Validate turns and stale actions here. */
  play: (row: MatchRow, game: G, seat: Seat, now: number) => boolean
  /** Optional stale-round guard for departures and rematches. */
  validate?: (row: MatchRow, game: G, seat: Seat) => void
  /** Called only after the transaction succeeds. */
  changed?: (identity: string, version: number) => void
}
export function matchIdentity(row: Pick<MatchRow, 'host' | 'created' | 'code'>) {
  return [row.code, row.created, row.host].join(':')
}
function notify<G>(rules: MatchRules<G>, row: MatchRow) {
  try {
    rules.changed?.(matchIdentity(row), row.version)
  } catch {
    /* A failed notification must never replay a committed action. */
  }
}
export function finishMatch(row: MatchRow, reason: string, now: number, closed = false) {
  row.status = 'over'
  row.reason = reason
  row.deadline = now + rematchMs
  if (closed) row.closed = 1
}
export function votes(row: MatchRow): [boolean, boolean] {
  return [!!(row.votes & 1), !!(row.votes & 2)]
}
export function seatOf(row: MatchRow, player: string): Seat {
  check(row.host === player || row.guest === player, 'This match is private.', 403)
  return row.host === player ? 0 : 1
}
// D1 batches are transactions. The claim, conditional enqueue and readback run
// together, so two simultaneous arrivals pair up and retries cannot self-match.
async function enter<G>(
  db: MatchDB,
  input: MatchRequest,
  player: string,
  name: string,
  now: number,
  rules: MatchRules<G>,
) {
  const { action } = input
  const kind = action === 'find' ? 'public' : 'private'
  const mode = action === 'join' ? rules.modes[0]! : (input.mode ?? rules.modes[0]!)
  check(!!mode && rules.modes.includes(mode), 'Unknown match mode.')
  const relay = rules.changed
  const occupied = `SELECT * FROM matches WHERE (host=? OR guest=?) AND status!='over' AND deadline>?`
  const params = [player, player, now]
  for (let attempt = 0; attempt < 3; attempt++) {
    const batch = [
      // Bound cleanup work even following a long idle period.
      db
        .prepare(
          `DELETE FROM matches WHERE code IN (
        SELECT code FROM matches WHERE deadline<=? AND (status='waiting' OR deadline<=?)
        ORDER BY deadline LIMIT 48
      )`,
        )
        .bind(now, now - rematchMs),
      // Abandon a different waiting room, never an active match.
      db
        .prepare(
          `DELETE FROM matches WHERE host=? AND status='waiting'
        AND (deadline<=? OR kind!=? OR CASE WHEN ?='join' THEN code!=? ELSE mode!=? END)`,
        )
        .bind(player, now, kind, action, input.code ?? '', mode),
    ]
    if (action !== 'create') {
      const starter = (crypto.getRandomValues(new Uint8Array(1))[0]! % 2) as Seat
      // A public search claims the oldest seat in its own mode. Private joins
      // resolve the host's mode in the same transaction as claiming the seat.
      const invited = action === 'join'
      const modes = invited ? rules.modes : [mode]
      const boards = modes.flatMap((m) => [m, JSON.stringify(rules.start(starter, m))])
      const selectGame = 'CASE mode ' + modes.map(() => 'WHEN ? THEN ?').join(' ') + ' END'
      batch.push(
        db
          .prepare(
            `UPDATE matches SET guest=?, guest_name=?, status='active',
          starter=?, game=${selectGame},
          deadline=?, version=version+1
        WHERE code=(
          SELECT code FROM matches WHERE kind=? AND status='waiting' AND deadline>? AND host!=?
          AND ${invited ? 'code=?' : 'mode=?'} ORDER BY created, rowid LIMIT 1
        ) AND NOT EXISTS (${occupied})${relay ? ' RETURNING code, created, host, version' : ''}`,
          )
          .bind(
            player,
            name,
            starter,
            ...boards,
            now + rules.turnMs,
            kind,
            now,
            player,
            invited ? input.code! : mode,
            ...params,
          ),
      )
    }
    if (action !== 'join') {
      batch.push(
        db
          .prepare(
            `INSERT OR IGNORE INTO matches
          (code, kind, mode, status, created, deadline, host, host_name)
        SELECT ?, ?, ?, 'waiting', ?, ?, ?, ? WHERE NOT EXISTS (${occupied})`,
          )
          .bind(
            code(),
            kind,
            mode,
            now,
            now + (kind === 'public' ? queueMs : inviteMs),
            player,
            name,
            ...params,
          ),
      )
    }
    // An old rematch offer cannot pull either player out of a new queue or game.
    batch.push(
      db
        .prepare(
          `UPDATE matches SET closed=1, votes=0, version=version+1
      WHERE (host=? OR guest=?) AND closed=0 AND
      (status='over' OR (status='active' AND deadline<=?)) AND EXISTS (${occupied})${relay ? ' RETURNING code, created, host, version' : ''}`,
        )
        .bind(player, player, now, ...params),
    )
    batch.push(db.prepare(occupied).bind(...params))
    const result = (await db.batch(batch)) as { results: MatchRow[] }[]
    if (relay) {
      // Emit only committed claims and closed rematch windows, never a second find.
      if (action !== 'create') for (const changed of result[2]!.results) notify(rules, changed)
      for (const changed of result[result.length - 2]!.results) notify(rules, changed)
    }
    const row = result[result.length - 1]!.results[0]
    if (action === 'join') {
      check(
        row && row.code === input.code && row.kind === 'private',
        'Room unavailable. Check the code or ask for a new one.',
        404,
      )
      check(row.host !== player, 'Open the invite on another device to play together.', 409)
    }
    if (row) return row
    // An extraordinarily rare code collision leaves the queued insert empty.
  }
  throw new MatchError(503, 'Could not open a room. Try again.')
}

/** Use one database per game. Pass only the hash from seatKey as player.
 * Never serialize the returned row directly to an untrusted client. */
export async function runMatch<G>(
  db: MatchDB,
  input: MatchRequest,
  player: string,
  name: string,
  rules: MatchRules<G>,
  now = Date.now(),
): Promise<MatchRow | null> {
  check(/^[0-9a-f]{64}$/.test(player), 'Invalid player key.', 403)
  const { action } = input
  check(
    ['find', 'create', 'join', 'poll', 'move', 'leave', 'rematch'].includes(action),
    'Unknown request.',
  )
  if (action !== 'find' && action !== 'create')
    check(
      typeof input.code === 'string' && /^[A-Z0-9]{6}$/.test(input.code),
      'Enter a six-character room code.',
    )
  if (action === 'create' || action === 'find' || action === 'join')
    return enter(db, input, player, name, now, rules)
  for (let attempt = 0; attempt < 5; attempt++) {
    const row = (await db
      .prepare('SELECT * FROM matches WHERE code=? AND (host=? OR guest=?)')
      .bind(input.code!, player, player)
      .first()) as MatchRow | null
    if (!row || (row.status !== 'active' && row.deadline <= now)) return null
    const me = seatOf(row, player)
    if (row.status === 'waiting') {
      if (action === 'leave') {
        const result = await db
          .prepare("DELETE FROM matches WHERE code=? AND version=? AND host=? AND status='waiting'")
          .bind(row.code, row.version, player)
          .run()
        if (result.meta.changes) return null
        continue
      }
      if (row.kind === 'public' && row.deadline - now <= queueMs - 6000) {
        const pulse = await db
          .prepare(
            'UPDATE matches SET deadline=? WHERE code=? AND version=? AND deadline=? AND host=?',
          )
          .bind(now + queueMs, row.code, row.version, row.deadline, player)
          .run()
        if (!pulse.meta.changes) continue
        row.deadline = now + queueMs
      }
      return row
    }
    if (action === 'poll' && (row.status === 'over' || (!row.closed && row.deadline > now)))
      return row
    let game: G = JSON.parse(row.game!)
    if (action === 'rematch' || action === 'leave') rules.validate?.(row, game, me)
    if (row.status === 'over') {
      if (row.closed) return row
      if (action === 'leave') {
        row.closed = 1
        row.votes = 0
      } else if (action === 'rematch') {
        if (row.votes & (1 << me)) return row
        row.votes |= 1 << me
        if (row.votes === 3) {
          row.starter = row.starter === 0 ? 1 : 0
          game = rules.start(row.starter, row.mode, game)
          row.deadline = now + rules.turnMs
          row.status = 'active'
          row.reason = null
          row.votes = 0
        }
      } else return row
    } else {
      if (!rules.play(row, game, me, now)) return row
      if (action === 'leave') {
        row.closed = 1
        row.votes = 0
      }
    }
    row.game = JSON.stringify(game)
    const saved = await db
      .prepare(
        `UPDATE matches SET game=?, status=?, reason=?, starter=?,
        deadline=?, votes=?, closed=?, version=version+1
      WHERE code=? AND version=? AND host=? AND guest=?`,
      )
      .bind(
        row.game,
        row.status,
        row.reason,
        row.starter,
        row.deadline,
        row.votes,
        row.closed,
        row.code,
        row.version,
        row.host,
        row.guest,
      )
      .run()
    if (!saved.meta.changes) continue
    row.version++
    notify(rules, row)
    return row
  }
  throw new MatchError(409, 'The board changed. Please try again.')
}

/** Install once in a schema migration, outside request handling. */
export const matchSchema = `CREATE TABLE matches (
	code text PRIMARY KEY NOT NULL,
	kind text NOT NULL,
	mode text DEFAULT 'quick' NOT NULL,
	status text NOT NULL,
	created integer NOT NULL,
	deadline integer NOT NULL,
	version integer DEFAULT 1 NOT NULL,
	host text NOT NULL,
	host_name text NOT NULL,
	guest text,
	guest_name text,
	starter integer DEFAULT 0 NOT NULL,
	game text,
	reason text,
	votes integer DEFAULT 0 NOT NULL,
	closed integer DEFAULT 0 NOT NULL
);


CREATE INDEX match_fifo ON matches (kind,status,created);

CREATE INDEX match_deadline ON matches (deadline);

CREATE INDEX match_host ON matches (host);

CREATE INDEX match_guest ON matches (guest);`
