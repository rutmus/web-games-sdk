import { test } from 'node:test'
import assert from 'node:assert/strict'
import { gameSeo, applyGameHead } from '../dist/seo.js'
const config = {
  name: 'Orbit',
  icon512: '/star.png',
  seo: {
    url: 'https://orbit.example/',
    description: 'Try </script><script> & fly',
    paths: ['/help', '/help'],
  },
}
test('metadata and structured data share one absolute URL and safely encode text', () => {
  const r = gameSeo(config)
  assert.equal(JSON.parse(r.json).url, r.metadata.alternates.canonical)
  assert.equal(JSON.parse(r.json).description, config.seo.description)
  assert.equal(r.head.split('</script>').length, 2)
  assert.equal(r.image, 'https://orbit.example/star.png')
  assert.equal(r.sitemap.match(/<loc>/g).length, 2)
  assert.match(r.robots, /orbit.example\/sitemap.xml/)
  const original = '<html><head><title>Previous</title></head><body>Game</body></html>'
  assert.throws(() => applyGameHead(original, r.head))
  const html = applyGameHead(original, r.head, true)
  assert.equal(html, applyGameHead(html, r.head))
  assert.ok(html.includes('<body>Game</body>'))
})
test('reject incomplete builds and aliases with invite keys or foreign sitemap entries', () => {
  const url = new URL(config.seo.url)
  url.username = 'example'
  for (const seo of [
    null,
    {},
    ...['?room=ABC', '#invite', 'http://demo.example/', url.href].map((s) => ({
      ...config.seo,
      url: new URL(s, config.seo.url).href,
    })),
    { ...config.seo, paths: ['//evil.example/'] },
  ])
    assert.throws(() => gameSeo({ ...config, seo }))
})
