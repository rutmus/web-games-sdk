import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { JSDOM } from 'jsdom'
import { aiReferral, discoveryScript } from '../dist/discovery.js'
import { gameProfile, applyGameProfile } from '../dist/geo.js'
import { gameSeo } from '../dist/seo.js'
const config = {
  id: 'orbit',
  name: 'Orbit & <Moon>',
  icon: '/i.png',
  icon512: '/ii.png',
  seo: {
    url: 'https://orbit.example/',
    description: 'Ready for orbit?',
    free: true,
    guide: 'https://shelf.example/orbit',
  },
  publisher: { name: 'Studio', url: 'https://shelf.example/about' },
  geo: { players: '1 player', questions: [{ q: 'How do I land?', a: 'Tap <Land> & brake.' }] },
}
test('readable answers and stable publisher identity, no unescaped markup', () => {
  const p = gameProfile(config)
  const dom = new JSDOM(p.html)
  assert.equal(
    dom.window.document.querySelector('.game-question p').textContent,
    'Tap <Land> & brake.',
  )
  assert.equal(dom.window.document.querySelector('h2').textContent, config.name)
  assert.equal(
    JSON.parse(gameSeo(config).json).publisher['@id'],
    'https://shelf.example/about#studio',
  )
  assert.equal(JSON.parse(gameSeo(config).json)['@id'], 'https://orbit.example/#game')
  assert.throws(() =>
    gameProfile({
      ...config,
      geo: { questions: [...config.geo.questions, ...config.geo.questions] },
    }),
  )
  assert.throws(() =>
    gameProfile({ ...config, publisher: { name: 'X', url: 'javascript:alert(1)' } }),
  )
  assert.throws(() => gameProfile({ ...config, geo: { questions: [{ q: 'Question?', a: ' ' }] } }))
  dom.window.close()
})
test('static CLI emits a profile inside the requested slot and is repeatable', (t) => {
  const d = mkdtempSync(join(tmpdir(), 'sdk-info-'))
  t.after(() => rmSync(d, { recursive: true, force: true }))
  const file = join(d, 'game.json')
  writeFileSync(file, JSON.stringify(config))
  writeFileSync(
    join(d, 'index.html'),
    '<html><head></head><body><main><!-- game-info --></main></body></html>',
  )
  const run = (...args) => execFileSync(process.execPath, ['scripts/cli.mjs', file, d, ...args])
  run()
  run('--check')
  run()
  const html = readFileSync(join(d, 'index.html'), 'utf8')
  assert.equal(html.split('game-info:start').length, 2)
  assert.match(html, /<main><!-- game-info:start -->/)
  assert.equal(html, applyGameProfile(html, gameProfile(config).html))
  assert.throws(() => applyGameProfile('<!-- game-info --><!-- game-info -->', 'bad'))
  assert.match(gameProfile({ ...config, geo: undefined }).html, /Ready for orbit/)
})
test('recognizes AI providers only on exact domains or allowlisted campaign tags', () => {
  for (const [domain, provider] of [
    ['www.chatgpt.com', 'chatgpt'],
    ['claude.ai', 'claude'],
    ['www.perplexity.ai', 'perplexity'],
    ['gemini.google.com', 'gemini'],
    ['copilot.microsoft.com', 'copilot'],
    ['grok.com', 'grok'],
  ]) {
    assert.deepEqual(aiReferral('https://' + domain + '/private', ''), {
      ai_source: provider,
      ai_signal: 'referrer',
    })
  }
  for (const value of [
    'https://example.org/chatgpt.com',
    'https://chatgpt.com.evil.test',
    'http://claude.ai',
    'bad',
  ])
    assert.deepEqual(aiReferral(value, 'https://orbit.example/?utm_source=secret'), {})
  assert.deepEqual(aiReferral('', 'https://orbit.example/?utm_source=chatgpt.com&room=private'), {
    ai_source: 'chatgpt',
    ai_signal: 'campaign',
  })
})
test('only consenting pageviews and actual starts carry source labels, without prompt text', () => {
  const dom = new JSDOM('<input data-game-stats type="checkbox">', {
    url: config.seo.url + '?room=PRIVATE',
    referrer: 'https://claude.ai/chat/PRIVATE',
    runScripts: 'outside-only',
  })
  const w = dom.window,
    sent = []
  w.fetch = async (url, init) => {
    sent.push(JSON.parse(init.body))
  }
  w.eval(discoveryScript({ id: 'orbit', url: config.seo.url, token: 'phc_' + 'example' }))
  assert.equal(sent.length, 0)
  w.document.querySelector('input').click()
  w.dispatchEvent(new w.Event('game:start'))
  w.dispatchEvent(new w.Event('game:start'))
  assert.deepEqual(
    sent.map((v) => [v.event, v.properties.ai_source]),
    [
      ['$pageview', 'claude'],
      ['game_started', 'claude'],
    ],
  )
  assert.ok(!JSON.stringify(sent).includes('PRIVATE'))
  dom.window.close()
})
