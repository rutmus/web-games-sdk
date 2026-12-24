import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { d1Rooms, memoryRooms, roomHandler, schema } from '../dist/server.js'
import { RoomError, roomClient } from '../dist/client.js'
function sqlite(t) {
  const db = new DatabaseSync(':memory:')
  db.exec(schema)
  t.after(() => db.close())
  return d1Rooms({
    prepare(sql) {
      const query = db.prepare(sql)
      return {
        bind(...args) {
          return {
            first: async () => query.get(...args),
            run: async () => ({ meta: query.run(...args) }),
          }
        },
      }
    },
  })
}
for (const [kind, create] of [
  ['memory', memoryRooms],
  ['D1 SQL through SQLite', sqlite],
]) {
  test(kind + ' · atomic actions, redacted views, conflicts and access checks', async (t) => {
    const store = create(t)
    assert.ok(await store.create('demo', { count: 0, secret: 'private' }))
    assert.equal(await store.create('demo', {}), false)
    const route = roomHandler(store, {
      authorize: (req) => (req.headers.get('authorization') === 'Bearer example' ? 'red' : null),
      view: (state) => state.count,
      move: (s, _, action) => (action === 'add' ? { ...s, count: s.count + 1 } : null),
    })
    const request = async (path, init) =>
      route(new Request('https://local.test' + path, init), 'demo')
    const client = roomClient('/demo', {
      request,
      headers: () => ({ authorization: 'Bearer example' }),
    })
    await assert.rejects(roomClient('/demo', { request }).read(), (e) => e.status === 403)
    assert.deepEqual(await client.read(), { version: 0, state: 0 })
    await assert.rejects(client.act('wrong', 0), (e) => e instanceof RoomError && e.status === 422)
    const writes = await Promise.allSettled([client.act('add', 0), client.act('add', 0)])
    assert.equal(writes.filter((r) => r.status === 'fulfilled').length, 1)
    assert.equal(writes.find((r) => r.status === 'rejected').reason.status, 409)
    assert.deepEqual(await client.read(), { version: 1, state: 1 })
    const bad = (origin, body) =>
      route(
        new Request('https://local.test/demo', {
          method: 'POST',
          headers: { 'content-type': 'application/json', authorization: 'Bearer example', origin },
          body,
        }),
        'demo',
      )
    assert.equal((await bad('https://local.test', 'x'.repeat(17000))).status, 413)
    assert.equal((await bad('https://other.test', '{}')).status, 403)
  })
}
test('an aborted subscription drops late reads', async () => {
  let release,
    called = false
  const client = roomClient('/room', {
    request: () =>
      new Promise((r) => {
        release = r
      }),
  })
  const stop = client.subscribe(() => {
    called = true
  })
  stop()
  release(Response.json({ state: 'stale', version: 0 }))
  await new Promise((resolve) => setImmediate(resolve))
  assert.equal(called, false)
})
