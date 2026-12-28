/** Explicitly opt in to a new disclosure. A different URL requires another choice. */
export function replayDisclosure(url?: string) {
  if (url === undefined) return
  if (typeof url !== 'string' || !/^https:\/\/[^/?#@\s]+(?:\/[a-z0-9_/-]*)?$/i.test(url))
    throw Error('Expected HTTPS replay notice')
  const policy = new URL(url)
  if (policy.username || policy.password || policy.protocol !== 'https:')
    throw Error('Invalid notice')
  const words: Record<string, [string, string, string]> = {
    fa: [
      'آیا به PostHog اجازه می‌دهید برای بهبود بازی، بازدیدها و بازی‌ها را به هم مرتبط کند و روند بازی را برای ۱۸۰ روز ضبط کند؟',
      'سیاست حفظ حریم خصوصی',
      'فقط تحلیل فعال است. ضبط خاموش است.',
    ],
    el: [
      'Να επιτρέπεται στο PostHog να συνδέει επισκέψεις και παρτίδες και να καταγράφει το παιχνίδι για 180 ημέρες για να το βελτιώσουμε;',
      'Πολιτική απορρήτου',
      'Μόνο ανάλυση. Η καταγραφή είναι ανενεργή.',
    ],
    uk: [
      'Дозволити PostHog пов’язувати відвідування та сеанси гри й записувати ігровий процес протягом 180 днів для покращення гри?',
      'Політика конфіденційності',
      'Лише аналітика. Запис вимкнено.',
    ],
    bg: [
      'Разрешавате ли на PostHog да свързва посещенията и игрите и да записва играта в продължение на 180 дни, за да я подобрим?',
      'Правила за поверителност',
      'Само анализ. Записът е изключен.',
    ],
    sr: [
      'Дозвољавате ли да PostHog повезује посете и партије и снима ток игре током 180 дана ради побољшања игре?',
      'Политика приватности',
      'Само аналитика. Снимање је искључено.',
    ],
    mk: [
      'Дали дозволувате PostHog да ги поврзува посетите и партиите и да го снима играњето во текот на 180 дена за да ја подобриме играта?',
      'Политика за приватност',
      'Само аналитика. Снимањето е исклучено.',
    ],
    pl: [
      'Czy zezwalasz PostHog na łączenie wizyt i rozgrywek oraz nagrywanie przebiegu gry przez 180 dni, aby ją ulepszyć?',
      'Polityka prywatności',
      'Tylko analityka. Nagrywanie wyłączone.',
    ],
    ro: [
      'Permiți ca PostHog să asocieze vizitele cu sesiunile de joc și să înregistreze jocul timp de 180 de zile pentru a-l îmbunătăți?',
      'Politica de confidențialitate',
      'Doar analiză. Înregistrarea este oprită.',
    ],
    nl: [
      'Mag PostHog bezoeken en speelsessies koppelen en het spelverloop 180 dagen lang opnemen om het spel te verbeteren?',
      'Privacybeleid',
      'Alleen analyse. Opnemen staat uit.',
    ],
    tr: [
      'Oyunu geliştirmek için PostHog ziyaretlerini ve oyunlarını ilişkilendirip 180 gün boyunca oynanışı kaydedebilir mi?',
      'Gizlilik politikası',
      'Yalnızca analiz. Kayıt kapalı.',
    ],
    cs: [
      'Povolíte službě PostHog propojit návštěvy s hraním a po dobu 180 dnů zaznamenávat průběh hry za účelem jejího vylepšení?',
      'Zásady ochrany soukromí',
      'Pouze analýza. Nahrávání je vypnuté.',
    ],
    hu: [
      'Engedélyezed, hogy a PostHog a játék javítása érdekében összekapcsolja a látogatásokat a játékokkal, és 180 napig rögzítse a játékmenetet?',
      'Adatvédelmi tájékoztató',
      'Csak elemzés. A rögzítés ki van kapcsolva.',
    ],
    en: [
      'Allow PostHog to link visits and plays and record gameplay for 180 days to improve the game?',
      'Privacy policy',
      'Analytics only. Recording is off.',
    ],
    he: [
      'לאפשר ל־PostHog לקשר בין ביקורים ומשחקים ולהקליט את המשחק למשך 180 יום כדי שנוכל להשתפר?',
      'מדיניות פרטיות',
      'ניתוח בלבד. ההקלטה כבויה.',
    ],
    ar: [
      'هل تسمح لـ PostHog بربط الزيارات ومرات اللعب وتسجيل اللعب لمدة 180 يومًا لتحسين اللعبة؟',
      'سياسة الخصوصية',
      'التحليلات فقط. التسجيل متوقف.',
    ],
    fr: [
      'Autoriser PostHog à relier les visites et les parties et à enregistrer le jeu pendant 180 jours pour l’améliorer ?',
      'Politique de confidentialité',
      'Analyse seule. Enregistrement désactivé.',
    ],
    de: [
      'Darf PostHog 180 Tage lang Besuche und Partien verknüpfen und den Spielverlauf aufzeichnen, um das Spiel zu verbessern?',
      'Datenschutz',
      'Nur Analyse. Aufzeichnung aus.',
    ],
    es: [
      '¿Permites que PostHog vincule visitas y partidas y grabe el juego durante 180 días para mejorarlo?',
      'Política de privacidad',
      'Solo análisis. Grabación desactivada.',
    ],
    it: [
      'Consenti a PostHog di collegare visite e partite e registrare il gioco per 180 giorni per migliorarlo?',
      'Informativa sulla privacy',
      'Solo analisi. Registrazione disattivata.',
    ],
    pt: [
      'Permitir que o PostHog associe visitas e partidas e grave o jogo por 180 dias para melhorá-lo?',
      'Política de privacidade',
      'Só análise. Gravação desativada.',
    ],
    ru: [
      'Разрешить PostHog связывать визиты и партии и записывать игровой процесс в течение 180 дней для улучшения игры?',
      'Политика конфиденциальности',
      'Только аналитика. Запись отключена.',
    ],
    zh: [
      '是否允许 PostHog 在 180 天内关联访问与对局并录制游戏过程，以改进游戏？',
      '隐私政策',
      '仅分析，未开启录制。',
    ],
    ko: [
      '게임 개선을 위해 180일간 PostHog가 방문 및 플레이 기록을 연결하고 게임 화면을 녹화하도록 허용할까요?',
      '개인정보 처리방침',
      '분석만 켜져 있습니다. 녹화는 꺼져 있습니다.',
    ],
    ja: [
      'ゲームの改善のため、180日間、PostHog による訪問とプレイの関連付け、およびゲーム画面の録画を許可しますか？',
      'プライバシーポリシー',
      '分析のみ。録画はオフです。',
    ],
  }
  return { url: policy.href, words }
}
