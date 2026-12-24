import { gameSeo, type SearchConfig } from './seo.js'

export type GameProfile = SearchConfig & {
  geo?: {
    summary?: string
    players?: string
    questions?: { q: string; a: string }[]
  }
}

function escape(value: string) {
  if (typeof value !== 'string' || !value.trim())
    throw Error('Game information must be non-empty text')
  return value
    .trim()
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

/** Plain HTML for the rules screen. Keep names and destinations aligned with search metadata. */
export function gameProfile(config: GameProfile) {
  const { description, guide, url } = gameSeo(config)
  const g = config.geo ?? {}
  const summary = g.summary === undefined ? description : g.summary
  const questions = g.questions ?? []
  if (!Array.isArray(questions)) throw Error('Use an array of questions and answers')
  const seen = new Set<string>()
  const answers = questions
    .map(({ q, a }) => {
      const prompt = escape(q)
      const key = prompt.toLowerCase()
      if (seen.has(key)) throw Error('Each game question must be unique')
      seen.add(key)
      return (
        '<details class="game-question"><summary>' +
        prompt +
        '</summary><p>' +
        escape(a) +
        '</p></details>'
      )
    })
    .join('')
  const labels = [config.seo.genre, g.players].filter((s) => s !== undefined).map((s) => escape(s!))
  if (config.seo.free === true) labels.push('Free to play')
  const details = labels.length ? '<p class="game-labels">' + labels.join(' · ') + '</p>' : ''
  const links = [
    ...(guide
      ? ['<a target="_blank" rel="noopener" href="' + escape(guide) + '">Read the guide</a>']
      : []),
    ...(config.publisher
      ? [
          '<a target="_blank" rel="noopener" href="' +
            escape(config.publisher.url) +
            '">About ' +
            escape(config.publisher.name) +
            '</a>',
        ]
      : []),
  ]
  const content =
    '<h2 id="game-profile-title">' +
    escape(config.name) +
    '</h2>' +
    details +
    '<p class="game-summary">' +
    escape(summary) +
    '</p>' +
    answers +
    (links.length ? '<p class="game-info-links">' + links.join(' · ') + '</p>' : '')
  const html =
    '<details class="game-info"><summary>About ' +
    escape(config.name) +
    '</summary><section aria-labelledby="game-profile-title">' +
    content +
    '</section></details>'
  return { html, content, summary, questions, url, guide }
}

/** Place the disclosure in a chosen menu slot, or at the end of a plain document. */
export function applyGameProfile(html: string, profile: string) {
  const slot = '<!-- game-info -->'
  const start = '<!-- game-info:start -->',
    end = '<!-- game-info:end -->'
  const section = start + '\n' + profile + '\n' + end
  const has = html.includes(start)
  if (
    html.split(start).length > 2 ||
    html.split(end).length > 2 ||
    html.split(slot).length > 2 ||
    has !== html.includes(end) ||
    (has && (html.includes(slot) || html.indexOf(end) < html.indexOf(start)))
  )
    throw Error('Expected one complete game-info region')
  if (has)
    return html.slice(0, html.indexOf(start)) + section + html.slice(html.indexOf(end) + end.length)
  if (html.includes(slot)) return html.replace(slot, () => section)
  if (!/<\/body\s*>/i.test(html)) throw Error('Add a game-info marker inside the body')
  return html.replace(/<\/body\s*>/i, (tag) => section + '\n' + tag)
}
