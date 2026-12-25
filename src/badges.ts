import type { AchievementProgress, Achievements } from './achievements.js'

/** A single evolving award per goal. The game supplies the artwork in describe(). */
export interface BadgeOptions {
  shape?: 'seal' | 'crystal'
  showcase?: HTMLElement
  labels?: (locale: string) => BadgeLabels
}
export interface BadgeLabels {
  collection: string
  locked: string
  next: string
  show: string
  wearing: string
  stages: string
  hint: string
}

const copy: Record<string, string> = {
  en: 'Badges|Locked|Next badge|Wear|Wearing|Badge levels|Wear an earned badge on the home screen. Reach the last level to crown it.',
  he: 'סמלים|נעול|הסמל הבא|לענוד|ענוד|דרגות הסמל|הסמל שעונדים מופיע במסך הבית. בדרגה האחרונה הוא מקבל כתר.',
  ar: 'الشارات|مقفلة|الشارة التالية|ارتداء|أرتديها|مستويات الشارة|يمكنك عرض شارة حصلت عليها في الشاشة الرئيسية. يضاف إليها تاج عند بلوغ المستوى الأخير.',
  es: 'Insignias|Bloqueada|Siguiente insignia|Usar|En uso|Niveles de la insignia|Luce una insignia en la pantalla de inicio. En el último nivel recibe una corona.',
  pt: 'Emblemas|Bloqueado|Próximo emblema|Usar|Em uso|Níveis do emblema|Exiba um emblema na tela inicial. No último nível, ele ganha uma coroa.',
  fr: 'Insignes|Verrouillé|Prochain insigne|Porter|Porté|Niveaux de l’insigne|Porte un insigne gagné sur l’écran d’accueil. Au dernier niveau, il reçoit une couronne.',
  de: 'Abzeichen|Gesperrt|Nächstes Abzeichen|Tragen|Aktiv|Abzeichenstufen|Zeige dein Abzeichen auf dem Startbildschirm. Auf der letzten Stufe bekommt es eine Krone.',
  it: 'Distintivi|Bloccato|Prossimo distintivo|Indossa|In uso|Livelli del distintivo|Mostra un distintivo nella schermata iniziale. All’ultimo livello riceve una corona.',
  ru: 'Значки|Закрыто|Следующий значок|Надеть|Надет|Уровни значка|Надень значок на главном экране. На последнем уровне он получит корону.',
  ja: 'バッジ|未獲得|次のバッジ|つける|装着中|バッジのレベル|獲得したバッジをホーム画面に表示できます。最終レベルで王冠が付きます。',
  ko: '배지|잠김|다음 배지|착용|착용 중|배지 단계|획득한 배지를 홈 화면에 표시하세요. 마지막 단계에 도달하면 왕관이 생겨요.',
  zh: '徽章|未解锁|下一枚徽章|展示|已展示|徽章等级|在主界面展示已获得的徽章。升至最高级即可为它加上王冠。',
}
export function badgeLabels(locale: string): BadgeLabels {
  const key = locale.split(/[-_]/)[0]!.toLowerCase()
  const a = (Object.hasOwn(copy, key) ? copy[key]! : copy.en!).split('|')
  return {
    collection: a[0]!,
    locked: a[1]!,
    next: a[2]!,
    show: a[3]!,
    wearing: a[4]!,
    stages: a[5]!,
    hint: a[6]!,
  }
}

