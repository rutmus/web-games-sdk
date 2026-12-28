/** The host owns the home marker, the theme and the actual consent store. */
export type HomeInvitationOptions = {
  name: string
  policyUrl: string
  progressKey: string
  after?: number
  startEvent?: string
  undecided: () => boolean
  ready: () => boolean
  choose: (yes: boolean) => boolean
  signal?: AbortSignal
}

/** Self-contained for static script generation. Only answer the analytics question. */
export function mountHomeInvitation(opts: HomeInvitationOptions) {
  const { name, policyUrl, progressKey, after = 3, startEvent = 'game:start', signal } = opts
  if (
    !/^https:\/\/[^/?#@\s]+(?:\/[a-z0-9_/-]*)?$/i.test(policyUrl) ||
    !progressKey ||
    !Number.isSafeInteger(after) ||
    after < 2
  )
    throw Error('Invalid home invitation')
  const words: Record<string, [string, string, string, string, string, string]> = {
    en: [
      'Help improve {game}',
      'Share gameplay insights to help us improve the game.',
      'You can change your choice anytime in Privacy settings.',
      'Privacy policy',
      'No thanks',
      'Allow',
    ],
    he: [
      'עזרו לנו לשפר את {game}',
      'שיתוף מידע על אופן המשחק יעזור לנו לשפר אותו.',
      'אפשר לשנות את הבחירה בכל עת בהגדרות הפרטיות.',
      'מדיניות פרטיות',
      'לא תודה',
      'אישור',
    ],
    ar: [
      'ساعدنا في تحسين {game}',
      'شاركنا معلومات عن طريقة اللعب لمساعدتنا على تحسين اللعبة.',
      'يمكنك تغيير اختيارك في أي وقت من إعدادات الخصوصية.',
      'سياسة الخصوصية',
      'لا شكرًا',
      'سماح',
    ],
    de: [
      'Hilf uns, {game} zu verbessern',
      'Teile Informationen zum Spielverlauf, damit wir das Spiel verbessern können.',
      'Du kannst deine Wahl jederzeit in den Datenschutzeinstellungen ändern.',
      'Datenschutz',
      'Nein danke',
      'Erlauben',
    ],
    fr: [
      'Aidez-nous à améliorer {game}',
      'Partagez des informations sur vos parties pour nous aider à améliorer le jeu.',
      'Vous pouvez changer d’avis à tout moment dans les paramètres de confidentialité.',
      'Politique de confidentialité',
      'Non merci',
      'Autoriser',
    ],
    es: [
      'Ayúdanos a mejorar {game}',
      'Comparte información sobre tus partidas para ayudarnos a mejorar el juego.',
      'Puedes cambiar tu elección en cualquier momento en los ajustes de privacidad.',
      'Política de privacidad',
      'No, gracias',
      'Permitir',
    ],
    it: [
      'Aiutaci a migliorare {game}',
      'Condividi informazioni sulle tue partite per aiutarci a migliorare il gioco.',
      'Puoi cambiare la tua scelta in qualsiasi momento nelle impostazioni sulla privacy.',
      'Informativa sulla privacy',
      'No, grazie',
      'Consenti',
    ],
    pt: [
      'Ajude a melhorar {game}',
      'Compartilhe informações sobre suas partidas para nos ajudar a melhorar o jogo.',
      'Você pode mudar sua escolha a qualquer momento nas configurações de privacidade.',
      'Política de privacidade',
      'Não, obrigado',
      'Permitir',
    ],
    ru: [
      'Помогите улучшить {game}',
      'Поделитесь сведениями о том, как вы играете, чтобы мы могли улучшить игру.',
      'Вы можете изменить свой выбор в любое время в настройках конфиденциальности.',
      'Политика конфиденциальности',
      'Нет, спасибо',
      'Разрешить',
    ],
    ja: [
      '{game} の改善にご協力ください',
      'ゲームの改善のため、プレイに関する情報を共有してください。',
      'この選択はプライバシー設定でいつでも変更できます。',
      'プライバシーポリシー',
      'いいえ',
      '許可する',
    ],
    ko: [
      '{game} 개선에 참여해 주세요',
      '더 나은 게임을 만들 수 있도록 플레이 정보를 공유해 주세요.',
      '개인정보 설정에서 언제든지 선택을 변경할 수 있어요.',
      '개인정보 처리방침',
      '괜찮아요',
      '허용',
    ],
    zh: [
      '帮助我们改进 {game}',
      '分享游戏体验数据，帮助我们改进游戏。',
      '你可以随时在隐私设置中更改选择。',
      '隐私政策',
      '不用了',
      '允许',
    ],
    fa: [
      'به بهبود {game} کمک کنید',
      'با اشتراک‌گذاری اطلاعاتی درباره نحوه بازی، به ما در بهبود بازی کمک کنید.',
      'هر زمان بخواهید می‌توانید انتخابتان را در تنظیمات حریم خصوصی تغییر دهید.',
      'سیاست حفظ حریم خصوصی',
      'نه، ممنون',
      'اجازه می‌دهم',
    ],
    el: [
      'Βοηθήστε μας να βελτιώσουμε το {game}',
      'Μοιραστείτε πληροφορίες για το πώς παίζετε για να μας βοηθήσετε να βελτιώσουμε το παιχνίδι.',
      'Μπορείτε να αλλάξετε την επιλογή σας ανά πάσα στιγμή στις ρυθμίσεις απορρήτου.',
      'Πολιτική απορρήτου',
      'Όχι, ευχαριστώ',
      'Να επιτρέπεται',
    ],
    uk: [
      'Допоможіть покращити {game}',
      'Поділіться інформацією про те, як ви граєте, щоб допомогти нам покращити гру.',
      'Ви можете будь-коли змінити свій вибір у налаштуваннях конфіденційності.',
      'Політика конфіденційності',
      'Ні, дякую',
      'Дозволити',
    ],
    bg: [
      'Помогнете ни да подобрим {game}',
      'Споделете информация за това как играете, за да ни помогнете да подобрим играта.',
      'Можете да промените избора си по всяко време в настройките за поверителност.',
      'Правила за поверителност',
      'Не, благодаря',
      'Разрешавам',
    ],
    sr: [
      'Помозите нам да побољшамо {game}',
      'Поделите информације о томе како играте да бисмо побољшали игру.',
      'Избор можете променити у било ком тренутку у подешавањима приватности.',
      'Политика приватности',
      'Не, хвала',
      'Дозволи',
    ],
    mk: [
      'Помогнете ни да ја подобриме {game}',
      'Споделете информации за начинот на играње за да ни помогнете да ја подобриме играта.',
      'Изборот може да го промените во секое време во поставките за приватност.',
      'Политика за приватност',
      'Не, благодарам',
      'Дозволи',
    ],
    pl: [
      'Pomóż nam ulepszyć {game}',
      'Udostępnij informacje o swoich rozgrywkach, aby pomóc nam ulepszyć grę.',
      'W każdej chwili możesz zmienić swój wybór w ustawieniach prywatności.',
      'Polityka prywatności',
      'Nie, dziękuję',
      'Zezwól',
    ],
    ro: [
      'Ajută-ne să îmbunătățim {game}',
      'Trimite informații despre cum joci ca să ne ajuți să îmbunătățim jocul.',
      'Poți modifica oricând alegerea în setările de confidențialitate.',
      'Politica de confidențialitate',
      'Nu, mulțumesc',
      'Permite',
    ],
    nl: [
      'Help {game} te verbeteren',
      'Deel informatie over hoe je speelt om ons te helpen het spel te verbeteren.',
      'Je kunt je keuze altijd wijzigen in de privacyinstellingen.',
      'Privacybeleid',
      'Nee, bedankt',
      'Toestaan',
    ],
    tr: [
      '{game} oyununu geliştirmemize yardımcı ol',
      'Oyunu geliştirmemize yardımcı olmak için nasıl oynadığına dair bilgileri paylaş.',
      'Seçimini gizlilik ayarlarından istediğin zaman değiştirebilirsin.',
      'Gizlilik politikası',
      'Hayır, teşekkürler',
      'İzin ver',
    ],
    cs: [
      'Pomozte nám vylepšit {game}',
      'Sdílejte informace o tom, jak hrajete, a pomozte nám hru vylepšit.',
      'Svou volbu můžete kdykoli změnit v nastavení soukromí.',
      'Zásady ochrany soukromí',
      'Ne, děkuji',
      'Povolit',
    ],
    hu: [
      'Segíts jobbá tenni a {game} játékot',
      'Oszd meg velünk, hogyan játszol, hogy javíthassunk a játékon.',
      'A döntésedet bármikor módosíthatod az adatvédelmi beállításokban.',
      'Adatvédelmi tájékoztató',
      'Köszönöm, nem',
      'Engedélyezés',
    ],
  }
  const controller = new window.AbortController()
  const options = { signal: controller.signal }
  const pending = progressKey + '.pending',
    starts = progressKey + '.starts'
  // A read-only design review. It cannot change a real choice or unlock tracking.
  const preview = location.hash === '#privacy-preview'
  let due = false,
    timer: number | undefined,
    dialog: HTMLDialogElement | undefined
  let observer: MutationObserver | undefined
  function close() {
    if (timer !== undefined) window.clearTimeout(timer)
    timer = undefined
    const prev = dialog
    dialog = undefined
    prev?.close()
    prev?.remove()
  }
  function destroy() {
    controller.abort()
    observer?.disconnect()
    close()
  }
  if (signal?.aborted) return destroy
  signal?.addEventListener('abort', destroy, { once: true })
  function eligible() {
    try {
      return !options.signal.aborted && (preview || opts.undecided())
    } catch {
      return false
    }
  }
  function clear() {
    try {
      if (!preview) {
        localStorage.removeItem(pending)
        sessionStorage.removeItem(starts)
      }
    } catch {}
    due = false
    observer?.disconnect()
    observer = undefined
    close()
  }
  function home() {
    if (!due || document.hidden || !eligible() || (!preview && !opts.ready())) return
    const root = document.querySelector<HTMLElement>('[data-game-home]')
    if (!root || root.closest('[hidden],[inert],[aria-hidden=true]')) return
    const selector =
      'dialog[open],[aria-modal=true]:not(dialog):not([hidden]),[role=dialog]:not([hidden]):not([aria-hidden=true]):not(dialog)'
    if (
      Array.from(document.querySelectorAll(selector)).some(
        (el) => el !== dialog && !el.closest('[hidden]'),
      )
    )
      return
    for (const el of document.body.children) {
      if (!el.shadowRoot) continue
      observer?.observe(el.shadowRoot, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['open', 'hidden', 'aria-modal'],
      })
      if (el.shadowRoot.querySelector(selector)) return
    }
    return root
  }
  function schedule() {
    const root = home()
    if (!root) {
      close()
      return
    }
    if (timer !== undefined || dialog) return
    timer = window.setTimeout(() => {
      timer = undefined
      if (home() !== root) {
        schedule()
        return
      }
      const lang = (
        root.dataset.gameHome ||
        document.documentElement.lang ||
        navigator.language ||
        'en'
      )
        .split('-')[0]!
        .toLowerCase()
      const [title, what, change, policy, no, yes] = words[lang] ?? words.en!
      const panel = document.createElement('dialog')
      if (typeof panel.showModal !== 'function') return
      dialog = panel
      panel.lang = words[lang] ? lang : 'en'
      panel.dir = ['ar', 'he', 'fa'].includes(lang) ? 'rtl' : 'ltr'
      panel.translate = false
      panel.className = 'game-invitation ph-no-capture ph-block notranslate'
      panel.dataset.gameInvitation = ''
      if (root.dataset.invitationClass) panel.className += ' ' + root.dataset.invitationClass
      panel.setAttribute('aria-labelledby', 'game-invite-title')
      panel.setAttribute('aria-describedby', 'game-invite-what game-invite-change')
      const section = document.createElement('section')
      const emblem = document.createElement('div')
      emblem.className = 'privacy-emblem'
      emblem.dir = 'ltr'
      emblem.setAttribute('aria-hidden', 'true')
      const art = root.querySelector('[data-invitation-art]')
      if (art) for (const child of art.children) emblem.append(child.cloneNode(true))
      const h = document.createElement('h2')
      h.id = 'game-invite-title'
      h.tabIndex = -1
      const [before, afterName] = title.split('{game}')
      const game = document.createElement('bdi')
      game.textContent = name
      h.append(before!, game, afterName!)
      const body = document.createElement('p')
      body.id = 'game-invite-what'
      body.textContent = what
      const reminder = document.createElement('p')
      reminder.id = 'game-invite-change'
      reminder.textContent = change
      const link = document.createElement('a')
      link.textContent = policy
      link.href = policyUrl
      link.target = '_blank'
      link.rel = 'noopener noreferrer'
      const buttons = document.createElement('div')
      buttons.className = 'privacy-actions'
      function answer(allow: boolean) {
        if (panel !== dialog || !home()) {
          close()
          return
        }
        if (preview) {
          destroy()
          return
        }
        if (opts.choose(allow) || !allow) clear()
      }
      for (const allow of [false, true]) {
        const button = document.createElement('button')
        button.type = 'button'
        if (root.dataset.invitationButton) button.className = root.dataset.invitationButton
        button.textContent = allow ? yes : no
        button.addEventListener('click', () => answer(allow))
        buttons.append(button)
      }
      panel.addEventListener('cancel', (e) => {
        e.preventDefault()
        answer(false)
      })
      panel.addEventListener('close', () => {
        if (dialog === panel) close()
      })
      for (const event of [
        'pointerdown',
        'pointerup',
        'keydown',
        'keyup',
        'click',
        'touchstart',
        'touchend',
      ])
        panel.addEventListener(event, (e) => e.stopPropagation())
      section.append(emblem, h, body, reminder, link, buttons)
      panel.append(section)
      document.body.append(panel)
      panel.showModal()
      h.focus({ preventScroll: true })
    }, 1100)
  }
  function refresh() {
    if (!eligible()) {
      clear()
      return
    }
    try {
      due = preview || localStorage.getItem(pending) === '1'
    } catch {
      due = false
    }
    if (!due) {
      close()
      return
    }
    if (!observer) {
      observer = new window.MutationObserver(schedule)
      observer.observe(document.documentElement, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['data-game-home', 'open', 'hidden', 'inert', 'aria-hidden', 'aria-modal'],
      })
    }
    schedule()
  }
  function count() {
    const n = Number(sessionStorage.getItem(starts))
    return Number.isSafeInteger(n) && n > 0 ? n : 0
  }
  window.addEventListener(
    startEvent,
    () => {
      close()
      if (preview || due || !eligible()) return
      try {
        sessionStorage.setItem(starts, String(Math.min(after, count() + 1)))
      } catch {}
    },
    options,
  )
  window.addEventListener(
    'game:intermission',
    () => {
      if (preview || due || !eligible()) return
      try {
        if (count() >= after) {
          localStorage.setItem(pending, '1')
          sessionStorage.removeItem(starts)
          refresh()
        }
      } catch {}
    },
    options,
  )
  window.addEventListener(
    'storage',
    (e) => {
      if (e.key !== pending) refresh()
    },
    options,
  )
  for (const event of ['game:policy-ready', 'game:consent-change', 'pageshow'])
    window.addEventListener(event, refresh, options)
  window.addEventListener('pagehide', close, options)
  window.addEventListener('game:resume', close, options)
  document.addEventListener('visibilitychange', schedule, options)
  document.addEventListener('close', schedule, { ...options, capture: true })
  document.addEventListener(
    'click',
    () => {
      if (due) queueMicrotask(schedule)
    },
    options,
  )
  refresh()
  return destroy
}
