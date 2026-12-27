import { test } from 'node:test'
import assert from 'node:assert/strict'
import { drawBracket, advanceBracket, isBracket, tournamentRandom } from '../dist/tournament.js'
import { createSaveSlot } from '../dist/saves.js'

test('draws and independent streams are stable across saves', () => {
  const players = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']
  const first = drawBracket(players, 0)
  assert.deepEqual(first, drawBracket(players, 0))
  assert.notDeepEqual(first, drawBracket(players, 1))
  assert.deepEqual(players, [...first.rows[0]].sort())
  assert.notEqual(tournamentRandom(0)(), tournamentRandom(0, 1)())
  const memory = new Map()
  const slot = createSaveSlot({
    key: 'cup',
    version: 1,
    valid: (v) => isBracket(v, players),
    storage: { getItem: (key) => memory.get(key) ?? null, setItem: (k, v) => memory.set(k, v) },
  })
  let state = first
  for (let i = 0; i < 3; i++) {
    const snapshot = slot.read(),
      stale = slot.read()
    const row = state.rows[i],
      winners = row.filter((_, k) => k % 2 === i % 2)
    state = advanceBracket(state, i, winners)
    assert(snapshot.commit(state))
    assert.equal(stale.commit(first), false)
    winners.length = 0
    assert.deepEqual(slot.read().data, state)
    assert.throws(() => advanceBracket(state, i, state.rows.at(-1)))
  }
  assert.equal(first.rows.length, 1)
  assert.equal(state.rows.at(-1).length, 1)
  assert.throws(() => advanceBracket(state, 3, []))
})
test('reject malformed draws, eliminated entrants, out of order pairs and inconsistent seeds', () => {
  const ids = ['a', 'b', 'c', 'd'],
    cup = drawBracket(ids, 22)
  const [a, b, c, d] = cup.rows[0]
  for (const seed of [Infinity, -1, 2 ** 32, 1.3]) assert.throws(() => drawBracket(ids, seed))
  for (const v of [null, {}, [], [''], ['a', 'a'], ['a', 'b', 'c'], [1, 2], new Array(4)])
    assert.throws(() => drawBracket(v, 0))
  for (const v of [null, {}, { seed: 0, rows: [] }, { ...cup, rows: [...cup.rows, [a, d], [c]] }])
    assert(!isBracket(v))
  assert(!isBracket(cup, ids.slice(0, 2)))
  assert(!isBracket(cup, ids.slice().reverse()))
  assert(isBracket(cup, ids))
  for (const winners of [[a, b], [c, a], [b, c, d], [d], []])
    assert.throws(() => advanceBracket(cup, 0, winners))
})