// Only fixed shapes and numeric tier indices enter the SVG. Game artwork is a separate image.
const metals = [
  ['#7d8791', '#a6b0b7', '#ebeeef', '#f6f8f8', '#d5d9de', '#8e99a2'],
  ['#793816', '#c36529', '#ffca8d', '#ffe3b8', '#da8441', '#9a4116'],
  ['#43567a', '#8498bc', '#f7ffff', '#f3fdff', '#adc6e0', '#47668f'],
  ['#8e4005', '#f39608', '#fff48a', '#fff8cb', '#ffbf19', '#b85a05'],
  ['#104678', '#11a7db', '#bdffff', '#d8fdff', '#38c8ff', '#125aab'],
  ['#45177b', '#9529d8', '#f7b0ff', '#fff0ff', '#c86bf1', '#7422ad'],
  ['#8e3009', '#ff9400', '#fff596', '#fff1a1', '#e84831', '#ab1341'],
]
const frames = new Map<string, string>()
function artwork(index: number, crystal: boolean) {
  const key = index + '-' + crystal
  const hit = frames.get(key)
  if (hit) return hit
  const [outline, low, hi, light, shade, dark] = metals[index]!
  const shape = crystal
    ? 'M60 10 92 21 106 50 98 84 60 106 22 84 14 50 28 21Z'
    : 'M60 9Q68 9 73 15Q90 12 94 28Q108 32 105 48Q114 60 104 71Q105 86 91 90Q82 105 73 100Q60 110 47 100Q32 105 27 90Q12 86 16 71Q6 59 15 48Q12 32 26 28Q30 12 47 15Q52 9 60 9Z'
  const star = 'M0 -6 1.9 -2 6.3 -1.8 3 1.2 3.9 5.7 0 3.4 -3.9 5.7 -3 1.2 -6.3 -1.8 -1.9 -2Z'
  const sides = [0, 1]
    .map(
      (i) => `<g transform="${i ? 'translate(120) scale(-1 1)' : ''}">
  ${index >= 3 ? `<path d="M24 47 3 37Q2 50 10 56L5 56Q5 66 14 69L10 70Q12 77 25 82L32 65Z" fill="url(#metal)" stroke="${outline}" stroke-width="3"/><path d="M6 42 23 54M9 58 25 65M14 70 26 74" fill="none" stroke="${hi}" stroke-width="3"/>` : ''}
  ${index >= 2 ? `<path d="M22 54 15 63 22 73 29 63Z" stroke="${outline}" stroke-width="2.5" fill="${index === 6 ? '#e12446' : light}"/><path d="M22 57 18 63H22Z" fill="white"/>` : ''}
  ${index >= 4 ? `<path d="M15 6Q17 20 27 22Q17 24 15 36Q13 24 4 22Q13 20 15 6" fill="#fff7a4" stroke="${low}" stroke-width="1.5"/>` : ''}
 </g>`,
    )
    .join('')
  const crown =
    index === 6
      ? `<g stroke="#953b05" stroke-linejoin="round" stroke-width="3"><path d="M39 26 33 6 49 15 60 2 71 15 87 6 81 26Q60 21 39 26Z" fill="url(#metal)"/><path d="M60 8 65 15 60 21 55 15Z" fill="#e73245" stroke-width="1.5"/></g>`
      : index >= 4
        ? `<path d="M60 3 73 15 60 27 47 15Z" fill="${light}" stroke="${outline}" stroke-width="3"/><path d="M60 5V15H50Z" fill="white"/><path d="M60 15H70L60 24Z" fill="${low}"/>`
        : ''
  const size = index >= 5 ? 0.82 : 1
  const ribbon =
    index > 0
      ? `<path d="M21 87Q60 94 99 87L96 104Q60 113 24 104Z" fill="${dark}" stroke="${outline}" stroke-width="2.7"/>
  ${Array.from({ length: index }, (_, i) => {
    const x = (i - (index - 1) / 2) * 12 * size
    return `<path transform="translate(${60 + x} ${99 - x * x * 0.003}) scale(${size})" d="${star}" fill="#fff6ad" stroke="#482000" stroke-opacity=".52" stroke-width="1.4"/>`
  }).join('')}`
      : `<g stroke="#59636c" stroke-width="4.3"><path d="M50 91V84a10 10 0 0 1 20 0V91" fill="none"/><rect x="43" y="87" width="34" height="25" rx="7" fill="#fff"/><path d="M60 97v6" stroke-linecap="round"/></g>`
  const raw = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 116">
 <defs><linearGradient id="metal" x1="0" x2=".3" y2="1">
 <stop stop-color="${hi}"/><stop offset=".27" stop-color="${low}"/><stop offset=".42" stop-color="${hi}"/><stop offset=".56" stop-color="${low}"/><stop offset=".87" stop-color="${hi}"/><stop offset="1" stop-color="${low}"/></linearGradient>
 <radialGradient id="face" cx=".44" cy=".32" r=".71"><stop stop-color="${light}"/><stop offset=".68" stop-color="${light}"/><stop offset="1" stop-color="${shade}"/></radialGradient></defs>
 <g stroke-linejoin="round"><path d="${shape}" fill="${outline}" transform="translate(0 3)" stroke="${outline}" stroke-width="4"/>
 <path d="${shape}" fill="url(#metal)" stroke="${outline}" stroke-width="3.2"/>
 <circle cx="60" cy="57" r="37" stroke="${hi}" stroke-width="4" fill="url(#face)"/>
 <circle cx="60" cy="57" r="38" stroke="${dark}" stroke-width="2.8" fill="none"/>
 <path d="M28 46Q35 23 62 23" fill="none" stroke="white" stroke-opacity=".75" stroke-width="3" stroke-linecap="round"/>
 ${sides}${crown}${ribbon}</g></svg>`
  const url = 'url("data:image/svg+xml,' + encodeURIComponent(raw) + '")'
  frames.set(key, url)
  return url
}
function element<K extends keyof HTMLElementTagNameMap>(tag: K, cl: string, content?: string) {
  const n = document.createElement(tag)
  n.className = 'wg-' + cl
  if (content) n.textContent = content
  return n
}
export function badge(
  p: AchievementProgress,
  tier: number,
  src: string | undefined,
  options: BadgeOptions,
) {
  const icon = element('span', 'badge')
  icon.dataset.level = String(tier)
  icon.setAttribute('aria-hidden', 'true')
  const final = tier === p.tiers.length
  const index = final ? 6 : Math.min(5, tier)
  icon.style.backgroundImage = artwork(index, options.shape === 'crystal')
  if (src) {
    const art = element('img', 'motif')
    art.src = src
    art.alt = ''
    art.draggable = false
    icon.append(art)
  } else icon.append(element('span', 'motif', '★'))
  return icon
}

export function badgeCard(
  p: AchievementProgress,
  opts: {
    store: Achievements
    badges: BadgeOptions
    labels: BadgeLabels
    description: string
    name: string
    src?: string
    rank: (i: number) => string
    format: (n: number) => string
    ratio: string
    best: string
    completed: string
    pin: HTMLButtonElement
    expanded: boolean
    expand: (show: boolean) => void
  },
) {
  const { badges: style, labels: l, name, description, src, rank, pin } = opts
  const item = element('article', 'item')
  item.dataset.id = p.id
  item.dataset.tier = String(p.tier)
  item.dataset.pinned = String(p.pinned && !p.completed)
  item.dataset.featured = String(p.featured)
  item.dataset.complete = String(p.completed)
  const intro = element('div', 'intro')
  const award = element('div', 'emblem')
  award.append(
    badge(p, p.tier, src, style),
    element('span', 'level', p.tier ? rank(p.tier) : l.locked),
  )
  const head = element('div', 'row')
  head.append(element('h3', 'name', name))
  if (!p.completed) {
    pin.title = pin.getAttribute('aria-label')!
    pin.replaceChildren(element('span', 'bookmark'))
    head.append(pin)
  }
  const copy = element('div', 'copy')
  copy.append(head, element('p', 'description', description))
  const progress = element('div', 'progress')
  const meter = element('span', 'meter')
  const amount = element('span', 'fill')
  const target = p.nextTarget,
    best = p.personalBest
  let percent = 0
  if (target === null) percent = 100
  else if (best !== null)
    percent = 100 * Math.min(1, p.rule === 'min' ? target / Math.max(best, target) : best / target)
  amount.style.width = percent + '%'
  meter.append(amount)
  const ratio = element('bdi', 'ratio', opts.ratio)
  ratio.dir = 'ltr'
  if (p.completed) {
    progress.append(
      element('span', 'done', '✓ ' + opts.completed),
      element('span', 'best', opts.best),
      ratio,
    )
  } else progress.append(meter, ratio)
  copy.append(progress)
  intro.append(award, copy)
  const actions = element('div', 'actions')
  const toggle = element('button', 'explore')
  toggle.type = 'button'
  toggle.setAttribute('aria-expanded', String(opts.expanded))
  toggle.setAttribute(
    'aria-label',
    l.stages +
      ' · ' +
      name +
      ' · ' +
      (p.completed ? opts.completed : l.next + ' · ' + rank(p.tier + 1)),
  )
  const arrow = element('span', 'expand')
  arrow.setAttribute('aria-hidden', 'true')
  if (!p.completed) {
    toggle.append(
      badge(p, p.tier + 1, src, style),
      element('span', 'prize', l.next + ' · ' + rank(p.tier + 1)),
    )
  } else toggle.append(element('span', 'prize', l.stages))
  toggle.append(arrow)
  toggle.onclick = () => opts.expand(!opts.expanded)
  // The main badge and the caption lead to the same disclosure.
  intro.onclick = (e) => {
    if (!pin.contains(e.target as Node)) toggle.click()
  }
  actions.append(toggle)
  if (p.tier > 0 && style.showcase) {
    const wear = element('button', 'wear', p.featured ? '✓ ' + l.wearing : l.show)
    wear.type = 'button'
    wear.setAttribute('aria-pressed', String(p.featured))
    wear.setAttribute(
      'aria-label',
      (p.featured ? l.wearing : l.show) + ' · ' + name + ' · ' + rank(p.tier),
    )
    wear.title = l.hint
    wear.onclick = () => opts.store.feature(p.featured ? null : p.id)
    actions.append(wear)
  }
  item.append(intro, actions)
  if (opts.expanded) {
    const details = element('div', 'details')
    const levels = element('ol', 'levels')
    levels.setAttribute('aria-label', l.stages)
    for (const [i, n] of p.tiers.entries()) {
      const step = element('li', 'step')
      step.dataset.state = i < p.tier ? 'earned' : i === p.tier ? 'next' : 'locked'
      if (i === p.tier) step.setAttribute('aria-current', 'step')
      const value = element('bdi', 'threshold', opts.format(n))
      value.dir = 'ltr'
      step.append(
        badge(p, i + 1, src, style),
        element('span', 'metal', (i < p.tier ? '✓ ' : '') + rank(i + 1)),
        value,
      )
      levels.append(step)
    }
    details.append(levels)
    if (style.showcase) details.append(element('p', 'hint', l.hint))
    item.append(details)
  }
  return item
}
