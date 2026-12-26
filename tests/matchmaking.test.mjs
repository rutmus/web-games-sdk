import test from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { runMatch, matchSchema, seatKey, seatOf, votes, finishMatch } from '../dist/matchmaking.js'
import { invitation, shareInvite, inviteLink, roomCode } from '../dist/pvp.js'

function database(t) {
  const sql = new DatabaseSync(':memory:')
  sql.exec(matchSchema)
  t.after(() => sql.close())
  return {
    prepare(query) {
      return {
        bind(...params) {
          const statement = sql.prepare(query)
          return {
            first: () => statement.get(...params) ?? null,
            run: () => ({ meta: statement.run(...params) }),
            exec: () => ({ results: statement.all(...params) }),
          }
        },
      }
    },
    batch(stmts) {
      sql.exec('BEGIN')
      try {
        const r = stmts.map((s) => s.exec())
        sql.exec('COMMIT')
        return r
      } catch (e) {
        sql.exec('ROLLBACK')
        throw e
      }
    },
  }
}
test('private seats, FIFO claims, retries, cancellation, expiry, rematches and isolation', async (t) => {
  const db = database(t)
  let now = 1000
  const keys = await Promise.all(Array.from({ length: 24 }, () => seatKey(crypto.randomUUID())))
  const rules = {
    modes: ['a', 'b'],
    turnMs: 30000,
    start: (first, mode, old) => ({ first, mode, round: (old?.round ?? 0) + 1 }),
    play(row) {
      finishMatch(row, 'done', now)
      return true
    },
  }
  const send = (id, action, code, mode) =>
    runMatch(db, { action, code, mode }, keys[id], 'Player', rules, now)
  const privateRoom = await send(0, 'create', undefined, 'b')
  assert.match(privateRoom.code, /^[A-Z2-9]{6}$/)
  await assert.rejects(send(0, 'join', privateRoom.code), { status: 409 })
  const wait = await send(1, 'find')
  await assert.rejects(send(2, 'join', wait.code), { status: 404 })
  assert.equal((await send(1, 'find')).code, wait.code)
  const other = await send(3, 'find', undefined, 'b')
  const pair = await send(2, 'find')
  assert.equal(pair.code, wait.code)
  assert.equal(seatOf(pair, keys[1]), 0)
  assert.equal(seatOf(pair, keys[2]), 1)
  assert.throws(() => seatOf(pair, keys[0]))
  assert.equal(await send(4, 'poll', pair.code), null)
  const joined = await send(4, 'join', privateRoom.code)
  assert.equal(JSON.parse(joined.game).mode, 'b')
  await assert.rejects(send(5, 'join', privateRoom.code), { status: 404 })
  await send(3, 'leave', other.code)
  assert.equal(await send(3, 'poll', other.code), null)
  await send(1, 'move', pair.code)
  const first = await send(1, 'rematch', pair.code)
  assert.deepEqual(votes(first), [true, false])
  assert.equal((await send(1, 'rematch', pair.code)).version, first.version)
  const next = await send(2, 'rematch', pair.code)
  assert.equal(next.starter, 1 - pair.starter)
  assert.equal(JSON.parse(next.game).round, 2)
  await send(2, 'move', pair.code)
  await send(1, 'leave', pair.code)
  assert.equal((await send(2, 'rematch', pair.code)).closed, 1)
  const pending = await send(5, 'find')
  now += 10000
  assert.equal((await send(5, 'poll', pending.code)).deadline, now + 20000)
  now += 21000
  assert.equal(await send(5, 'poll', pending.code), null)
  const group = await Promise.all(
    keys.slice(6).flatMap((_, i) => [send(i + 6, 'find'), send(i + 6, 'find')]),
  )
  assert.equal(new Set(group.map((g) => g.code)).size, 9)
  for (const [i, row] of group.entries()) {
    const state = await send(Math.floor(i / 2) + 6, 'poll', row.code)
    assert.equal(state.status, 'active')
    assert.notEqual(state.host, state.guest)
  }
})
test('invites contain just the room code. Native cancellation never overwrites the clipboard', async () => {
  const code = roomCode(' aBc-234 '),
    url = inviteLink('https://example.org/game?foo=1#position', code)
  assert.equal(url, 'https://example.org/game?room=ABC234')
  assert.equal(invitation('?join=abc234'), code)
  assert.equal(invitation('?room=123XYZAB'), '')
  const data = { code, url, title: 'Test' }
  const copied = [],
    clipboard = { writeText: async (v) => copied.push(v) }
  assert.equal(
    await shareInvite(data, {
      share: async () => {
        throw new DOMException('cancel', 'AbortError')
      },
      clipboard,
    }),
    'cancelled',
  )
  assert.deepEqual(copied, [])
  assert.equal(
    await shareInvite(data, {
      share: async (p) => assert.deepEqual(p, { title: 'Test', url }),
      clipboard,
    }),
    'shared',
  )
  assert.equal(await shareInvite(data, { clipboard }), 'copied')
  assert.equal(await shareInvite({ ...data, via: 'code' }, { clipboard }), 'copied')
  assert.deepEqual(copied, [url, code])
  assert.equal(await shareInvite(data, {}), 'manual')
})
