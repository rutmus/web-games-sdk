import assert from 'node:assert/strict'
import test from 'node:test'
import {
  bumpTag,
  mergedOnMain,
  releasePlan,
  notesFor,
  ensureRelease,
} from '../scripts/github-release.mjs'

const sha = 'a'.repeat(40)
const other = 'b'.repeat(40)
const lock = (version) => ({ version, packages: { '': { version } } })
const bump = (previous, version) => bumpTag(previous, { version }, lock(version))

test('skip unrelated package edits and require both lockfile versions for a bump', () => {
  assert.equal(bump('0.4.1', '0.4.1'), null)
  assert.equal(bump('0.4.1', '0.4.2'), 'v0.4.2')
  const pkg = { version: '0.4.2' }
  const old = lock('0.4.1')
  assert.throws(() => bumpTag('0.4.1', pkg, old), /package-lock/)
  assert.throws(() => bumpTag('0.4.1', pkg, { ...old, ...pkg }), /lockfile root/)
  for (const invalid of ['v0.4.2', '0.4.02', '0.4.2-rc.01', '0.4.0', '0.4.1-beta']) {
    assert.throws(() => bump('0.4.1', invalid))
  }
})

test('release versions increase in semantic order across previews and stable releases', () => {
  const versions = [
    '0.4.9',
    '0.4.10-1',
    '0.4.10-alpha',
    '0.4.10-alpha.2',
    '0.4.10-alpha.10',
    '0.4.10-rc.1',
    '0.4.10',
    '0.5.0',
    '1.0.0',
  ]
  for (const [i, version] of versions.slice(1).entries()) {
    assert.equal(bump(versions[i], version), 'v' + version)
    assert.throws(() => bump(version, versions[i]), /must increase/)
  }
})

test('only accept a PR merged into main at the pushed SHA, including a delayed match', async () => {
  const merged = { merged_at: '2026-01-01', base: { ref: 'main' }, merge_commit_sha: sha }
  const sleep = async () => {}
  for (const pulls of [
    [],
    [{ ...merged, merged_at: null }],
    [{ ...merged, base: { ref: 'topic' } }],
    [{ ...merged, merge_commit_sha: other }],
  ]) {
    assert.equal(await mergedOnMain(sha, async () => pulls, sleep), false)
  }
  let calls = 0
  const api = async (path) => {
    assert.equal(path, '/commits/' + sha + '/pulls')
    return ++calls === 2 ? [merged] : []
  }
  assert.equal(await mergedOnMain(sha, api, sleep), true)
  assert.equal(calls, 2)
  await assert.rejects(releasePlan({ after: sha }, sha, 'refs/heads/other'))
  await assert.rejects(releasePlan({ after: other }, sha, 'refs/heads/main'))
})

test('manual releases keep their tag and respect both forms of preview', async () => {
  const manual = (tag_name, prerelease, tag = tag_name) =>
    releasePlan({ action: 'published', release: { tag_name, prerelease } }, sha, 'refs/tags/' + tag)
  assert.deepEqual(await manual('1.0.0', false), { tag: '1.0.0', preview: false })
  assert.equal((await manual('v1.0.0', true)).preview, true)
  assert.equal((await manual('v1.0.0-rc.1', false)).preview, true)
  await assert.rejects(manual('1.0.0', false, 'other'))
})

test('use only the changelog section for this exact release', () => {
  const log = '# Releases\n\n## 1.2.30\nother\n\n## 1.2.3 — 2026-01-01\n\n- Fix\n\n## 1.2.2\nold'
  assert.equal(notesFor(log, '1.2.3'), '- Fix')
  assert.equal(notesFor(log, '1.2.1'), undefined)
})

function releases(tag, initial) {
  const state = { target: initial, posts: [] }
  state.api = async (path, body) => {
    if (path === '/git/ref/tags/' + tag) return state.target && { object: state.target }
    if (path === '/git/tags/' + other) return { object: { type: 'commit', sha } }
    if (path === '/releases/tags/' + tag) return state.release
    assert.equal(path, '/releases')
    assert.equal(body.tag_name, tag)
    assert.equal(body.target_commitish, sha)
    state.posts.push(body)
    state.target ??= { type: 'commit', sha }
    state.release = { ...body, html_url: 'release-url' }
    return state.release
  }
  return state
}

test('create a release for the tested commit exactly once, then verify it on retries', async () => {
  const tag = 'v1.2.3'
  const state = releases(tag)
  for (let i = 0; i < 2; i++)
    assert.equal(await ensureRelease(tag, sha, 'Notes', state.api), 'release-url')
  assert.equal(state.posts.length, 1)
  assert.equal(state.release.body, 'Notes')
  assert.equal(state.release.prerelease, false)
  state.release.draft = true
  await assert.rejects(ensureRelease(tag, sha, 'Notes', state.api))
  state.release.draft = false
  state.release.prerelease = true
  await assert.rejects(ensureRelease(tag, sha, 'Notes', state.api))
  assert.equal(state.posts.length, 1)
})

test('check annotated tags and generate notes for an undocumented preview', async () => {
  const tag = 'v1.2.3-beta.1'
  const state = releases(tag, { type: 'tag', sha: other })
  await ensureRelease(tag, sha, undefined, state.api)
  assert.equal(state.release.prerelease, true)
  assert.equal(state.release.generate_release_notes, true)
})

test('stop on a conflicting tag before creation or a changed target afterwards', async () => {
  const tag = 'v1.2.3'
  const conflict = { type: 'commit', sha: other }
  const state = releases(tag, conflict)
  await assert.rejects(ensureRelease(tag, sha, 'Notes', state.api), /different commit/)
  assert.equal(state.posts.length, 0)
  state.target = null
  const api = async (...args) => {
    const result = await state.api(...args)
    if (args[0] === '/releases') state.target = conflict
    return result
  }
  await assert.rejects(ensureRelease(tag, sha, 'Notes', api), /tested commit/)
})
