import test from 'node:test'
import assert from 'node:assert/strict'
import { releaseTarget, publishPair } from '../scripts/npm-release.mjs'

const pair = ['@rutmus/web-games-sdk', 'web-games-sdk'].map((name) => ({
  name,
  version: '1.2.0',
  integrity: 'hash-' + name,
}))

function registry() {
  const calls = []
  const records = Object.fromEntries(
    pair.map(({ name }) => [name, { versions: {}, 'dist-tags': { latest: '1.1.0' } }]),
  )
  const read = (name) => records[name]
  function send({ name, version, integrity }, channel) {
    calls.push(name)
    read(name).versions[version] = { dist: { integrity } }
    read(name)['dist-tags'][channel] = version
  }
  return { read, send, calls }
}

test('release tags determine the npm version and channel', () => {
  assert.deepEqual(releaseTarget('v1.2.3', false), { version: '1.2.3', channel: 'latest' })
  assert.deepEqual(releaseTarget('1.2.3-beta.4', true), {
    version: '1.2.3-beta.4',
    channel: 'next',
  })
  assert.equal(releaseTarget('v1.2.3-rc.1', false).channel, 'next')
  assert.equal(releaseTarget('1.2.3', true).channel, 'next')
  for (const tag of [
    '1.0',
    'vv1.0.0',
    '01.0.0',
    '1.0.0-01',
    '1.2.3-rc..1',
    '1.2.3+build',
    'v1.2.3\n',
    '1.0.0; exit',
    'latest',
  ]) {
    assert.throws(() => releaseTarget(tag, false))
  }
})

test('publish the SDK first and wait for registry propagation before the companion', async () => {
  const { read, send, calls } = registry()
  let waiting = true
  let backoffs = 0
  await publishPair(
    pair,
    'latest',
    (name) => {
      if (name === pair[0].name && calls.length === 1 && waiting) {
        waiting = false
        return { versions: {}, 'dist-tags': { latest: '1.1.0' } }
      }
      return read(name)
    },
    send,
    () => backoffs++,
  )
  assert.equal(backoffs, 1)
  assert.deepEqual(
    calls,
    pair.map((p) => p.name),
  )
  await publishPair(pair, 'latest', read, send)
  assert.equal(calls.length, 2)
})

test('rerunning after a partial release publishes only the missing companion', async () => {
  const { read, send, calls } = registry()
  await assert.rejects(
    publishPair(pair, 'next', read, (pkg, channel) => {
      if (pkg === pair[1]) throw Error('network interrupted')
      send(pkg, channel)
    }),
    /network interrupted/,
  )
  await publishPair(pair, 'next', read, send)
  assert.deepEqual(
    calls,
    pair.map((p) => p.name),
  )
  for (const { name } of pair)
    assert.deepEqual(read(name)['dist-tags'], { latest: '1.1.0', next: '1.2.0' })
})

test('reject conflicts or a stable downgrade before publishing either package', async () => {
  const { read, send, calls } = registry()
  const second = read(pair[1].name)
  second.versions['1.2.0'] = { dist: { integrity: 'different' } }
  await assert.rejects(publishPair(pair, 'latest', read, send), /different bytes/)
  second.versions = {}
  second['dist-tags'].latest = '1.10.0'
  await assert.rejects(publishPair(pair, 'latest', read, send), /backwards/)
  assert.deepEqual(calls, [])
})

test('stop before the companion if npm never confirms the SDK', async () => {
  const { read } = registry()
  const attempted = []
  await assert.rejects(
    publishPair(
      pair,
      'latest',
      read,
      (pkg) => attempted.push(pkg),
      () => {},
    ),
    /not confirmed/,
  )
  assert.deepEqual(attempted, [pair[0]])
})

test('wait for delayed version and tag visibility without republishing', async () => {
  const { read, send, calls } = registry()
  let elapsed = 0
  const stale = { versions: {}, 'dist-tags': { latest: '1.1.0' } }
  await publishPair(
    pair,
    'latest',
    (name) => {
      const info = read(name)
      if (name === pair[0].name && elapsed < 120_000) return stale
      if (name === pair[1].name && elapsed < 240_000)
        return { ...info, 'dist-tags': stale['dist-tags'] }
      return info
    },
    (pkg, channel) => {
      if (pkg === pair[1]) assert.ok(elapsed >= 120_000)
      send(pkg, channel)
    },
    (ms) => {
      elapsed += ms
    },
  )
  assert.ok(elapsed >= 240_000)
  assert.deepEqual(
    calls,
    pair.map((pkg) => pkg.name),
  )
})
