import assert from 'node:assert/strict'
import { test } from 'node:test'
import { setImmediate as tick } from 'node:timers/promises'
import { JSDOM } from 'jsdom'
import { createGame } from '../dist/index.js'
import * as packs from '../dist/locales.js'
import { languageNames, languageName, languageFlags, languageFlagSrc } from '../dist/flags.js'
import { mountLanguagePopup, mountLanguages } from '../dist/languages.js'

const trigger = `<button class="deck" type="button" data-game-language-trigger>
  <i>⚓</i><img data-language-flag alt=""><span data-language-label></span><bdi data-language-name></bdi>
</button>`
const option = (tag) => '[data-language-option="' + tag + '"]'
function browser(t) {
  const { window: w } = new JSDOM('<main>' + trigger + '</main>', { url: 'https://example.test' })
  const old = new Map()
  for (const [key, value] of Object.entries({
    window: w,
    document: w.document,
    MutationObserver: w.MutationObserver,
    localStorage: w.localStorage,
    navigator: w.navigator,
  })) {
    old.set(key, Object.getOwnPropertyDescriptor(globalThis, key))
    Object.defineProperty(globalThis, key, { value, configurable: true })
  }
  Object.defineProperty(w.navigator, 'languages', { value: ['he-IL'], configurable: true })
  w.HTMLDialogElement.prototype.showModal = function () {
    this.open = true
  }
  w.HTMLDialogElement.prototype.close = function () {
    this.open = false
    this.dispatchEvent(new w.Event('close'))
  }
  t.after(() => {
    w.close()
    for (const [key, descriptor] of old) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor)
      else delete globalThis[key]
    }
  })
  return (s) => w.document.querySelector(s)
}

