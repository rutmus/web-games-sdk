import { test } from 'node:test'
import assert from 'node:assert/strict'
import { JSDOM } from 'jsdom'
import { regionalPolicy, createReplayControl } from '../dist/analytics.js'
import { postHogBrowser } from '../dist/posthog.js'
import { privacyScript } from '../dist/privacy.js'
import { discoveryScript } from '../dist/discovery.js'

test('deployment country policy requires an explicit supported assignment', () => {
  const regions = { GB: 'basic', XX: 'standard', US: 'standard', CA: 'advanced' }
  assert.equal(regionalPolicy('GB', regions), 'basic')
  assert.equal(regionalPolicy('US', regions), 'standard')
  for (const value of ['XX', 'T1', 'CA', 'us', undefined, 'IE'])
    assert.equal(regionalPolicy(value, regions), 'off')
})
test('provider withdrawal closes pending work and independently stops replay', async () => {
  const ac = new AbortController()
  const scope = {
    game: 'orbit',
    signal: ac.signal,
    active: () => true,
    level: 'advanced',
    visitor: 'test',
    session: 'visit',
  }
  const calls = []
  let resolve
  const driver = postHogBrowser(
    { host: 'https://example.test', token: 'example' },
    () => new Promise((r) => (resolve = r)),
  )(scope)
  const event = driver.capture({ name: 'game_started', properties: {} })
  const recorder = { start: () => calls.push('start'), stop: () => calls.push('stop') }
  assert.equal(
    createReplayControl({ ...scope, level: 'standard' }, recorder).setConsent(true),
    false,
  )
  const control = createReplayControl(scope, recorder)
  assert.deepEqual(calls, [])
  control.setConsent(true)
  control.setConsent(true)
  ac.abort()
  resolve({
    default: {
      init() {
        calls.push('init')
      },
    },
  })
  await event
  assert.deepEqual(calls, ['start', 'stop'])
  assert.equal(control.setConsent(true), false)
})
test('regional default, no id until grant, one outcome, safe dimensions, revoke', async (t) => {
  const origin = 'https://orbit.example'
  for (const level of ['basic', 'off', 'standard', 'advanced']) {
    const w = new JSDOM('<body/>', {
      url: origin + '/?room=SECRET',
      runScripts: 'outside-only',
      pretendToBeVisual: true,
    }).window
    t.after(() => w.close())
    const posted = [],
      captured = []
    w.fetch = async (u, o) =>
      o.method === 'GET' ? Response.json({ level }) : posted.push(JSON.parse(o.body))
    w.load = async () => ({
      default: {
        init: (token, config) => ({
          capture: (event, properties) =>
            captured.push(
              config.before_send({
                event,
                properties: {
                  ...properties,
                  extra: 'SECRET',
                  distinct_id: '$posthog_cookieless',
                  $cookieless_mode: true,
                },
              }),
            ),
        }),
      },
    })
    const id = 'orbit'
    w.eval(
      privacyScript({
        id,
        origins: [origin],
        simple: true,
        outcomes: true,
        policyUrl: origin + '/policy',
        countsByDefault: true,
        countUrl: origin + '/count',
      }),
    )
    w.eval(
      discoveryScript(
        {
          id,
          url: origin,
          posthogJs: true,
          rounds: true,
          milestones: { names: ['level_cleared'], fields: { game_level: ['easy'] } },
          token: 'phc_' + 'example',
          invitation: { brand: 'Test', name: 'Orbit' },
        },
        true,
      ).replace(/import\([^)]*source\)/, 'window.load()'),
    )
    const emit = (event, result) =>
      w.dispatchEvent(new w.CustomEvent('game:' + event, { detail: { result } }))
    const tick = () => new Promise((r) => setImmediate(r))
    await tick()
    const milestone = () =>
      w.dispatchEvent(
        new w.CustomEvent('game:milestone', {
          detail: { name: 'level_cleared', game_level: 'easy', code: 'SECRET' },
        }),
      )
    milestone()
    await tick()
    assert.equal(w.localStorage.length, 0)
    assert.equal(captured.length, level === 'standard' ? 1 : 0)
    if (level === 'standard')
      assert.equal(captured[0].properties.distinct_id, '$posthog_cookieless')
    for (let i = 0; i < 3; i++) {
      emit('start')
      emit('intermission', 'SECRET')
      emit('intermission', 'loss')
    }
    assert.equal(posted.length, ['basic', 'standard'].includes(level) ? 6 : 0)
    w.document.querySelector('aside button:last-child').click()
    await tick()
    assert.ok(w.localStorage.getItem('game.stats.orbit.v1'))
    emit('start')
    emit('intermission', 'win')
    emit('intermission', 'draw')
    await tick()
    assert.equal(captured.at(-1).properties.result, 'win')
    milestone()
    await tick()
    assert.equal(captured.at(-1).event, 'level_cleared')
    assert.equal(captured.at(-1).properties.game_level, 'easy')
    assert.doesNotMatch(JSON.stringify({ posted, captured }), /SECRET/)
    const before = [posted.length, captured.length]
    w.gamePrivacy.change(false)
    milestone()
    emit('start')
    emit('intermission', 'win')
    await tick()
    assert.deepEqual([posted.length, captured.length], before)
  }
})
