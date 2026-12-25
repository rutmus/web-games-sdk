import { badge, badgeLabels, badgeCard, type BadgeOptions } from './badges.js'
import type { Achievements, AchievementProgress, Unlock } from './achievements.js'

export interface AchievementLabels {
  title: string
  earned: string
  track: string
  tracking: string
  close: string
  next: string
  complete: string
  best: string
  unlocked: string
  temporary: string
  ranks: readonly string[]
}
const translations: Record<string, string> = {
  en: 'Achievements|Medals|Track|Tracking|Close|Next|Complete|Best|Unlocked|Progress is only available in this tab.|Bronze|Silver|Gold|Diamond|Master|Legendary',
  he: 'הישגים|מדליות|מעקב|במעקב|סגירה|היעד הבא|הושלם|שיא|הישג חדש|ההתקדמות זמינה רק בכרטיסייה הזו.|ארד|כסף|זהב|יהלום|אמן|אגדה',
  ar: 'الإنجازات|الميداليات|تتبّع|قيد التتبّع|إغلاق|الهدف التالي|مكتمل|الأفضل|إنجاز جديد|التقدّم متاح في علامة التبويب هذه فقط.|برونزي|فضي|ذهبي|ماسي|محترف|أسطوري',
  es: 'Logros|Medallas|Seguir|Siguiendo|Cerrar|Siguiente|Completado|Récord|Desbloqueado|El progreso solo está disponible en esta pestaña.|Bronce|Plata|Oro|Diamante|Maestro|Leyenda',
  pt: 'Conquistas|Medalhas|Acompanhar|Em foco|Fechar|Próxima meta|Concluído|Recorde|Desbloqueado|O progresso só está disponível nesta aba.|Bronze|Prata|Ouro|Diamante|Mestre|Lenda',
  fr: 'Succès|Médailles|Suivre|Suivi|Fermer|Objectif|Terminé|Record|Débloqué|La progression est disponible uniquement dans cet onglet.|Bronze|Argent|Or|Diamant|Maître|Légende',
  de: 'Erfolge|Medaillen|Verfolgen|Aktiv|Schließen|Nächstes Ziel|Geschafft|Rekord|Freigeschaltet|Der Fortschritt ist nur in diesem Tab verfügbar.|Bronze|Silber|Gold|Diamant|Meister|Legende',
  it: 'Obiettivi|Medaglie|Segui|In corso|Chiudi|Prossimo|Completato|Record|Sbloccato|I progressi sono disponibili solo in questa scheda.|Bronzo|Argento|Oro|Diamante|Maestro|Leggenda',
  ru: 'Достижения|Медали|Следить|Выбрано|Закрыть|Далее|Выполнено|Рекорд|Получено|Прогресс доступен только в этой вкладке.|Бронза|Серебро|Золото|Алмаз|Мастер|Легенда',
  ja: '実績|メダル|追跡する|追跡中|閉じる|次の目標|達成済み|ベスト|実績解除|進行状況はこのタブでのみ有効です。|ブロンズ|シルバー|ゴールド|ダイヤモンド|マスター|レジェンド',
  ko: '업적|메달|추적|추적 중|닫기|다음 목표|완료|최고 기록|달성|진행 상황은 이 탭에서만 유지됩니다.|브론즈|실버|골드|다이아몬드|마스터|전설',
  zh: '成就|奖牌|追踪|追踪中|关闭|下一目标|已完成|最佳|已解锁|进度仅在此标签页中有效。|青铜|白银|黄金|钻石|大师|传奇',
}
export function achievementLabels(locale: string): AchievementLabels {
  const code = locale.toLowerCase().split(/[-_]/)[0]!
  const a = (Object.hasOwn(translations, code) ? translations[code]! : translations.en!).split('|')
  return {
    title: a[0]!,
    earned: a[1]!,
    track: a[2]!,
    tracking: a[3]!,
    close: a[4]!,
    next: a[5]!,
    complete: a[6]!,
    best: a[7]!,
    unlocked: a[8]!,
    temporary: a[9]!,
    ranks: a.slice(10),
  }
}
export interface AchievementUIOptions {
  achievements: Achievements
  badges?: BadgeOptions
  theme?: string
  locale?: () => string
  labels?: (locale: string) => AchievementLabels
  title?: (locale: string) => string
  describe: (id: string, locale: string) => { name: string; description: string; image?: string }
  format?: (id: string, value: number, locale: string) => string
  hero?: string
  launcher?: HTMLButtonElement
  tracker?: HTMLElement
  notification?: HTMLElement
  duration?: number
}
export function mountAchievements(options: AchievementUIOptions) {
  const { achievements: a, describe, launcher, tracker, notification, badges } = options
  const words = () => (badges?.labels ?? badgeLabels)(locale())
  let expanded: string | undefined
  let featuredKey = ''
  const showcase = badges?.showcase
  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cl: string, message?: string) => {
    const n = document.createElement(tag)
    n.className = 'wg-' + cl
    if (message) n.textContent = message
    return n
  }
  const dialog = el('dialog', 'achievements')
  const header = el('header', 'header'),
    grid = el('div', 'list'),
    heading = el('div', 'heading'),
    title = el('h2', 'title')
  const close = el('button', 'close', '×'),
    count = el('span', 'count'),
    warning = el('p', 'warning')
  const image = (path: string, cl: string) => {
    const img = el('img', cl)
    img.src = path
    img.alt = ''
    img.draggable = false
    return img
  }
  if (badges) dialog.dataset.badges = badges.shape ?? 'seal'
  dialog.dataset.theme = options.theme ?? ''
  for (const n of [dialog, launcher, tracker, notification])
    n?.setAttribute('data-language-ignore', '')
  if (notification) {
    notification.hidden = true
    notification.setAttribute('role', 'status')
    notification.setAttribute('aria-live', 'polite')
  }
  if (options.hero) header.append(image(options.hero, 'hero'))
  close.type = 'button'
  close.autofocus = true
  close.onclick = () => dialog.close()
  heading.append(title, count)
  header.append(heading, close)
  dialog.append(header, warning, grid)
  document.body.append(dialog)
  dialog.addEventListener('click', (e) => {
    if (e.target !== dialog) return
    const r = dialog.getBoundingClientRect()
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
      dialog.close()
  })
  dialog.addEventListener('keydown', (e) => e.stopPropagation())
  dialog.addEventListener('keyup', (e) => e.stopPropagation())
  const locale = () => options.locale?.() || document.documentElement.lang || 'en'
  const labels = () => (options.labels ?? achievementLabels)(locale())
  const fmt = (id: string, n: number) => options.format?.(id, n, locale()) ?? String(n)
  const rank = (i: number) => labels().ranks[i - 1] ?? String(i)
  const dir = () => (/^(ar|he|fa|ur)\b/i.test(locale()) ? 'rtl' : 'ltr')
  const pinned = (list: AchievementProgress[]) => list.find((x) => x.pinned && !x.completed)
  const numbers = (p: AchievementProgress, running: boolean) => {
    const value =
      running && ['max', 'min', 'streak'].includes(p.rule) ? p.currentRun : p.personalBest
    const pair = [value === null && p.rule === 'min' ? '–' : fmt(p.id, value ?? 0)]
    if (p.nextTarget !== null) pair.push(fmt(p.id, p.nextTarget))
    return pair.join(' / ')
  }
  const info = (p: AchievementProgress) => describe(p.id, locale())
  const mini = (p: AchievementProgress, src: string | undefined, tier = p.tier) => {
    if (badges) {
      const icon = badge(p, tier, src, badges)
      icon.classList.add('wg-mini')
      return icon
    }
    return src ? image(src, 'mini') : undefined
  }
  function card(p: AchievementProgress) {
    const l = labels(),
      { name, description, image: src } = info(p)
    const pin = el('button', 'pin', p.pinned ? l.tracking : l.track)
    pin.type = 'button'
    pin.setAttribute('aria-pressed', String(p.pinned))
    pin.setAttribute('aria-label', (p.pinned ? l.tracking : l.track) + ' · ' + name)
    pin.onclick = () => a.pin(p.pinned ? null : p.id)
    if (badges)
      return badgeCard(p, {
        store: a,
        badges,
        labels: words(),
        name,
        description,
        src,
        rank,
        format: (n) => fmt(p.id, n),
        ratio: numbers(p, false),
        best: l.best,
        completed: l.complete,
        pin,
        expanded: expanded === p.id,
        expand: (show) => {
          expanded = show ? p.id : undefined
          render()
          const fresh = Array.from(grid.children).find(
            (x) => (x as HTMLElement).dataset.id === p.id,
          ) as HTMLElement | undefined
          if (!fresh) return
          fresh.querySelector<HTMLButtonElement>('.wg-explore')?.focus({ preventScroll: true })
          const box = grid.getBoundingClientRect(),
            bounds = fresh.getBoundingClientRect()
          if (bounds.top < box.top || bounds.bottom > box.bottom)
            grid.scrollTop += bounds.top - box.top - 10
        },
      })
    const item = el('article', 'item')
    item.dataset.id = p.id
    item.dataset.tier = String(p.tier)
    item.dataset.pinned = String(p.pinned && !p.completed)
    const icon = el('div', 'icon')
    if (src) icon.append(image(src, 'art'))
    else icon.textContent = '★'
    const text = el('div', 'copy'),
      row = el('div', 'row')
    row.append(el('h3', 'name', name))
    if (!p.completed) row.append(pin)
    const medals = el('div', 'tiers')
    for (const [index, n] of p.tiers.entries()) {
      const chip = el('span', 'tier', fmt(p.id, n))
      chip.dataset.state = index < p.tier ? 'earned' : index === p.tier ? 'next' : 'locked'
      chip.title = rank(index + 1) + ' · ' + fmt(p.id, n)
      if (index === p.tier) chip.setAttribute('aria-current', 'step')
      medals.append(chip)
    }
    const status = el('div', 'status'),
      ratio = el('bdi', 'ratio', numbers(p, false))
    ratio.dir = 'ltr'
    const stage = el(
      'span',
      'rank',
      p.completed
        ? l.complete + ' · ' + rank(p.tier)
        : p.tier
          ? rank(p.tier)
          : l.next + ' · ' + rank(1),
    )
    const record = el('span', 'record', l.best + ' ')
    record.append(ratio)
    status.append(stage, record)
    text.append(row, el('p', 'description', description), medals, status)
    item.append(icon, text)
    return item
  }
  let trackerKey = ''
  let summary: HTMLButtonElement | undefined
  let summaryKey = ''
  function render() {
    const list = a.getAll(),
      l = labels(),
      loc = locale()
    if (showcase && badges) {
      const worn = list.find((x) => x.featured)
      const k = worn ? [worn.id, worn.tier, loc].join('|') : ''
      if (k !== featuredKey || showcase.hidden !== !worn) {
        showcase.replaceChildren()
        showcase.hidden = !worn
        if (worn) {
          const d = info(worn)
          showcase.append(badge(worn, worn.tier, d.image, badges))
          showcase.title = d.name + ' · ' + rank(worn.tier)
        } else showcase.removeAttribute('title')
        featuredKey = k
      }
    }
    const total = badges
      ? list.filter((p) => p.tier > 0).length + ' / ' + list.length
      : list.reduce((n, p) => n + p.tier, 0) + ' / ' + list.reduce((n, p) => n + p.tiers.length, 0)
    if (launcher) {
      const label =
        l.title + ' · ' + total + (showcase && !showcase.hidden ? ' · ' + showcase.title : '')
      if (launcher.title !== label) {
        launcher.title = label
        launcher.setAttribute('aria-label', label)
      }
      if (launcher.dataset.total !== total) launcher.dataset.total = total
    }
    if (tracker) {
      const p = pinned(list)
      const k = p ? [loc, p.id, p.tier, numbers(p, true)].join('|') : ''
      tracker.hidden = !p
      if (p && k !== trackerKey) {
        const d = info(p),
          ratio = el('bdi', 'ratio', numbers(p, true))
        ratio.dir = 'ltr'
        tracker.dir = dir()
        tracker.replaceChildren()
        const icon = mini(p, d.image)
        if (icon) tracker.append(icon)
        tracker.append(el('span', 'name', d.name), ratio)
        tracker.setAttribute(
          'aria-label',
          d.name + ' · ' + d.description + ' · ' + ratio.textContent,
        )
      }
      trackerKey = k
    }
    if (summary?.isConnected && !summary.hidden) {
      const k = [loc, total, list.find((p) => p.pinned)?.id, a.getRecentlyUnlocked().length].join(
        '|',
      )
      if (k !== summaryKey) {
        recap(summary)
        summaryKey = k
      }
    }
    if (!dialog.open) return
    const active = document.activeElement
    const focused = active?.closest<HTMLElement>('.wg-item')?.dataset.id
    const selector = active?.classList.contains('wg-wear')
      ? '.wg-wear'
      : active?.classList.contains('wg-explore')
        ? '.wg-explore'
        : '.wg-pin'
    const scroll = grid.scrollTop
    dialog.dir = dir()
    dialog.lang = loc
    title.textContent = options.title?.(loc) ?? l.title
    dialog.setAttribute('aria-label', l.title)
    const earned = el('bdi', 'ratio', total)
    earned.dir = 'ltr'
    count.replaceChildren((badges ? words().collection : l.earned) + ' · ', earned)
    close.setAttribute('aria-label', l.close)
    warning.hidden = a.isPersistent()
    warning.textContent = l.temporary
    grid.replaceChildren(...list.map(card))
    grid.scrollTop = scroll
    if (focused)
      Array.from(grid.children)
        .find((x) => (x as HTMLElement).dataset.id === focused)
        ?.querySelector<HTMLButtonElement>(selector)
        ?.focus({ preventScroll: true })
  }
  const queue: Unlock[] = []
  let timer: ReturnType<typeof setTimeout> | undefined
  function clear() {
    clearTimeout(timer)
    timer = undefined
    queue.length = 0
    if (notification) {
      notification.hidden = true
      notification.replaceChildren()
    }
  }
  function show() {
    if (!notification || timer !== undefined) return
    const award = queue.shift()
    if (!award) {
      notification.hidden = true
      return
    }
    const d = describe(award.id, locale())
    notification.dir = dir()
    notification.replaceChildren()
    const icon = mini(a.getProgress(award.id), d.image, award.tier)
    if (icon) notification.append(icon)
    notification.append(
      el('strong', 'name', d.name),
      el('span', 'award', labels().unlocked + ' · ' + rank(award.tier)),
    )
    notification.hidden = false
    timer = setTimeout(() => {
      timer = undefined
      show()
    }, options.duration ?? 1800)
  }
  const off = a.onUnlock((e) => {
    if (notification) {
      queue.push(e)
      show()
    }
  })
  function recap(button: HTMLButtonElement) {
    if (summary && summary !== button) summary.onclick = null
    summary = button
    summaryKey = ''
    const l = labels(),
      recent = a.getRecentlyUnlocked(),
      p = pinned(a.getAll()),
      last = recent.at(-1)
    button.setAttribute('data-language-ignore', '')
    button.dir = dir()
    button.type = 'button'
    button.setAttribute('aria-haspopup', 'dialog')
    button.replaceChildren()
    const goal = last ? a.getProgress(last.id) : p
    if (goal) {
      const d = info(goal)
      const icon = mini(goal, d.image)
      if (icon) button.append(icon)
      button.append(el('strong', 'name', d.name))
      const result = last
        ? rank(last.tier) + ' · +' + recent.length
        : l.next + ' · ' + '\u2066' + numbers(goal, false) + '\u2069'
      button.append(el('span', 'result', result))
    } else button.textContent = l.title
    button.onclick = open
  }
  function open() {
    if (dialog.open) return
    clear()
    expanded = undefined
    dialog.showModal()
    render()
    grid.scrollTop = 0
    close.focus()
  }
  launcher?.setAttribute('aria-haspopup', 'dialog')
  launcher?.addEventListener('click', open)
  const unsubscribe = a.subscribe(render)
  const observer = new MutationObserver(() => {
    clear()
    render()
  })
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] })
  render()
  return {
    dialog,
    open,
    close: () => dialog.close(),
    refresh: () => {
      featuredKey = ''
      trackerKey = ''
      render()
    },
    clear,
    recap,
    destroy() {
      clear()
      if (summary) summary.onclick = null
      if (showcase) {
        showcase.hidden = true
        showcase.replaceChildren()
      }
      observer.disconnect()
      off()
      unsubscribe()
      launcher?.removeEventListener('click', open)
      dialog.close()
      dialog.remove()
    },
  }
}
