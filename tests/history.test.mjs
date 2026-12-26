import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createMatchHistory, matchStats, filterMatches } from '../dist/history.js'
import { historyLabels, MatchHistoryPanel } from '../dist/matchview.js'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { JSDOM } from 'jsdom'

const match = (id, source = 'cpu', outcome = 'win', variant = 'quick', difficulty = 'easy') => ({
  id: String(id),
  played: id * 1000,
  source,
  outcome,
  variant,
  difficulty,
  duration: 63,
  moves: 2,
  replay: [1, id],
})
test('rates are computed per opponent, mode and difficulty, independent of ties and private results elsewhere', () => {
  const games = [
    match(6),
    match(2, 'public', 'loss'),
    match(1),
    match(5, 'cpu', 'draw'),
    match(4, 'cpu', 'loss', 'classic', 'hard'),
    match(3, 'private'),
  ]
  const filter = { source: 'cpu', variant: 'quick', difficulty: 'easy' }
  assert.deepEqual(matchStats(games, filter), {
    games: 3,
    wins: 2,
    losses: 0,
    draws: 1,
    best: 1,
    streak: 1,
    winRate: 2 / 3,
  })
  assert.equal(matchStats(games, { source: 'public' }).wins, 0)
  assert.equal(matchStats(games, { source: 'private' }).wins, 1)
  assert.equal(matchStats(games, { source: 'local' }).winRate, 0)
  assert.deepEqual(
    filterMatches(games, filter).map((x) => x.id),
    ['6', '5', '1'],
  )
  assert.equal(matchStats([match(3), match(2), match(1), match(4, 'cpu', 'loss')], filter).best, 3)
})
test('local round history survives reload and deduplicates repeated imports and simultaneous results', async (t) => {
  const { window } = new JSDOM('', { url: 'https://test.example' })
  globalThis.localStorage = window.localStorage
  t.after(() => {
    delete globalThis.localStorage
    window.close()
  })
  const a = createMatchHistory('x'),
    b = createMatchHistory('x')
  let updates = 0
  const stop = a.subscribe(() => updates++)
  await a.importMatches([match(1), match(1), match(2), match(0, 'bogus')])
  stop()
  await Promise.all([a.record({ ...match(3), winRate: 0 }), b.record(match(3))])
  await b.importMatches([match(1, 'public'), match(2)])
  const rows = await b.list()
  assert.equal(rows.length, 3)
  assert.equal(updates, 1)
  assert.ok(rows.every((r) => !('winRate' in r) && !('replay' in r) && r.source === 'cpu'))
  assert.deepEqual(await b.replay('2'), [1, 2])
  assert.equal((await createMatchHistory('y').list()).length, 0)
  assert.throws(() => createMatchHistory(''))
})
test('blocked persistence is explicit and retains a session copy', async () => {
  const h = createMatchHistory('blocked')
  await h.record(match(4))
  assert.equal(h.temporary, true)
  assert.deepEqual(await h.replay('4'), [1, 4])
})
test('the optional history view and its twelve language packs include all replay and stat labels', () => {
  for (const lang of 'en he ar de es fr it pt ja ko ru zh'.split(' ')) {
    const text = historyLabels(lang)
    for (const key of 'title cpu public private local all games wins losses draws rate streak best history empty replay back move previous next play pause older newer legacy mixed temporary unavailable timeout resign side mode level easy normal medium hard extreme expert quick classic off win loss draw'.split(
      ' ',
    )) {
      assert.ok(text(key) && text(key) !== key, lang + ' ' + key)
    }
  }
  assert.equal(historyLabels('he-IL')('win'), 'ניצחון')
  assert.match(
    renderToStaticMarkup(
      createElement(MatchHistoryPanel, {
        history: createMatchHistory('test'),
        local: true,
        renderBoard: () => null,
      }),
    ),
    /Win rate/,
  )
})
test('live filters, replay stepping, locale changes and return preserve the selected source', async (t) => {
  const { act } = await import('react')
  const { createRoot } = await import('react-dom/client')
  const { window } = new JSDOM('<main></main>', { url: 'https://example.test' })
  const doc = window.document
  for (const [k, v] of Object.entries({
    window,
    document: doc,
    localStorage: window.localStorage,
    IS_REACT_ACT_ENVIRONMENT: true,
  })) {
    const old = Object.getOwnPropertyDescriptor(globalThis, k)
    Object.defineProperty(globalThis, k, { value: v, configurable: true })
    t.after(() => {
      if (old) Object.defineProperty(globalThis, k, old)
      else delete globalThis[k]
    })
  }
  const h = createMatchHistory('integration')
  await h.importMatches([match(1), match(2, 'private', 'loss'), match(3, 'public')])
  const root = createRoot(doc.querySelector('main'))
  const get = (sel) => doc.querySelector(sel)
  const click = (sel) => act(async () => get(sel).click())
  try {
    await act(async () =>
      root.render(
        createElement(MatchHistoryPanel, {
          history: h,
          difficulties: ['easy', 'hard'],
          variants: ['quick', 'classic'],
          renderBoard: (a, i) => a.slice(0, i).join('-'),
        }),
      ),
    )
    assert.equal(get('.ml-ring').textContent, '100%')
    await act(async () => {
      get('select').value = 'hard'
      get('select').dispatchEvent(new window.Event('change', { bubbles: true }))
    })
    assert.ok(get('.ml-empty'))
    await click('.ml-tabs button:nth-child(3)')
    assert.equal(get('.ml-ring').textContent, '0%')
    await click('.ml-match')
    await click('.ml-controls button:last-child')
    assert.equal(get('.ml-frame').textContent, '1')
    for (const lang of 'ar de es fr he it ja ko pt ru zh en'.split(' ')) {
      await act(async () => {
        doc.documentElement.lang = lang
      })
      assert.equal(get('.ml-play').textContent, historyLabels(lang)('play'))
      assert.equal(get('.ml-frame').textContent, '1')
    }
    await click('.ml-controls button:last-child')
    assert.equal(get('.ml-frame').textContent, '1-2')
    await click('.ml-between button')
    assert.equal(get('[aria-pressed="true"]').textContent, 'Friends')
    await click('.ml-match')
    await act(async () =>
      root.render(
        createElement(MatchHistoryPanel, {
          history: h,
          friends: false,
          initial: 'private',
          legacy: { cpu: [4, 8], online: [5, 7], best: 2 },
          renderBoard: () => null,
        }),
      ),
    )
    assert.deepEqual(
      [...doc.querySelectorAll('.ml-tabs button')].map((i) => i.textContent),
      ['Computer', 'Online'],
    )
    assert.equal(get('[aria-pressed="true"]').textContent, 'Computer')
    assert.match(get('.ml-legacy').textContent, /4 \/ 8/)
    assert.doesNotMatch(get('.ml-legacy').textContent, /5 \/ 7|Online|friends/i)
    assert.equal(get('.ml-frame'), null)
    await click('.ml-tabs button:nth-child(2)')
    assert.equal(get('.ml-ring').textContent, '100%')
    assert.equal((await h.list()).length, 3)
  } finally {
    await act(async () => root.unmount())
    window.close()
  }
})
