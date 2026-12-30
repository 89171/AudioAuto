// Language codes accepted by the pinned TinyASR runtime for each weight file.
const tinyPacks = {
  'en-ru-uk': ['en', 'ru', 'uk'],
  'en-es-it-pt': ['es', 'it', 'pt'],
  uz: ['uz', 'uz-Cyrl', 'uz-Latin-Russian'],
  fa: ['fa'],
  'en-km': ['km'],
  ar: ['ar', 'ar-EG', 'ar-Levantine', 'ar-Gulf', 'ar-IQ', 'ar-MA', 'ar-DZ', 'ar-TN', 'ar-LY', 'ar-SD', 'ar-YE', 'ar-MR'],
  'id-ms': ['id', 'ms'],
  'fr-de': ['fr', 'de'],
  zh: ['zh', 'zh-Hant'],
  'tr-az': ['tr', 'az'],
  'hi-mr-ur': ['hi', 'hi-Deva', 'mr', 'mr-Deva', 'ur'],
  'pl-cs-sk': ['pl', 'cs', 'sk'],
  'bg-sr-hr-bs-sl-mk': ['bg', 'sr', 'sr-Latn', 'hr', 'bs', 'sl', 'mk'],
  ko: ['ko'],
  vi: ['vi'],
  'nl-sv-no-da-is-af': ['nl', 'sv', 'no', 'nn', 'da', 'is', 'af'],
  ja: ['ja', 'ja-Hira', 'ja-Kana'],
  he: ['he'],
  'kk-ky': ['kk', 'ky'],
  'th-lo': ['th', 'lo'],
  my: ['my'],
  'gu-bn-pa-si-or-as': ['gu', 'pa', 'si', 'or', 'as'],
  'ta-te-kn-ml': ['ta', 'te', 'kn', 'ml'],
  'hu-fi-et': ['hu', 'fi', 'et'],
  'ro-sq': ['ro', 'sq'],
  el: ['el'],
  'ka-hy': ['ka', 'hy'],
  yue: ['yue'],
  'lt-lv': ['lt', 'lv'],
  ku: ['kmr', 'ckb'],
  'tt-ba': ['tt', 'ba'],
  mn: ['mn'],
  tg: ['tg'],
  tk: ['tk'],
  am: ['am'],
  be: ['be'],
  bn: ['bn']
} as const

export type TinyPack = keyof typeof tinyPacks
type TinyLanguage = typeof tinyPacks[TinyPack][number]

const tinyCodes: Partial<Record<TinyLanguage, string>> = {
  zh: 'zh-Hans', uz: 'uz-Latn', 'sr-Latn': 'sr_latn',
  no: 'no-Bokmål', nn: 'no-Nynorsk', kmr: 'ku-Kurmanji', ckb: 'ku-Sorani'
}

const packsByLanguage = new Map<string, TinyPack>()
for (const pack of Object.keys(tinyPacks) as TinyPack[]) {
  for (const language of tinyPacks[pack]) packsByLanguage.set(language, pack)
}

export const tinyLanguages = Object.values(tinyPacks).flat()
export const tinyPackFor = (language: string) => packsByLanguage.get(language)
export const tinyLanguageCode = (language: string) => tinyCodes[language as TinyLanguage] ?? language
