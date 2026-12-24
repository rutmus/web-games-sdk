/** Build-time only. Never infer a production URL from preview hosts or room invitations. */
export type SearchConfig = {
  name: string
  icon512?: string
  publisher?: { name: string; url: string }
  seo: {
    url: string
    description: string
    title?: string
    image?: string
    genre?: string
    language?: string
    guide?: string
    paths?: string[]
    free?: boolean
  }
}
function escape(value: string) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}
function address(value: string, base?: URL) {
  const u = new URL(value, base)
  if (!value || u.protocol !== 'https:' || u.username || u.password || /[?#]/.test(u.href))
    throw Error('Expected a public HTTPS URL without credentials, query or fragment')
  return u
}
export function gameSeo({ name, icon512, seo, publisher }: SearchConfig) {
  if (!seo || !seo.url || !seo.description?.trim() || !name?.trim())
    throw Error(
      'Set seo.url and seo.description for public games, or seo: false for a private build',
    )
  const base = address(seo.url)
  const url = base.href
  const title =
    seo.title?.trim() || [name, seo.genre ? seo.genre + ' game online' : 'Play online'].join(' · ')
  const description = seo.description.trim()
  const image = seo.image || icon512 ? address(seo.image || icon512!, base).href : undefined
  const guide = seo.guide ? address(seo.guide).href : undefined
  if (publisher && !publisher.name?.trim()) throw Error('A publisher needs a name')
  const schema = {
    '@context': 'https://schema.org',
    '@type': 'VideoGame',
    '@id': url + '#game',
    publisher: publisher
      ? {
          '@type': 'Organization',
          '@id': address(publisher.url).href + '#studio',
          name: publisher.name.trim(),
          url: address(publisher.url).href,
        }
      : undefined,
    name,
    url,
    description,
    image,
    genre: seo.genre,
    gamePlatform: 'Web browser',
    inLanguage: seo.language || 'en',
    isAccessibleForFree: seo.free,
    subjectOf: guide,
  }
  const json = JSON.stringify(schema).replaceAll('<', '\\u003c')
  const paths = new Set([url])
  for (const path of seo.paths || []) {
    const extra = address(path, base)
    if (!path.startsWith('/') || path.startsWith('//') || extra.origin !== base.origin)
      throw Error('Use same-origin public page paths')
    paths.add(extra.href)
  }
  const sitemap =
    '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    [...paths].map((u) => '  <url><loc>' + escape(u) + '</loc></url>').join('\n') +
    '\n</urlset>\n'
  const robots = 'User-agent: *\nAllow: /\nSitemap: ' + base.origin + '/sitemap.xml\n'
  const meta = (key: string, value: string) =>
    '<meta ' +
    (key.startsWith('og:') ? 'property' : 'name') +
    '="' +
    key +
    '" content="' +
    escape(value) +
    '">'
  const head = [
    '<title>' + escape(title) + '</title>',
    meta('description', description),
    '<link rel="canonical" href="' + escape(url) + '">',
    meta('og:type', 'website'),
    meta('og:title', title),
    meta('og:description', description),
    meta('og:url', url),
    ...(image ? [meta('og:image', image), meta('twitter:image', image)] : []),
    meta('twitter:card', image ? 'summary_large_image' : 'summary'),
    meta('twitter:title', title),
    meta('twitter:description', description),
    ...(guide ? ['<link rel="help" href="' + escape(guide) + '">'] : []),
    '<script type="application/ld+json">' + json + '</script>',
  ].join('\n')
  const metadata = {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { type: 'website' as const, title, description, url, images: image ? [image] : [] },
    twitter: {
      card: image ? ('summary_large_image' as const) : ('summary' as const),
      title,
      description,
      images: image ? [image] : [],
    },
  }
  return { url, title, description, image, guide, json, head, metadata, sitemap, robots }
}
/** Match only the SDK-owned region on repeat builds. Refuse conflicting author metadata. */
export function applyGameHead(html: string, head: string, replace = false) {
  const m = html.match(/<head(?:\s[^>]*)?>([\s\S]*?)<\/head\s*>/i)
  if (!m) throw Error('Expected an HTML head element')
  const block = '<!-- game-search:start -->\n' + head + '\n<!-- game-search:end -->'
  const region = /<!-- game-search:start -->[\s\S]*?<!-- game-search:end -->/
  const conflict =
    /<title\b[^>]*>[\s\S]*?<\/title>|<(?:link|meta)\s[^>]*?(?:rel=["'](?:canonical|help)["']|(?:property|name)=["'](?:og:[^"']+|twitter:[^"']+|description)["'])[^>]*>/gi
  let current = m[0]
  if (conflict.test(current.replace(region, ''))) {
    if (!replace) throw Error('Conflicting head tags. Review before running --replace.')
    current = current.replace(region, '').replace(conflict, '')
  }
  const next = region.test(current)
    ? current.replace(region, () => block)
    : current.replace(/<\/head\s*>/i, () => block + '\n</head>')
  return html.replace(m[0], () => next)
}
