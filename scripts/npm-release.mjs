import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { setTimeout as wait } from 'node:timers/promises'

const sdk = '@rutmus/web-games-sdk'
const registry = 'https://registry.npmjs.org/'

export function releaseTarget(tag, prerelease) {
  const match = /^v?((0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([\w.-]+))?)$/.exec(tag)
  if (
    !match ||
    match[0] !== tag ||
    match[1].length > 256 ||
    match.slice(2, 5).some((n) => !Number.isSafeInteger(Number(n))) ||
    match[5]?.split('.').some((id) => !/^[A-Za-z0-9-]+$/.test(id) || /^0\d+$/.test(id))
  )
    throw Error('Use a release tag like v1.2.3 or v1.2.3-beta.1')
  return { version: match[1], channel: prerelease || match[5] ? 'next' : 'latest' }
}

export function readArchives(version) {
  return [
    [sdk, 'sdk.tgz'],
    ['web-games-sdk', 'companion.tgz'],
  ].map(([name, file]) => {
    const pkg = JSON.parse(execFileSync('tar', ['-xOzf', file, 'package/package.json']))
    assert.equal(pkg.name, name)
    assert.equal(pkg.version, version)
    assert.equal(pkg.repository.url, 'git+https://github.com/rutmus/web-games-sdk.git')
    assert.equal(pkg.publishConfig.access, 'public')
    assert.deepEqual(pkg.dependencies ?? {}, name === sdk ? {} : { [sdk]: version })
    const digest = createHash('sha512').update(readFileSync(file)).digest('base64')
    return { name, file, version, integrity: 'sha512-' + digest }
  })
}

async function metadata(name) {
  const res = await fetch(registry + name.replace('/', '%2f'), {
    headers: { 'cache-control': 'no-cache' },
    signal: AbortSignal.timeout(15000),
  })
  if (!res.ok) throw Error('Could not read ' + name + ' from npm (HTTP ' + res.status + ')')
  const info = await res.json()
  assert.equal(info.name, name)
  return info
}

function alreadyPublished(pkg, info, channel) {
  const existing = info.versions[pkg.version]
  if (existing) {
    assert.equal(
      existing.dist.integrity,
      pkg.integrity,
      pkg.name + ' already exists with different bytes',
    )
    return true
  }
  const latest = info['dist-tags'].latest
  if (channel === 'latest' && latest) {
    const current = latest.split('.').map(Number)
    const next = pkg.version.split('.').map(Number)
    const diff = next.findIndex((part, i) => part !== current[i])
    if (diff === -1 || !(next[diff] > current[diff]))
      throw Error('Refusing to move latest backwards for ' + pkg.name)
  }
  return false
}

function publish({ file }, channel) {
  execFileSync(
    'npm',
    [
      'publish',
      './' + file,
      '--registry',
      registry,
      '--access',
      'public',
      '--tag',
      channel,
      '--provenance',
      '--ignore-scripts',
    ],
    { stdio: 'inherit' },
  )
}

// npm cannot publish two packages atomically. Check both before writing either.
export async function publishPair(
  packages,
  channel,
  lookup = metadata,
  send = publish,
  delay = wait,
) {
  const done = await Promise.all(
    packages.map(async (pkg) => alreadyPublished(pkg, await lookup(pkg.name), channel)),
  )
  for (const [i, pkg] of packages.entries()) {
    const label = pkg.name + '@' + pkg.version
    if (done[i]) {
      console.log('Verified existing ' + label)
      continue
    }
    await send(pkg, channel)
    // npm can accept a publish minutes before all readers see the version and tag.
    // Retry only the read. The archive must never be sent twice in this loop.
    const interval = 10_000
    const timeout = 5 * 60_000
    for (let elapsed = 0; ; elapsed += interval) {
      const info = await lookup(pkg.name)
      if (
        info.versions[pkg.version] &&
        alreadyPublished(pkg, info, channel) &&
        info['dist-tags'][channel] === pkg.version
      )
        break
      if (elapsed >= timeout) throw Error('npm has not confirmed ' + label + ' on ' + channel)
      if (elapsed % 60_000 === 0) console.log('Waiting for npm to confirm ' + label)
      await delay(interval)
    }
    console.log('Verified new ' + label + ' on ' + channel)
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const { GITHUB_EVENT_NAME, GITHUB_REF, GITHUB_REPOSITORY, RELEASE_TAG, PRERELEASE } = process.env
  assert.equal(GITHUB_REPOSITORY, 'rutmus/web-games-sdk')
  if (GITHUB_EVENT_NAME === 'push') assert.equal(GITHUB_REF, 'refs/heads/main')
  else {
    assert.equal(GITHUB_EVENT_NAME, 'release')
    assert.equal(GITHUB_REF, 'refs/tags/' + RELEASE_TAG)
  }
  assert.ok(['true', 'false'].includes(PRERELEASE))
  const { version, channel } = releaseTarget(RELEASE_TAG, PRERELEASE === 'true')
  if (process.argv[2] === 'prepare') {
    if (GITHUB_EVENT_NAME === 'push') {
      assert.equal(JSON.parse(readFileSync('package.json')).version, version)
    } else {
      execFileSync(
        'npm',
        ['version', version, '--allow-same-version', '--no-git-tag-version', '--ignore-scripts'],
        { stdio: 'inherit' },
      )
    }
  } else if (process.argv[2] === 'publish') {
    assert.ok(process.env.ACTIONS_ID_TOKEN_REQUEST_URL, 'Missing GitHub OIDC permission')
    await publishPair(readArchives(version), channel)
  } else throw Error('Expected prepare or publish')
}
