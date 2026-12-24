import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { appendFileSync, readFileSync } from 'node:fs'
import { setTimeout as wait } from 'node:timers/promises'
import { pathToFileURL } from 'node:url'
import { releaseTarget } from './npm-release.mjs'

const repository = 'rutmus/web-games-sdk'
const read = (path) => JSON.parse(readFileSync(path, 'utf8'))

async function github(path, body) {
  assert.ok(process.env.GH_TOKEN, 'Missing GitHub Actions token')
  const response = await fetch('https://api.github.com/repos/' + repository + path, {
    method: body ? 'POST' : 'GET',
    headers: {
      Authorization: 'Bearer ' + process.env.GH_TOKEN,
      Accept: 'application/vnd.github+json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(20000),
  })
  if (!body && response.status === 404) return null
  if (!response.ok) throw Error('GitHub ' + path + ' returned HTTP ' + response.status)
  return response.json()
}

// Both versions have already passed the release tag parser.
function newer(version, previous) {
  const parts = (v) => v.replace('-', '.').split('.')
  const a = parts(version)
  const b = parts(previous)
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if (a[i] === b[i]) continue
    // The stable version follows its previews. A longer preview follows its prefix.
    if (a[i] === undefined) return i === 3
    if (b[i] === undefined) return i !== 3
    const numeric = (id) => /^\d+$/.test(id)
    if (numeric(a[i]) && numeric(b[i])) return BigInt(a[i]) > BigInt(b[i])
    if (numeric(a[i]) !== numeric(b[i])) return numeric(b[i])
    return a[i] > b[i]
  }
  return false
}

export function bumpTag(previous, pkg, lock) {
  if (previous === pkg.version) return null
  const { version } = releaseTarget(pkg.version, false)
  assert.equal(version, pkg.version)
  assert.equal(releaseTarget(previous, false).version, previous)
  assert.ok(newer(version, previous), 'Package version must increase')
  assert.equal(lock.version, version, 'Update package-lock.json with the new version')
  assert.equal(lock.packages[''].version, version, 'Update the lockfile root package')
  return 'v' + version
}

export async function mergedOnMain(sha, api = github, sleep = wait) {
  // The commit-to-PR index can lag the push event.
  for (let i = 0; i < 4; i++) {
    if (i) await sleep(5000)
    const pulls = await api('/commits/' + sha + '/pulls')
    if (pulls.some((pr) => pr.merged_at && pr.base.ref === 'main' && pr.merge_commit_sha === sha))
      return true
  }
  return false
}

export async function releasePlan(event, sha, ref) {
  if (event.action === 'published' && event.release) {
    const tag = event.release.tag_name
    assert.equal(ref, 'refs/tags/' + tag)
    const { channel } = releaseTarget(tag, event.release.prerelease)
    return { tag, preview: channel === 'next' }
  }
  assert.equal(ref, 'refs/heads/main')
  assert.equal(event.after, sha)
  assert.match(event.before, /^[a-f0-9]{40}$/)
  const before = JSON.parse(execFileSync('git', ['show', event.before + ':package.json']))
  const tag = bumpTag(before.version, read('package.json'), read('package-lock.json'))
  if (!tag || !(await mergedOnMain(sha))) return null
  return { tag, preview: tag.includes('-') }
}

export function notesFor(changelog, version) {
  const section = changelog
    .split(/^## /m)
    .slice(1)
    .find((part) => part.split(/\s/)[0] === version)
  return section?.split('\n').slice(1).join('\n').trim()
}

async function tagCommit(tag, api) {
  const ref = await api('/git/ref/tags/' + tag)
  if (!ref) return null
  let target = ref.object
  // An annotated tag points at a tag object rather than directly at the commit.
  for (let i = 0; target.type === 'tag' && i < 5; i++) {
    target = (await api('/git/tags/' + target.sha)).object
  }
  assert.equal(target.type, 'commit')
  return target.sha
}

export async function ensureRelease(tag, sha, notes, api = github) {
  const { version, channel } = releaseTarget(tag, false)
  assert.equal(tag, 'v' + version)
  const preview = channel === 'next'
  const existing = await tagCommit(tag, api)
  if (existing) assert.equal(existing, sha, 'Refusing to reuse a tag at a different commit')
  let release = await api('/releases/tags/' + tag)
  if (!release) {
    release = await api('/releases', {
      tag_name: tag,
      target_commitish: sha,
      name: 'Web Games SDK ' + tag,
      ...(notes ? { body: notes } : { generate_release_notes: true }),
      prerelease: preview,
      draft: false,
    })
  }
  assert.equal(release.tag_name, tag)
  assert.equal(release.draft, false)
  assert.equal(release.prerelease, preview)
  assert.equal(await tagCommit(tag, api), sha, 'Release tag does not point at the tested commit')
  return release.html_url
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const {
    GITHUB_EVENT_PATH,
    GITHUB_REPOSITORY,
    GITHUB_EVENT_NAME,
    GITHUB_REF,
    GITHUB_SHA,
    GITHUB_OUTPUT,
    RELEASE_TAG,
  } = process.env
  assert.equal(GITHUB_REPOSITORY, repository)
  assert.match(GITHUB_SHA, /^[a-f0-9]{40}$/)
  assert.ok(['push', 'release'].includes(GITHUB_EVENT_NAME))
  if (process.argv[2] === 'plan') {
    const plan = await releasePlan(read(GITHUB_EVENT_PATH), GITHUB_SHA, GITHUB_REF)
    if (plan) appendFileSync(GITHUB_OUTPUT, 'tag=' + plan.tag + '\npreview=' + plan.preview + '\n')
    else console.log('No merged version bump. Skipping release.')
  } else if (process.argv[2] === 'create') {
    assert.equal(GITHUB_EVENT_NAME, 'push')
    assert.equal(GITHUB_REF, 'refs/heads/main')
    const { version } = read('package.json')
    assert.equal(RELEASE_TAG, 'v' + version)
    const notes = notesFor(readFileSync('CHANGELOG.md', 'utf8'), version)
    console.log(await ensureRelease(RELEASE_TAG, GITHUB_SHA, notes))
  } else throw Error('Expected plan or create')
}
