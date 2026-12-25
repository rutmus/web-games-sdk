import assert from 'node:assert/strict'
import { test } from 'node:test'
import { setImmediate as tick } from 'node:timers/promises'
import { JSDOM } from 'jsdom'
import { readFileSync, mkdtempSync, rmSync, writeFileSync, existsSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { runInContext } from 'node:vm'
import * as packs from '../dist/locales.js'
import { controls } from '../dist/controls.js'
import { mountLanguages, languageNames, validateLabels } from '../dist/languages.js'
import { pageLanguage } from '../dist/i18n.js'

const markup =
  '<html lang="en"><body><span data-game-language></span><main><button title="Play"> Play </button><p>High scores</p><input value="Start" placeholder="Help"><span dir="auto">Start</span><span translate="no">Play</span><kbd data-language-ignore>Help</kbd><div id="extra"></div></main></body></html>'
function browser() {
  const dom = new JSDOM(markup, { url: 'https://example.org/', runScripts: 'outside-only' })
  const w = dom.window
  Object.defineProperty(w.navigator, 'languages', {
    configurable: true,
    value: ['xx', 'he-IL', 'en'],
  })
  for (const [key, value] of Object.entries({
    window: w,
    document: w.document,
    navigator: w.navigator,
    localStorage: w.localStorage,
    MutationObserver: w.MutationObserver,
  }))
    Object.defineProperty(globalThis, key, { configurable: true, value })
  return dom
}
test('all controls cover the 12 packs', () => {
  validateLabels(controls)
  for (const table of Object.values(controls))
    assert.deepEqual(
      Object.keys(table).sort(),
      Object.keys(languageNames)
        .filter((k) => k !== 'en')
        .sort(),
    )
  for (const labels of [null, [], { Play: [] }, { Play: { xx: 'X' } }, { Play: { it: '' } }])
    assert.throws(() => validateLabels(labels))
})
test('native picker, RTL, dynamic controls, protected content, persisted choice, automatic mode, cleanup', async () => {
  const { window: w } = browser()
  w.localStorage.setItem('game:run', 'untouched')
  const api = mountLanguages({ id: 'game' })
  assert.throws(() => mountLanguages({ id: 'other' }))
  assert.equal(pageLanguage(), api.i18n)
  const doc = w.document
  const $ = (s) => doc.querySelector(s)
  const select = $('select')
  assert.equal(select.options.length, 13)
  assert.equal(select.value, '')
  assert.equal(doc.documentElement.dir, 'rtl')
  assert.equal($('button').textContent.trim(), packs.he.play)
  assert.equal($('button').title, packs.he.play)
  assert.equal($('input').placeholder, packs.he.help)
  assert.equal($('input').value, 'Start')
  assert.equal($('span[dir="auto"]').textContent, 'Start')
  assert.equal($('[translate=no]').textContent, 'Play')
  assert.equal($('kbd').textContent, 'Help')
  assert.equal(localStorage.length, 1)
  const original = $('button')
  for (const lang of Object.keys(languageNames)) {
    select.value = lang
    select.dispatchEvent(new w.Event('change'))
    assert.equal(doc.documentElement.lang, lang)
    assert.equal(doc.documentElement.dir, ['ar', 'he'].includes(lang) ? 'rtl' : 'ltr')
    assert.equal($('button'), original)
    assert.equal(original.textContent.trim(), packs[lang].play)
    assert.equal($('p').textContent, lang === 'en' ? 'High scores' : controls['High scores'][lang])
    await tick()
  }
  assert.equal(api.choose('not-a-language'), false)
  api.choose('ja')
  $('#extra').textContent = 'Start'
  original.title = 'Help'
  original.firstChild.data = 'Resume'
  await tick()
  assert.equal($('#extra').textContent, packs.ja.start)
  assert.equal(original.title, packs.ja.help)
  assert.equal(original.textContent, packs.ja.resume)
  api.destroy()
  api.destroy()
  assert.equal(original.textContent, 'Resume')
  assert.equal(original.title, 'Help')
  assert.equal($('select'), null)
  assert.equal(doc.documentElement.hasAttribute('dir'), false)
  const again = mountLanguages({ id: 'game' })
  assert.equal(again.i18n.locale, 'ja')
  again.followBrowser()
  assert.equal(again.i18n.locale, 'he')
  assert.equal(localStorage.getItem('game:sdk.locale'), null)
  assert.equal(localStorage.getItem('game:run'), 'untouched')
  Object.defineProperty(navigator, 'languages', { value: ['pt-BR'] })
  w.dispatchEvent(new w.Event('languagechange'))
  assert.equal(again.i18n.locale, 'pt')
  again.destroy()
  w.close()
})
test('React hydration, isolated translation scope, remount and blocked storage', async () => {
  const { window: w } = browser()
  const broken = () => {
    throw new Error('blocked')
  }
  const api = mountLanguages({
    id: 'demo',
    hydrate: true,
    scope: 'main',
    labels: { Play: { he: '<b>משחק</b>' } },
    storage: { getItem: broken, setItem: broken, removeItem: broken },
  })
  const button = document.querySelector('button')
  assert.equal(button.textContent.trim(), 'Play')
  document.dispatchEvent(new w.Event('game:hydrated'))
  assert.equal(button.textContent.trim(), '<b>משחק</b>')
  assert.equal(button.children.length, 0)
  api.choose('en')
  const aside = document.createElement('aside')
  aside.innerHTML = '<span data-game-language></span><b>Pause</b>'
  document.body.append(aside)
  await tick()
  assert.equal(aside.querySelector('select').options.length, 13)
  api.followBrowser()
  assert.equal(aside.querySelector('b').textContent, 'Pause')
  assert.equal(button.textContent.trim(), '<b>משחק</b>')
  api.destroy()
  w.close()
})
test('CLI emits opt-in language bundle, checks hashes, leaves default games alone', () => {
  const tmp = mkdtempSync(join(tmpdir(), 'sdk-locale-'))
  const dom = browser()
  try {
    const file = join(tmp, 'demo.json'),
      output = join(tmp, 'www')
    const bundle = join(output, 'game-language.js')
    const build = (...args) =>
      execFileSync(process.execPath, ['scripts/cli.mjs', file, output, ...args], { stdio: 'pipe' })
    const config = { id: 'demo', name: 'Game', icon: '/i.png', icon512: '/big.png', seo: false }
    writeFileSync(file, JSON.stringify(config))
    build()
    assert.equal(existsSync(bundle), false)
    writeFileSync(
      file,
      JSON.stringify({
        ...config,
        languages: { labels: { Play: { he: 'שחקו' } }, popup: { className: 'themed' } },
      }),
    )
    build()
    build('--check')
    const button = dom.window.document.createElement('button')
    button.dataset.gameLanguageTrigger = ''
    dom.window.document.body.append(button)
    runInContext(readFileSync(bundle, 'utf8'), dom.getInternalVMContext())
    assert.equal(button.getAttribute('aria-haspopup'), 'dialog')
    assert.equal(dom.window.document.querySelectorAll('dialog.themed img').length, 12)
    assert.equal(dom.window.document.querySelector('button').textContent.trim(), 'שחקו')
    writeFileSync(bundle, 'tampered')
    assert.throws(() => build('--check'))
    for (const popup of [null, true, { className: 1 }, { flag: 'untrusted' }, { parent: 'main' }]) {
      writeFileSync(file, JSON.stringify({ ...config, languages: { popup } }))
      assert.throws(() => build(), /Invalid language popup/)
    }
    writeFileSync(file, JSON.stringify({ ...config, languages: { bad: true } }))
    assert.throws(() => build())
  } finally {
    dom.window.close()
    rmSync(tmp, { recursive: true, force: true })
  }
})

test('a game catalog localizes live counters and keeps untranslated identifiers intact', async () => {
  const { window: w } = browser()
  const dir = w.document.querySelector('main')
  dir.innerHTML =
    '<button title="Buy">Buy</button><b>3 pieces!</b><span>Galaxy staff · 15 coins</span><i>Unknown name</i><u data-player-name>Buy</u><em translate="no">Buy</em><input value="Buy" placeholder="Buy"><select><option value="b">Buy</option><option>Buy</option></select>'
  const ready = [],
    paths = []
  w.document.addEventListener('game:catalog-ready', (e) => ready.push(e.detail.lang))
  w.fetch = async (path, options) => {
    assert.equal(options.credentials, 'omit')
    assert.equal(options.redirect, 'error')
    paths.push(path)
    return {
      ok: true,
      json: async () => ({
        compose: true,
        labels: { Buy: 'קנייה', 'Galaxy staff': 'מטה הגלקסיה', coins: 'מטבעות' },
        templates: { '{0} pieces!': '{0} שברים!' },
      }),
    }
  }
  const a = mountLanguages({ id: 'game', catalog: '/locales/{lang}.json' })
  await tick()
  assert.deepEqual(paths, ['/locales/he.json'])
  assert.equal(dir.querySelector('b').textContent, '3 שברים!')
  assert.equal(dir.querySelector('button').title, 'קנייה')
  assert.equal(dir.querySelector('span').textContent, 'מטה הגלקסיה · 15 מטבעות')
  assert.equal(dir.querySelector('u').textContent, 'Buy')
  assert.equal(dir.querySelector('em').textContent, 'Buy')
  assert.deepEqual(
    [...dir.querySelectorAll('option')].map((x) => [x.textContent, x.value]),
    [
      ['קנייה', 'b'],
      ['Buy', 'Buy'],
    ],
  )
  assert.equal(dir.querySelector('input').value, 'Buy')
  assert.equal(dir.querySelector('input').placeholder, 'קנייה')
  assert.equal(dir.querySelector('i').textContent, 'Unknown name')
  dir.querySelector('b').textContent = '12 pieces!'
  await tick()
  assert.equal(dir.querySelector('b').textContent, '12 שברים!')
  assert.equal(a.text('Buy'), 'קנייה')
  a.choose('en')
  assert.equal(dir.querySelector('b').textContent, '12 pieces!')
  assert.equal(dir.querySelector('input').placeholder, 'Buy')
  a.choose('he')
  assert.equal(paths.length, 1)
  assert.deepEqual(ready, ['he', 'en', 'he'])
  a.destroy()
  assert.equal(dir.querySelector('span').textContent, 'Galaxy staff · 15 coins')
  w.close()
})
test('failed or stale catalogs cannot replace the current language or write HTML', async () => {
  const { window: w } = browser()
  let finish
  const errors = []
  w.document.addEventListener('game:catalog-error', (e) => errors.push(e.detail.lang))
  w.fetch = (path) =>
    path.includes('/he.') ? new Promise((r) => (finish = r)) : Promise.resolve({ ok: false })
  const a = mountLanguages({ id: 'race', catalog: '/i18n/{lang}.json' })
  a.choose('ja')
  finish({ ok: true, json: async () => ({ labels: { Play: '<i>שחק</i>' } }) })
  await tick()
  assert.deepEqual(errors, ['ja'])
  assert.equal(a.text('Play'), packs.ja.play)
  a.choose('he')
  assert.equal(w.document.querySelector('button').textContent.trim(), '<i>שחק</i>')
  assert.equal(w.document.querySelector('button i'), null)
  a.destroy()
  w.close()
})
test('catalog paths, placeholders and composed messages are bounded and opt-in', async () => {
  const { validateCatalogPath, compileCatalog } = await import('../dist/languages.js')
  for (const path of [
    'https://other.test/{lang}.json',
    '//bad/{lang}.json',
    '/{lang}/../x.json',
    '/text.json',
    false,
  ])
    assert.throws(() => validateCatalogPath(path))
  assert.throws(() =>
    compileCatalog({ labels: {}, templates: { 'level {0}': 'level' } }, new Map()),
  )
  assert.throws(() => compileCatalog({ labels: {}, templates: { '{1}{0}': '{1}{0}' } }, new Map()))
  assert.throws(() => compileCatalog({ labels: { oops: 0 } }, new Map()))
  const f = compileCatalog(
    { labels: { Buy: 'Kaufen' }, templates: { '{0} of {1}': '{1} / {0}' } },
    new Map(),
  )
  assert.equal(f('3 of 20'), '20 / 3')
  assert.equal(f('buy 8'), undefined)
})
