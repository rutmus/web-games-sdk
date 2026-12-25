import { ar, de, es, fr, he, it, ja, ko, pt, ru, zh } from '@rutmus/web-games-sdk/locales'
import type { Dictionary } from '@rutmus/web-games-sdk'

// These three messages belong to this game. Buttons and dialogs use the shared vocabulary.
export const messages = {
  en: {
    collect: 'Collect a star',
    stars: { one: '{count} star collected', other: '{count} stars collected' },
    note: 'Stars save locally. This demo discards feedback.',
  },
  he: {
    ...he,
    collect: 'איסוף כוכב',
    stars: { one: 'נאסף כוכב אחד', other: 'נאספו {count} כוכבים' },
    note: 'הכוכבים נשמרים במכשיר. המשוב בהדגמה לא נשלח.',
  },
  ar: {
    ...ar,
    collect: 'اجمع نجمة',
    stars: {
      zero: 'لم تجمع أي نجمة بعد',
      one: 'جمعت نجمة واحدة',
      two: 'جمعت نجمتين',
      few: 'جمعت {count} نجوم',
      many: 'جمعت {count} نجمة',
      other: 'جمعت {count} نجمة',
    },
    note: 'تُحفظ النجوم على جهازك. لا تُرسل الملاحظات في هذا العرض.',
  },
  es: {
    ...es,
    collect: 'Recoger una estrella',
    stars: { one: '{count} estrella recogida', other: '{count} estrellas recogidas' },
    note: 'Las estrellas se guardan en tu dispositivo. Esta demo descarta los comentarios.',
  },
  fr: {
    ...fr,
    collect: 'Ramasser une étoile',
    stars: { one: '{count} étoile récoltée', other: '{count} étoiles récoltées' },
    note: 'Les étoiles restent sur cet appareil. Les avis ne sont pas envoyés dans cette démo.',
  },
  de: {
    ...de,
    collect: 'Einen Stern sammeln',
    stars: { one: '{count} Stern gesammelt', other: '{count} Sterne gesammelt' },
    note: 'Sterne werden lokal gespeichert. Diese Demo verwirft Feedback.',
  },
  pt: {
    ...pt,
    collect: 'Coletar uma estrela',
    stars: { one: '{count} estrela coletada', other: '{count} estrelas coletadas' },
    note: 'As estrelas ficam neste dispositivo. Esta demonstração descarta as opiniões.',
  },
  it: {
    ...it,
    collect: 'Raccogli una stella',
    stars: { one: '{count} stella raccolta', other: '{count} stelle raccolte' },
    note: 'Le stelle vengono salvate sul dispositivo. La demo non conserva i commenti.',
  },
  ru: {
    ...ru,
    collect: 'Собрать звезду',
    stars: {
      one: 'Собрана {count} звезда',
      few: 'Собрано {count} звезды',
      many: 'Собрано {count} звёзд',
      other: 'Собрано {count} звезды',
    },
    note: 'Звёзды сохраняются на устройстве. Демо не сохраняет отзывы.',
  },
  ko: {
    ...ko,
    collect: '별 모으기',
    stars: '모은 별 {count}개',
    note: '별은 이 기기에 저장됩니다. 이 데모에서는 의견이 저장되지 않습니다.',
  },
  zh: {
    ...zh,
    collect: '收集一颗星星',
    stars: '已收集 {count} 颗星星',
    note: '星星保存在此设备上。此演示不会保留反馈。',
  },
  ja: {
    ...ja,
    collect: '星を集める',
    stars: '集めた星：{count}個',
    note: '星はこの端末に保存されます。デモではフィードバックは送信されません。',
  },
} satisfies Record<string, Dictionary>