test('each language pack has a distinct local SVG, native name and regional fallback', () => {
  const codes = Object.keys(packs).sort()
  assert.deepEqual(Object.keys(languageFlags).sort(), codes)
  assert.deepEqual(Object.keys(languageNames).sort(), codes)
  assert.equal(new Set(Object.values(languageFlags)).size, 12)
  for (const tag of codes) {
    const svg = languageFlags[tag]
    const src = languageFlagSrc(tag)
    assert.equal(languageName(tag), languageNames[tag])
    assert.match(src, /^data:image\/svg\+xml,/)
    assert.equal(decodeURIComponent(src.split(',')[1]), svg)
    const dom = new JSDOM(svg, { contentType: 'image/svg+xml' })
    const root = dom.window.document.documentElement
    assert.equal(root.namespaceURI, 'http://www.w3.org/2000/svg')
    assert.equal(root.localName, 'svg')
    assert.ok(root.querySelector('path'))
    assert.doesNotMatch(svg, /<script|<image|<foreignObject|href|url\(|\son\w+=/i)
    dom.window.close()
  }
  assert.equal(languageFlagSrc('he-IL'), languageFlagSrc('he'))
  assert.equal(languageFlagSrc('zh-Hans-CN'), languageFlagSrc('zh'))
  for (const code of ['xx', 'constructor', 'bad tag', '__proto__'])
    assert.equal(languageFlagSrc(code), undefined)
  assert.equal(languageName('bad tag'), 'bad tag')
  assert.notEqual(languageName('es-MX'), languageName('es'))
})

test('game-owned trigger, configured packs, custom flags, safe labels and live modal state', (t) => {
  const $ = browser(t)
  const game = createGame({
    id: 'harbor',
    name: 'Harbor',
    viewport: false,
    storage: localStorage,
    i18n: {
      persist: true,
      messages: { he: packs.he, 'es-MX': { language: '<b>Idioma</b>' }, nl: {} },
    },
  })
  game.init()
  game.storage.save('stars', 23)
  const popup = mountLanguagePopup(game.i18n, {
    parent: $('main'),
    className: 'nautical',
    flag: (tag) => (tag === 'es-MX' ? '/icons/mx.svg' : languageFlagSrc(tag)),
  })
  const { dialog } = popup
  const button = $('.deck')
  const original = button.outerHTML
  const anchor = button.firstElementChild
  const unbind = popup.bind(button)
  assert.equal(popup.bind(button), unbind)
  assert.equal(dialog.parentElement, $('main'))
  assert.equal(dialog.className, 'nautical')
  assert.equal($('style, .deck[style]'), null)
  const close = $('[data-language-close]')
  assert.equal(close.getAttribute('aria-label'), 'Close')
  assert.equal(close.textContent, '')
  assert.equal(close.style.insetInlineEnd, 'var(--wg-language-close-end, 8px)')
  assert.equal(close.style.width, '44px')
  assert.equal(close.style.height, '44px')
  const icon = close.querySelector('svg[aria-hidden=true]')
  assert.ok(icon.querySelector('path'))
  assert.equal(dialog.querySelectorAll('[data-language-option]').length, 4)
  assert.equal($(option('nl') + ' img'), null)
  assert.equal($(option('es-MX') + ' img').getAttribute('src'), '/icons/mx.svg')
  assert.equal(button.getAttribute('aria-haspopup'), 'dialog')
  button.click()
  assert.ok(dialog.open)
  assert.equal(document.activeElement, $(option('en')))
  game.i18n.setLocale('he')
  assert.equal(dialog.dir, 'rtl')
  assert.equal(dialog.getAttribute('aria-label'), packs.he.language)
  assert.equal(close.getAttribute('aria-label'), packs.he.close)
  assert.equal(close.querySelector('svg'), icon)
  assert.equal(close.childElementCount, 1)
  close.click()
  assert.equal(document.activeElement, button)
  assert.equal(game.i18n.locale, 'he')
  button.click()
  assert.equal($('[aria-pressed=true]'), $(option('he')))
  assert.equal($(option('he') + ' bdi').lang, 'he')
  assert.equal($('.deck img').src, languageFlagSrc('he'))
  assert.equal($('.deck bdi').textContent, languageNames.he)
  $(option('es-MX')).click()
  assert.equal(dialog.open, false)
  assert.equal(document.activeElement, button)
  assert.equal(game.i18n.locale, 'es-MX')
  assert.equal($('.deck span').textContent, '<b>Idioma</b>')
  assert.equal($('b'), null)
  assert.equal(button.firstElementChild, anchor)
  assert.equal(game.storage.load('stars', 0), 23)
  assert.equal(game.storage.load('sdk.locale', null), 'es-MX')
  unbind()
  assert.equal(button.outerHTML, original)
  assert.equal(button.hasAttribute('aria-haspopup'), false)
  button.click()
  assert.equal(dialog.open, false)
  popup.open(button)
  popup.destroy()
  popup.destroy()
  popup.open()
  assert.equal(dialog.open, false)
  assert.equal($('dialog'), null)
  game.destroy()
})

test('page triggers share one dialog with native select, automatic mode, hydration and teardown', async (t) => {
  const $ = browser(t)
  document.body.insertAdjacentHTML('beforeend', '<span data-game-language></span>')
  const page = mountLanguages({ id: 'test', hydrate: true, popup: { className: 'board' } })
  const button = $('.deck')
  button.click()
  assert.equal($('dialog'), null)
  document.dispatchEvent(new window.Event('game:hydrated'))
  const dialog = $('dialog.board')
  assert.equal(page.automatic, true)
  assert.equal(dialog.open, false)
  button.click()
  assert.equal(document.activeElement, $(option('auto')))
  assert.match($(option('auto')).textContent, /אוטומטי/)
  assert.equal($('select').value, '')
  // Choosing the same language changes the mode without firing an i18n change.
  $(option('he')).click()
  assert.equal(page.automatic, false)
  assert.equal($('select').value, 'he')
  assert.equal($('[aria-pressed=true]'), $(option('he')))
  assert.ok(localStorage.getItem('test:sdk.locale'))
  page.openPopup(button)
  $(option('auto')).click()
  assert.equal(page.automatic, true)
  assert.equal($('[aria-pressed=true]'), $(option('auto')))
  assert.equal(localStorage.getItem('test:sdk.locale'), null)
  document.body.insertAdjacentHTML('beforeend', '<aside>' + trigger + '</aside>')
  await tick()
  const second = $('aside button')
  for (const code of Object.keys(languageNames)) {
    second.click()
    $(option(code)).click()
    assert.equal(page.i18n.locale, code)
    assert.equal(dialog.lang, code)
    assert.equal(dialog.dir, ['he', 'ar'].includes(code) ? 'rtl' : 'ltr')
    assert.equal($('select').value, code)
    assert.equal($('aside bdi').textContent, languageNames[code])
    assert.equal($('main img').src, languageFlagSrc(code))
    assert.equal(document.activeElement, second)
    assert.equal($('[data-language-title]').textContent, packs[code].language)
    assert.equal($('dialog [data-language-check]:not([hidden])').parentElement, $(option(code)))
    await tick()
  }
  assert.equal(document.querySelectorAll('dialog').length, 1)
  assert.equal(document.querySelectorAll('dialog img[alt=""]').length, 12)
  second.remove()
  await tick()
  second.click()
  assert.equal(dialog.open, false)
  page.choose('en')
  document.body.append(second)
  await tick()
  second.click()
  assert.equal(dialog.open, true)
  page.followBrowser()
  assert.equal($('[aria-pressed=true]'), $(option('auto')))
  page.closePopup()
  assert.equal(document.activeElement, second)
  page.destroy()
  button.click()
  page.openPopup()
  assert.equal($('dialog'), null)
  assert.equal(button.getAttribute('aria-label'), null)
})

test('flags can be omitted and a custom accessible name survives binding', (t) => {
  const $ = browser(t)
  const button = $('.deck')
  button.setAttribute('aria-label', 'Change deck language')
  const page = mountLanguages({ id: 'deck', popup: { flag: false } })
  assert.equal($('dialog img'), null)
  assert.equal($('.deck img').hidden, true)
  button.click()
  $('[data-language-close]').click()
  assert.equal(document.activeElement, button)
  assert.equal(localStorage.length, 0)
  page.destroy()
  assert.equal(button.getAttribute('aria-label'), 'Change deck language')
})
