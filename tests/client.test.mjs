import { en, he } from '../dist/locales.js'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { JSDOM } from 'jsdom'
import { createElement as h } from 'react'
import { renderToString } from 'react-dom/server'
import { GameProvider, InstallButton, FeedbackButton, useGame } from '../dist/react.js'
import {
  createGame,
  createStorage,
  createMetrics,
  supportLink,
  guestId,
  createAudio,
} from '../dist/index.js'
import { mountDiscovery } from '../dist/discovery.js'
import { posthog, createSurvey } from '../dist/posthog.js'
import { setImmediate as tick } from 'node:timers/promises'

function browser(t, path = '/') {
  const dom = new JSDOM(
    '<!doctype html><button data-install-game>Install</button><button data-player-feedback="menu">Feedback</button>',
    { url: 'https://example.test' + path },
  )
  const w = dom.window
  const original = new Map()
  const expose = (key, value) => {
    original.set(key, Object.getOwnPropertyDescriptor(globalThis, key))
    Object.defineProperty(globalThis, key, { value, configurable: true })
  }
  for (const k of [
    'window',
    'document',
    'location',
    'history',
    'navigator',
    'Element',
    'AbortController',
    'HTMLInputElement',
    'localStorage',
    'innerWidth',
    'innerHeight',
  ])
    expose(k, w[k])
  expose('matchMedia', () => Object.assign(new w.EventTarget(), { matches: false }))
  w.HTMLDialogElement.prototype.showModal = function () {
    this.open = true
  }
  w.HTMLDialogElement.prototype.close = function () {
    this.open = false
  }
  Object.defineProperty(w.document, 'readyState', { value: 'complete' })
  w.requestAnimationFrame = (fn) => {
    w.frame = fn
    return 1
  }
  w.cancelAnimationFrame = () => {
    w.frame = undefined
  }
  t.after(() => {
    w.close()
    for (const [k, d] of original) {
      if (d) Object.defineProperty(globalThis, k, d)
      else delete globalThis[k]
    }
  })
  return w
}
const config = { id: 'demo', name: 'Sun & <b>Light</b>', install: { icon: '/star.png' } }
test('framework imports, construction and server-side rendering have zero browser dependencies', () => {
  const game = createGame(config)
  game.init()
  game.destroy()
  const html = renderToString(h(GameProvider, { config }, h(InstallButton), h(FeedbackButton)))
  assert.match(html, /Install game/)
  assert.match(html, /Feedback/)
})
test('lifecycle survives repeat mounts, zoom, mobile keyboards and cleanup', (t) => {
  const w = browser(t)
  const v = (w.visualViewport = Object.assign(new w.EventTarget(), {
    height: 843.9,
    offsetTop: 0,
    scale: 1,
  }))
  const style = document.documentElement.style
  const game = createGame(config)
  game.init()
  game.init()
  assert.equal(style.getPropertyValue('--game-height'), '843px')
  v.height = 345
  v.offsetTop = 46
  v.dispatchEvent(new w.Event('resize'))
  w.frame()
  assert.equal(style.getPropertyValue('--game-top'), '46px')
  v.scale = 2
  v.height = 33
  v.dispatchEvent(new w.Event('scroll'))
  w.frame()
  assert.equal(style.getPropertyValue('--game-height'), '345px')
  game.destroy()
  game.destroy()
  assert.equal(style.getPropertyValue('--game-height'), '')
  w.frame = null
  v.dispatchEvent(new w.Event('resize'))
  assert.equal(w.frame, null)
  game.init()
  game.destroy()
})
test('install deep link preserves invite and displays untrusted app names as text', async (t) => {
  browser(t, '/?install=1&room=ABC#x')
  const game = createGame(config)
  game.init()
  await Promise.resolve()
  const shadow = document.querySelector('body>div').shadowRoot
  assert.equal(shadow.querySelector('h2').textContent, 'Install ' + config.name)
  assert.equal(shadow.querySelector('h2 b'), null)
  assert.equal(location.search, '?room=ABC')
  assert.equal(location.hash, '#x')
  game.destroy()
  assert.equal(document.querySelector('body>div'), null)
})
test('one prompt per user action, even with two init calls', async (t) => {
  const w = browser(t)
  const game = createGame(config)
  game.init()
  game.init()
  let count = 0
  const prompt = Object.assign(new w.Event('beforeinstallprompt', { cancelable: true }), {
    prompt: async () => {
      count++
    },
    userChoice: Promise.resolve({ outcome: 'accepted' }),
  })
  w.dispatchEvent(prompt)
  assert.ok(prompt.defaultPrevented)
  document.querySelector('button').click()
  document.querySelector('button').click()
  await tick()
  assert.equal(count, 1)
  assert.ok(document.documentElement.classList.contains('game-installed'))
  game.destroy()
})
test('feedback keeps failed drafts and deduplicates retries, then resets on acknowledgement', async (t) => {
  const w = browser(t)
  const calls = []
  const game = createGame({
    ...config,
    feedback: {
      icon: '/star.png',
      submit: (i) => {
        calls.push(i)
        return calls.length === 1 ? 503 : 200
      },
    },
  })
  game.init()
  document.querySelector('[data-player-feedback]').click()
  const root = document.querySelector('.ph-block').shadowRoot
  const form = root.querySelector('form')
  const submit = async () => {
    form.dispatchEvent(new w.Event('submit', { cancelable: true }))
    await tick()
  }
  await submit()
  assert.equal(calls.length, 0)
  root.querySelector('textarea').value = '  Testing  '
  await submit()
  assert.equal(root.querySelector('#error').hidden, false)
  assert.equal(root.querySelector('textarea').value, '  Testing  ')
  await submit()
  assert.equal(calls[0].id, calls[1].id)
  assert.equal(calls[1].message, 'Testing')
  assert.equal('screen' in calls[1], false)
  assert.equal('installed' in calls[1], false)
  assert.equal(root.querySelector('#received').hidden, false)
  assert.equal(form.hidden, true)
  assert.equal(root.querySelector('textarea').value, '')
  game.destroy()
})
test('local saves migrate explicitly, reject newer and corrupt data, and survive offline storage errors', () => {
  const map = new Map()
  const storage = createStorage('game', {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => map.set(k, v),
    removeItem: (k) => map.delete(k),
  })
  assert.ok(storage.save('score', 123))
  assert.equal(
    storage.load('score', 0, 2, (v) => v + 1),
    124,
  )
  assert.equal(storage.load('score', 0), 123)
  assert.equal(storage.save('bad', undefined), false)
  assert.equal(guestId(storage), guestId(storage))
  storage.save('score', 200, 3)
  assert.equal(storage.load('score', 0), 0)
  map.set('game:score', 'not json')
  assert.equal(storage.load('score', 9), 9)
  assert.ok(storage.remove('score'))
  assert.equal(createStorage('local').save('a', true), false)
  assert.equal(createStorage('local').load('a', 42), 42)
})
test('navigation preserves existing query strings and rejects script URLs', () => {
  assert.equal(
    supportLink('https://example.org/help?lang=en', 'demo game'),
    'https://example.org/help?lang=en&from=demo+game',
  )
  assert.throws(() => supportLink('javascript:void(0)', 'game'))
})
test('metrics require consent, respect privacy signals, and rotate identity on revocation', async (t) => {
  const w = browser(t)
  const calls = []
  const metrics = createMetrics(
    posthog({ host: 'https://metrics.test', token: 'demo' }, async (u, o) => {
      calls.push({ u, ...o, ...JSON.parse(o.body) })
      return Response.json({})
    }),
  )
  assert.equal(await metrics.track('hello'), false)
  metrics.consent(true)
  await metrics.track('start')
  await metrics.track('end')
  assert.equal(calls[0].distinct_id, calls[1].distinct_id)
  assert.equal(calls[0].credentials, 'omit')
  assert.equal(calls[0].referrerPolicy, 'no-referrer')
  metrics.consent(false)
  metrics.consent(true)
  await metrics.track('again')
  assert.notEqual(calls[0].distinct_id, calls[2].distinct_id)
  w.navigator.globalPrivacyControl = true
  assert.equal(await metrics.track('ignore'), false)
  w.navigator.globalPrivacyControl = false
  w.navigator.doNotTrack = '1'
  assert.equal(await metrics.track('ignore'), false)
  assert.equal(calls.length, 3)
})
test('survey handler checks origin, size, category, shape and response acknowledgement', async () => {
  const survey = createSurvey(
    {
      id: 'survey',
      name: 'Ideas',
      site: 'demo',
      project: 'demo',
      game: 'Example',
      questions: [{ id: 'a' }, { id: 'b' }],
    },
    ['https://demo.test'],
  )
  const input = {
    type: 'Feedback',
    message: '  hello ',
    context: 'menu',
    id: crypto.randomUUID(),
    secret: 'never disclose',
  }
  const payload = survey.feedbackEvent(input, 'public')
  assert.equal(payload.properties.$survey_response_b, 'hello')
  assert.equal(survey.feedbackEvent({ ...input, type: 'Bug report' }, 'public'), null)
  const report = survey.feedbackEvent(
    { ...input, type: 'Bug report', screen: 'portrait', installed: false },
    'public',
  )
  assert.equal(report.properties.screen_orientation, 'portrait')
  assert.ok(!JSON.stringify(payload).includes('never disclose'))
  assert.equal(survey.feedbackEvent({ ...input, context: '?token=x' }, 'key'), null)
  assert.equal(survey.feedbackEvent({ ...input, type: 'bogus' }, 'key'), null)
  const config = { token: 'public', host: 'https://events.test' }
  const req = (body, origin = 'https://demo.test') =>
    new Request('https://demo.test/feedback', {
      method: 'POST',
      headers: { origin, 'content-type': 'application/json' },
      body,
    })
  assert.equal((await survey.receive(req('{}', 'https://outside.test'), config)).status, 403)
  assert.equal((await survey.receive(req('a'.repeat(16385)), config)).status, 413)
  assert.equal(
    (
      await survey.receive(req(JSON.stringify(input)), config, async () =>
        Response.json({ status: 'Ok' }),
      )
    ).status,
    200,
  )
  assert.equal(await survey.deliver(input, config, async () => Response.json({})), 502)
})
test('audio is lazy and fails closed without a browser audio API', async () => {
  const audio = createAudio()
  assert.equal(await audio.unlock(), false)
  assert.equal(audio.play({}), undefined)
  await audio.destroy()
})

