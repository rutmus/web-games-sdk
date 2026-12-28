import { replayDisclosure } from './replay.js'
/** Only ask at a game-defined break. Never create a visitor id to decide when to ask. */
export type Invitation = {
  providerName?: string
  brand: string
  name: string
  accent?: string
  after?: number
  /** Optional first-party, relative link to the game's full notice. */
  notice?: string
  /** Queue the invitation for a settled [data-game-home] instead of showing at intermission. */
  home?: { policyUrl: string; progressKey?: string }
  replayNotice?: string
}
export function invitation(input?: Invitation) {
  if (input === undefined) return
  const { brand, name, accent = '#98e2b0', after = 3, notice } = input
  if (
    ![brand, name].every((s) => typeof s === 'string' && s.trim() && s.length <= 80) ||
    typeof accent !== 'string' ||
    !/^#[a-f0-9]{6}$/i.test(accent) ||
    !Number.isSafeInteger(after) ||
    after < 2 ||
    (notice !== undefined &&
      (typeof notice !== 'string' || !/^\/[a-z0-9_/-]+$/i.test(notice) || notice.includes('//')))
  )
    throw Error('Invalid invitation')
  if (
    input.home !== undefined &&
    (!input.home ||
      typeof input.home.policyUrl !== 'string' ||
      !/^https:\/\/[^/?#@\s]+(?:\/[a-z0-9_/-]*)?$/i.test(input.home.policyUrl) ||
      (input.home.progressKey !== undefined &&
        !/^[a-z0-9.:-]{1,96}$/i.test(input.home.progressKey)))
  )
    throw Error('Invalid home invitation')
  const { providerName = 'PostHog' } = input
  if (typeof providerName !== 'string' || !providerName.trim() || providerName.length > 80)
    throw Error('Invalid invitation provider')
  return {
    brand,
    name,
    accent,
    after,
    notice,
    providerName,
    home: input.home && { policyUrl: input.home.policyUrl, progressKey: input.home.progressKey },
    replay: replayDisclosure(input.replayNotice),
  }
}
// Standalone builds serialize this function. All inputs are explicit.
export function invite(
  config: NonNullable<ReturnType<typeof invitation>>,
  key: string,
  start: string,
  signal: AbortSignal,
  blocked: () => boolean,
  choose: (yes: boolean, disclosure?: string) => boolean,
) {
  const words: Record<string, [string, string, string, string, string]> = {
    en: [
      'Help improve the game',
      'May we use PostHog to link visits, traffic sources and plays in this browser for 180 days? No recordings. Change this in Privacy anytime.',
      'Allow',
      'No thanks',
      'Privacy',
    ],
    he: [
      'עזרו לנו לשפר את המשחק',
      'אפשר להשתמש ב־PostHog כדי לקשר בין ביקורים, מקורות הגעה ומשחקים בדפדפן הזה ל־180 יום? ללא הקלטות. אפשר לשנות בהגדרות הפרטיות בכל עת.',
      'אישור',
      'לא תודה',
      'פרטיות',
    ],
    ar: [
      'ساعدنا في تحسين اللعبة',
      'هل تسمح باستخدام PostHog لربط الزيارات ومصادرها ومرات اللعب في هذا المتصفح لمدة 180 يومًا؟ دون تسجيلات. يمكنك التغيير في إعدادات الخصوصية.',
      'سماح',
      'لا شكرًا',
      'الخصوصية',
    ],
    es: [
      'Ayúdanos a mejorar el juego',
      '¿Podemos usar PostHog para vincular visitas, fuentes de tráfico y partidas en este navegador durante 180 días? Sin grabaciones. Puedes cambiarlo en Privacidad.',
      'Permitir',
      'No, gracias',
      'Privacidad',
    ],
    fr: [
      'Aidez-nous à améliorer le jeu',
      'Peut-on utiliser PostHog pour relier visites, sources et parties dans ce navigateur pendant 180 jours ? Aucun enregistrement vidéo. Modifiable dans Confidentialité.',
      'Autoriser',
      'Non merci',
      'Confidentialité',
    ],
    it: [
      'Aiutaci a migliorare il gioco',
      'Possiamo collegare visite, provenienza e partite in questo browser con PostHog per 180 giorni? Nessuna registrazione. Puoi cambiare idea in Privacy.',
      'Consenti',
      'No, grazie',
      'Privacy',
    ],
    de: [
      'Hilf uns, das Spiel zu verbessern',
      'Dürfen wir mit PostHog Besuche, Zugriffsquellen und Spiele in diesem Browser 180 Tage lang verknüpfen? Keine Aufnahmen. Unter Datenschutz jederzeit änderbar.',
      'Erlauben',
      'Nein danke',
      'Datenschutz',
    ],
    pt: [
      'Ajude a melhorar o jogo',
      'Podemos usar o PostHog para associar visitas, origens de tráfego e partidas neste navegador por 180 dias? Sem gravações. Mude quando quiser em Privacidade.',
      'Permitir',
      'Não, obrigado',
      'Privacidade',
    ],
    ru: [
      'Помогите улучшить игру',
      'Можно ли с помощью PostHog связывать визиты, источники переходов и партии в этом браузере в течение 180 дней? Без записи экрана. Выбор можно изменить в настройках конфиденциальности.',
      'Разрешить',
      'Нет, спасибо',
      'Конфиденциальность',
    ],
    ja: [
      'ゲーム改善にご協力ください',
      'このブラウザでの訪問、流入元、プレイを180日間、PostHog で関連付けてもよいですか？画面録画はしません。プライバシー設定で変更できます。',
      '許可する',
      '許可しない',
      'プライバシー',
    ],
    ko: [
      '게임 개선에 참여해 주세요',
      '이 브라우저에서 방문, 유입 경로와 플레이를 PostHog으로 180일 동안 연결해도 될까요? 화면은 녹화하지 않습니다. 개인정보 설정에서 변경할 수 있습니다.',
      '허용',
      '거절',
      '개인정보',
    ],
    zh: [
      '帮助我们改进游戏',
      '是否允许我们通过 PostHog 将此浏览器中的访问、流量来源和游戏记录关联 180 天？不会录屏。可随时在隐私设置中更改。',
      '允许',
      '拒绝',
      '隐私',
    ],
  }
  const options = { signal }
  let count = 0,
    offered = false,
    card: HTMLElement | undefined
  function close() {
    card?.remove()
    card = undefined
  }
  function eligible() {
    try {
      return (
        !blocked() &&
        !!globalThis.crypto?.randomUUID &&
        !localStorage.getItem(key) &&
        !localStorage.getItem(key + '.choice')
      )
    } catch {
      return false
    }
  }
  function show(e: Event) {
    const rounds = (e as CustomEvent<{ rounds?: number }>).detail?.rounds
    // A game may supply a count from its existing local score screen. Never transmit it.
    if (typeof rounds === 'number' && Number.isSafeInteger(rounds)) count = Math.max(count, rounds)
    if (
      offered ||
      count < config.after ||
      !eligible() ||
      document.hidden ||
      document.querySelector('dialog[open]:not([data-game-intermission])')
    )
      return
    const lang = (document.documentElement.lang || navigator.language || 'en')
      .split('-')[0]!
      .toLowerCase()
    const [title, note, yes, no, more] = words[lang] ?? words.en!
    card = document.createElement('aside')
    card.dataset.gameInvitation = ''
    card.setAttribute('aria-label', title)
    card.setAttribute('aria-live', 'polite')
    card.dir = ['ar', 'he'].includes(lang) ? 'rtl' : 'ltr'
    card.lang = words[lang] ? lang : 'en'
    card.style.cssText =
      'position:fixed;inset:auto 0 max(14px,env(safe-area-inset-bottom));margin:auto;box-sizing:border-box;z-index:2147483646;width:min(390px,92vw);max-height:80dvh;overflow:auto;border-radius:18px;padding:17px;background:#17232b;color:white;box-shadow:0 8px 36px #0006;font:500 15px/1.4 system-ui;text-align:start;white-space:normal;overflow-wrap:anywhere;touch-action:manipulation;pointer-events:auto'
    card.style.border = '2px solid ' + config.accent
    const brand = document.createElement('bdi')
    brand.style.cssText = 'display:block;font:700 14px/1.4 system-ui;margin-bottom:6px'
    brand.style.color = config.accent
    brand.textContent = config.brand + ' · ' + config.name
    const heading = document.createElement('strong')
    heading.style.cssText = 'font:700 19px/1.25 system-ui;color:white'
    heading.textContent = title
    const copy = document.createElement('div')
    copy.style.margin = '8px 0 14px'
    const replay = config.replay
    const message = replay && (replay.words[lang] ?? replay.words.en!)
    copy.textContent = (message?.[0] ?? note).replaceAll('PostHog', () => config.providerName)
    if (config.notice || replay) {
      const link = document.createElement('a')
      link.href = replay?.url ?? config.notice!
      link.target = '_blank'
      link.rel = 'noopener noreferrer'
      link.textContent = message?.[1] ?? more
      link.style.color = 'white'
      copy.append(' ', link)
    }
    const buttons = document.createElement('div')
    buttons.style.cssText = 'display:flex;gap:10px;flex-wrap:wrap'
    const answer = (allow: boolean) => {
      if (!eligible()) {
        close()
        return
      }
      if (choose(allow, replay?.url) || !allow) close()
    }
    for (const allow of [false, true]) {
      const b = document.createElement('button')
      b.type = 'button'
      b.textContent = allow ? yes : no
      b.style.cssText =
        'appearance:none;position:static;flex:1 1 110px;min-height:44px;height:auto;padding:8px;cursor:pointer;border-radius:10px;background:#eff6f4;color:#132028;font:700 15px/1.2 system-ui;text-shadow:none;box-shadow:none;border:none;white-space:normal'
      b.addEventListener('click', () => answer(allow))
      buttons.append(b)
    }
    card.append(brand, heading, copy, buttons)
    card.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') answer(false)
    })
    for (const name of [
      'click',
      'keydown',
      'keyup',
      'pointerdown',
      'pointerup',
      'touchstart',
      'touchend',
    ])
      card.addEventListener(name, (e) => e.stopPropagation())
    ;(document.querySelector('dialog[open][data-game-intermission]') ?? document.body).append(card)
    offered = true
  }
  window.addEventListener(
    start,
    () => {
      close()
      count++
    },
    options,
  )
  window.addEventListener('game:intermission', show, options)
  window.addEventListener('game:resume', close, options)
  window.addEventListener('game:preferences', close, options)
  window.addEventListener(
    'storage',
    () => {
      if (!eligible()) close()
    },
    options,
  )
  signal.addEventListener('abort', close, { once: true })
  return close
}
