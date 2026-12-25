import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import { runInContext } from 'node:vm'
import { JSDOM } from 'jsdom'
import { createGame } from '../dist/index.js'
import * as packs from '../dist/locales.js'

const make = (i18n, id = 'sample', storage) =>
  createGame({ id, name: 'Sample', viewport: false, storage, i18n })

test('all language packs have the same shared keys and placeholders', () => {
  const keys = Object.keys(packs.en).sort()
  const tokens = (s) => (s.match(/\{\w+\}/g) ?? []).sort()
  assert.deepEqual(Object.keys(packs).sort(), [
    'ar',
    'de',
    'en',
    'es',
    'fr',
    'he',
    'it',
    'ja',
    'ko',
    'pt',
    'ru',
    'zh',
  ])
  for (const [tag, pack] of Object.entries(packs)) {
    assert.ok(Object.isFrozen(pack))
    assert.deepEqual(Object.keys(pack).sort(), keys)
    const { i18n } = make({ locale: tag, messages: { [tag]: pack } })
    assert.equal(i18n.dir, ['he', 'ar'].includes(tag) ? 'rtl' : 'ltr')
    for (const key of keys) {
      assert.ok(pack[key].trim(), tag + ' ' + key)
      assert.deepEqual(tokens(pack[key]), tokens(packs.en[key]))
      assert.equal(i18n.t(key), pack[key])
    }
  }
})

test('a game can add languages and override labels without changing another game', () => {
  const a = make({
    locale: 'he-IL',
    messages: { he: { ...packs.he, play: 'קדימה', goal: 'מטרה' }, it: { play: 'Gioca' } },
  })
  const b = make({ locale: 'he', messages: { he: packs.he } }, 'other')
  assert.deepEqual(a.i18n.locales, ['en', 'he', 'it'])
  assert.equal(a.i18n.locale, 'he')
  assert.equal(a.i18n.t('play'), 'קדימה')
  assert.equal(a.i18n.t('goal'), 'מטרה')
  assert.equal(a.i18n.t('pause'), packs.he.pause)
  assert.equal(a.i18n.setLocale('IT-it'), true)
  assert.equal(a.i18n.t('play'), 'Gioca')
  assert.equal(a.i18n.t('pause'), 'Pause')
  assert.equal(b.i18n.locale, 'he')
  assert.equal(b.i18n.t('play'), packs.he.play)
  assert.equal(b.i18n.t('goal'), 'goal')
  assert.equal(make().i18n.t('play'), 'Play')
})

test('regional, parent, fallback and English lookups preserve blank translations and unknown keys', () => {
  const { i18n } = make({
    locale: 'fr-CA',
    fallback: 'es',
    messages: {
      'fr-ca': { play: 'Jouer ici' },
      fr: { pause: 'Pause FR', mute: '' },
      es: { help: 'Ayuda' },
    },
  })
  assert.equal(i18n.locale, 'fr-CA')
  assert.equal(i18n.t('play'), 'Jouer ici')
  assert.equal(i18n.t('pause'), 'Pause FR')
  assert.equal(i18n.t('mute'), '')
  assert.equal(i18n.t('help'), 'Ayuda')
  assert.equal(i18n.t('settings'), 'Settings')
  for (const key of ['constructor', '__proto__', 'toString', 'untranslated'])
    assert.equal(i18n.t(key), key)
  for (const tag of ['', 'not valid', 'zz', null, {}]) assert.equal(i18n.setLocale(tag), false)
  assert.equal(i18n.locale, 'fr-CA')
  assert.throws(() => make({ messages: { 'not valid': {} } }), /language tag/)
})

test('named values are literal, numbers follow the active locale, plural rules follow the translated message', () => {
  const { i18n } = make({
    messages: {
      en: {
        scoreLine: '{name} got {count} · {name}',
        wins: { one: 'one win', other: '{count} wins' },
      },
      ar: {
        stars: { zero: 'zero', one: 'one', two: 'two', few: 'few', many: 'many', other: 'other' },
      },
    },
  })
  assert.equal(
    i18n.t('scoreLine', { name: '$&<b> {count}', count: 1200 }),
    '$&<b> {count} got 1,200 · $&<b> {count}',
  )
  assert.equal(i18n.t('wins', { count: 1 }), 'one win')
  assert.equal(i18n.t('wins'), '{count} wins')
  i18n.setLocale('ar')
  for (const [n, category] of [
    [0, 'zero'],
    [1, 'one'],
    [2, 'two'],
    [3, 'few'],
    [17, 'many'],
    [100, 'other'],
  ])
    assert.equal(i18n.t('stars', { count: n }), category)
  assert.equal(i18n.t('wins', { count: 2 }), new Intl.NumberFormat('ar').format(2) + ' wins')
  assert.equal(i18n.t('wins', { count: 1 }), 'one win')
})

test('language subscriptions run only for changes and can detach', () => {
  const { i18n } = make({ messages: { he: packs.he, 'ar-Latn': {} } })
  const seen = []
  const unsubscribe = i18n.subscribe(() => seen.push([i18n.locale, i18n.dir]))
  i18n.setLocale('he')
  i18n.setLocale('he-IL')
  i18n.setLocale('de')
  i18n.setLocale('ar-Latn')
  unsubscribe()
  i18n.setLocale('en')
  assert.deepEqual(seen, [
    ['he', 'rtl'],
    ['ar-Latn', 'ltr'],
  ])
})

test('the classic browser scripts restore valid explicit choices only within the game', (t) => {
  const dom = new JSDOM('<main></main>', {
    url: 'https://example.test/',
    runScripts: 'outside-only',
  })
  t.after(() => dom.window.close())
  const w = dom.window
  Object.defineProperty(w.navigator, 'languages', { value: ['bad tag', 'it-IT', 'es-MX'] })
  for (const script of ['index', 'locales'])
    runInContext(readFileSync('dist/' + script + '.global.js', 'utf8'), dom.getInternalVMContext())
  const { he, es } = w.WebGamesLocales
  const open = (id, persist = true) => {
    const game = w.WebGamesSDK.createGame({
      id,
      name: 'Demo',
      viewport: false,
      i18n: { locale: 'auto', messages: { he, es }, persist },
    })
    assert.equal(game.i18n.locale, 'en')
    game.init()
    return game
  }
  const first = open('alpha')
  assert.equal(first.i18n.locale, 'es')
  assert.equal(w.localStorage.length, 0)
  first.i18n.setLocale('he')
  first.destroy()
  assert.equal(w.localStorage.length, 1)
  assert.equal(open('alpha').i18n.locale, 'he')
  assert.equal(open('beta').i18n.locale, 'es')
  const transient = open('alpha', false)
  assert.equal(transient.i18n.locale, 'es')
  transient.i18n.setLocale('en')
  assert.equal(open('alpha').i18n.locale, 'he')
  w.localStorage.setItem('alpha:sdk.locale', JSON.stringify({ version: 1, data: 'de' }))
  assert.equal(open('alpha').i18n.locale, 'es')
  w.localStorage.setItem('alpha:sdk.locale', 'broken')
  assert.equal(open('alpha').i18n.locale, 'es')
})

test('switching works with a blocked storage backend', () => {
  const blocked = () => {
    throw Error('unavailable')
  }
  const { i18n } = make({ persist: true, messages: { ja: packs.ja } }, 'sample', {
    getItem: blocked,
    setItem: blocked,
    removeItem: blocked,
  })
  assert.ok(i18n.setLocale('ja'))
  assert.equal(i18n.t('play'), packs.ja.play)
})