test('discovery module respects opt-in, cleans up listeners and restores a saved choice', (t) => {
  const w = browser(t)
  const config = { id: 'demo', url: w.location.origin, token: 'phc_' + 'example' }
  const events = []
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    events.push(JSON.parse(init.body).event)
    return Response.json({})
  })
  const box = document.createElement('input')
  box.type = 'checkbox'
  box.dataset.gameStats = ''
  document.body.append(box)
  const stop = mountDiscovery(config)
  assert.equal(events.length, 0)
  box.click()
  w.dispatchEvent(new w.Event('game:start'))
  w.dispatchEvent(new w.Event('game:start'))
  assert.deepEqual(events, ['$pageview', 'game_started'])
  stop()
  box.click()
  assert.equal(box.checked, false)
  const again = mountDiscovery(config)
  assert.equal(box.checked, true)
  assert.deepEqual(events, ['$pageview', 'game_started', '$pageview'])
  box.click()
  w.dispatchEvent(new w.Event('game:start'))
  assert.equal(events.length, 3)
  assert.equal(w.localStorage.length, 0)
  again()
})

test('localized dialogs update in place and keep drafts, report fields and IDs stable', async (t) => {
  const w = browser(t)
  const calls = []
  const game = createGame({
    ...config,
    feedback: {
      icon: '/star.png',
      submit: (input) => {
        calls.push(input)
        return calls.length === 1 ? 429 : 200
      },
    },
    i18n: {
      messages: { he: { ...he, installTitle: '<i>{name}</i>', sendFeedback: '<u>משוב</u>' } },
    },
  })
  game.init()
  await game.install.prompt()
  const installer = document.querySelector('body>div').shadowRoot
  game.i18n.setLocale('he')
  assert.equal(installer.querySelector('dialog').dir, 'rtl')
  assert.equal(installer.querySelector('h2').textContent, '<i>' + config.name + '</i>')
  assert.equal(installer.querySelector('h2 i'), null)
  assert.equal(installer.querySelector('button').textContent, he.gotIt)
  installer.querySelector('dialog').close()

  game.feedback.open('pause', true)
  const root = document.querySelector('.ph-block').shadowRoot
  const $ = (s) => root.querySelector(s)
  assert.equal($('dialog').lang, 'he')
  assert.equal($('dialog').dir, 'rtl')
  assert.equal($('#title').textContent, '<u>משוב</u>')
  assert.equal($('#title u'), null)
  assert.equal($('#timer').textContent, he.gameTimers)
  $('input[value="Bug report"]').click()
  $('textarea').value = 'sample'
  const submit = async () => {
    $('form').dispatchEvent(new w.Event('submit', { cancelable: true }))
    await tick()
  }
  await submit()
  assert.equal($('#error').textContent, he.tryLater)
  game.i18n.setLocale('en')
  assert.equal($('dialog').dir, 'ltr')
  assert.equal($('#send').textContent, 'Send report')
  assert.equal($('#error').textContent, en.tryLater)
  assert.equal($('textarea').value, 'sample')
  await submit()
  assert.equal(calls[0].type, 'Bug report')
  assert.equal(calls[0].id, calls[1].id)
  assert.equal($('#title').textContent, 'Message sent')
  game.i18n.setLocale('he')
  assert.equal($('#title').textContent, he.messageSent)
  game.destroy()
  game.i18n.setLocale('en')
  assert.equal($('#title').textContent, he.messageSent)
  assert.equal(installer.querySelector('dialog').dir, 'rtl')
})

test('auto locale reads browser preferences at init and explicit choices take priority', (t) => {
  const w = browser(t)
  Object.defineProperty(w.navigator, 'languages', { value: ['de-DE', 'he-IL'] })
  const options = {
    ...config,
    viewport: false,
    i18n: { locale: 'auto', messages: { he }, persist: true },
  }
  const first = createGame(options)
  assert.equal(first.i18n.locale, 'en')
  first.init()
  assert.equal(first.i18n.locale, 'he')
  assert.equal(w.localStorage.length, 0)
  first.i18n.setLocale('en')
  first.destroy()
  const restored = createGame(options)
  restored.init()
  assert.equal(restored.i18n.locale, 'en')
  restored.destroy()
  w.localStorage.removeItem('demo:sdk.locale')
  const manual = createGame(options)
  manual.i18n.setLocale('en')
  manual.init()
  assert.equal(manual.i18n.locale, 'en')
  manual.destroy()
})
