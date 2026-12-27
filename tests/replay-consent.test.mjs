import { test } from 'node:test'
import assert from 'node:assert/strict'
import { JSDOM } from 'jsdom'
import { privacyScript } from '../dist/privacy.js'
import { discoveryScript } from '../dist/discovery.js'
import { postHogBrowser } from '../dist/webprovider.js'
const replayNotice = 'https://example.org/privacy'
const origin = 'https://orbit.example'
const key = 'game.stats.orbit.v1'
const config = { id: 'orbit', origins: [origin], simple: true, countsByDefault: true, replayNotice }
const invitation = { name: 'Orbit', brand: 'Studio', replayNotice }
function page(prior) {
  const { window: w } = new JSDOM('<html lang="he"></html>', {
    url: origin + '/',
    runScripts: 'outside-only',
    pretendToBeVisual: true,
  })
  w.HTMLDialogElement.prototype.showModal = function () {
    this.open = true
  }
  if (prior) w.localStorage.setItem(key, JSON.stringify(prior))
  w.fetch = async () => ({})
  w.eval(privacyScript(config))
  w.eval(
    discoveryScript(
      { id: config.id, token: 'phc_' + 'example', url: origin + '/', invitation, posthogJs: true },
      true,
    ),
  )
  return w
}
test('legacy analytics does not authorize replay, settings require an explicit new grant', async () => {
  const w = page({ id: 'older', until: Date.now() + 60000 })
  try {
    w.gamePrivacy.open()
    await Promise.resolve()
    const d = w.document,
      box = d.querySelector('[data-game-stats]')
    assert.ok(box.checked)
    assert.match(d.querySelector('#rp-disclosure').textContent, /כבויה/)
    assert.equal(d.querySelector('#rp-policy').href, replayNotice)
    assert.equal(JSON.parse(w.localStorage.getItem(key)).replayNotice, undefined)
    box.click()
    assert.equal(w.localStorage.getItem(key), null)
    assert.match(d.querySelector('#rp-disclosure').textContent, /להקליט/)
    box.click()
    assert.equal(JSON.parse(w.localStorage.getItem(key)).replayNotice, replayNotice)
    w.gamePrivacy.change(false)
    assert.equal(w.localStorage.getItem(key), null)
  } finally {
    w.gamePrivacy.destroy()
    w.close()
  }
})
test('invitation includes recording and a safe policy link before the decision', () => {
  const w = page()
  try {
    for (let i = 0; i < 3; i++) w.dispatchEvent(new w.Event('game:start'))
    w.dispatchEvent(new w.Event('game:intermission'))
    const card = w.document.querySelector('[data-game-invitation]')
    assert.match(card.textContent, /להקליט/)
    assert.equal(card.querySelector('a').href, replayNotice)
    assert.equal(w.localStorage.getItem(key), null)
    card.querySelectorAll('button')[1].click()
    assert.equal(JSON.parse(w.localStorage.getItem(key)).replayNotice, replayNotice)
  } finally {
    w.gamePrivacy.destroy()
    w.close()
  }
  for (const bad of [
    'javascript:alert(1)',
    '//evil.example',
    'https://user@example.org/',
    'http://example.org',
  ]) {
    assert.throws(() => privacyScript({ ...config, replayNotice: bad }))
  }
})
test('only a current recording grant loads replay, masks fields and stops on abort', async () => {
  for (const [replay, search, on] of [
    [false, '', false],
    [true, '?room=private', false],
    [true, '', true],
  ]) {
    const controller = new AbortController()
    let stops = 0,
      settings,
      full
    const events = []
    const load = async (flag) => {
      full = flag
      return {
        default: {
          init(_, options) {
            settings = options
            return {
              sessionRecordingStarted: () => true,
              onSessionId(fn) {
                fn('native')
              },
              stopSessionRecording() {
                stops++
              },
              capture(event) {
                const data = settings.before_send({ event, properties: { $session_id: 'native' } })
                if (data) events.push(data)
              },
            }
          },
        },
      }
    }
    const original = globalThis.location
    globalThis.location = { search, hash: '' }
    try {
      const provider = postHogBrowser({ token: 'demo', host: origin }, load)
      const driver = provider({
        level: 'advanced',
        game: 'orbit',
        session: 'visit',
        visitor: 'player',
        returning: false,
        active: () => true,
        signal: controller.signal,
        replay,
      })
      await driver.capture({ name: '$pageview', properties: {} })
      assert.equal(full, on)
      assert.equal(settings.disable_session_recording, !on)
      assert.equal(
        events.some((e) => e.event === 'game_replay_consent'),
        on,
      )
      assert.equal(events.at(-1).properties.$session_id, on ? 'native' : 'visit')
      if (on) assert.ok(settings.session_recording.maskAllInputs)
      assert.equal(!!settings.before_send({ event: '$snapshot', properties: {} }), on)
      controller.abort()
      driver.dispose()
      assert.equal(stops, on ? 1 : 0)
      assert.equal(settings.before_send({ event: '$snapshot', properties: {} }), null)
    } finally {
      if (original === undefined) delete globalThis.location
      else globalThis.location = original
    }
  }
})
