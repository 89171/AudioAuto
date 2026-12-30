import { tinyLanguages, tinyPackFor } from './tiny-models'

export const modelIds = ['tiny-zh', 'paraformer-zh', 'whisper-tiny'] as const
export type ModelId = typeof modelIds[number]
export const defaultModel: ModelId = 'tiny-zh'

export const modelLabels = {
  'tiny-zh': { name: 'TinyASR', detail: '多语种 · 按语言下载', size: '约 33–43 MB' },
  'paraformer-zh': { name: 'FunASR Paraformer', detail: '普通话和英语', size: '约 82 MB' },
  'whisper-tiny': { name: 'Whisper Tiny', detail: '多语种 · 自动检测语言', size: '约 104 MB' }
} satisfies Record<ModelId, { name: string; detail: string; size: string }>

// These language tokens are present in the bundled Whisper Tiny model's encoder metadata.
const whisperLanguages = [
  'auto', 'en', 'zh', 'de', 'es', 'ru', 'ko', 'fr', 'ja', 'pt', 'tr', 'pl', 'ca', 'nl', 'ar', 'sv', 'it',
  'id', 'hi', 'fi', 'vi', 'he', 'uk', 'el', 'ms', 'cs', 'ro', 'da', 'hu', 'ta', 'no', 'th', 'ur', 'hr',
  'bg', 'lt', 'la', 'mi', 'ml', 'cy', 'sk', 'te', 'fa', 'lv', 'bn', 'sr', 'az', 'sl', 'kn', 'et', 'mk',
  'br', 'eu', 'is', 'hy', 'ne', 'mn', 'bs', 'kk', 'sq', 'sw', 'gl', 'mr', 'pa', 'si', 'km', 'sn', 'yo',
  'so', 'af', 'oc', 'ka', 'be', 'tg', 'sd', 'gu', 'am', 'yi', 'lo', 'uz', 'fo', 'ht', 'ps', 'tk', 'nn',
  'mt', 'sa', 'lb', 'my', 'bo', 'tl', 'mg', 'as', 'tt', 'haw', 'ln', 'ha', 'ba', 'jw', 'su'
] as const
const paraformerLanguages = ['zh', 'en'] as const

export const recognitionLanguageIds = [...new Set([...whisperLanguages, ...paraformerLanguages, ...tinyLanguages])]
export type RecognitionLanguage = typeof recognitionLanguageIds[number]

const whisperSupport = new Set<string>(whisperLanguages)
const paraformerSupport = new Set<string>(paraformerLanguages)
const priority: readonly ModelId[] = ['whisper-tiny', 'paraformer-zh', 'tiny-zh']

export function supportsLanguage(model: ModelId, language: string) {
  if (model === 'whisper-tiny') return whisperSupport.has(language)
  if (model === 'paraformer-zh') return paraformerSupport.has(language)
  return tinyPackFor(language) !== undefined
}

export function preferredModel(language: RecognitionLanguage) {
  return priority.find((model) => supportsLanguage(model, language))
}

const languageNames = new Intl.DisplayNames('zh-CN', { type: 'language' })
const labels: Partial<Record<RecognitionLanguage, string>> = {
  auto: '自动检测', zh: '中文（普通话）', 'zh-Hant': '普通话（繁体输出）', yue: '粤语',
  'sr-Latn': '塞尔维亚语（拉丁字母）', 'uz-Latin-Russian': '乌兹别克语（拉丁字母，保留俄语）',
  'hi-Deva': '印地语（仅天城文）', 'mr-Deva': '马拉地语（仅天城文）',
  'ja-Hira': '日语（平假名）', 'ja-Kana': '日语（片假名）',
  'ar-Levantine': '阿拉伯语（黎凡特）', 'ar-Gulf': '阿拉伯语（海湾）',
  kmr: '库尔德语（库尔曼吉）', ckb: '库尔德语（索拉尼）', jw: '爪哇语'
}

export const recognitionLanguageLabel = (language: RecognitionLanguage) => labels[language] ?? languageNames.of(language) ?? language

const commonLanguages: readonly RecognitionLanguage[] = ['auto', 'zh', 'zh-Hant', 'yue', 'en', 'ja', 'ko', 'fr', 'de', 'es', 'ru', 'pt']
const otherLanguages = recognitionLanguageIds.filter((language) => !commonLanguages.includes(language))
const collator = new Intl.Collator('zh-CN')
otherLanguages.sort((a, b) => collator.compare(recognitionLanguageLabel(a), recognitionLanguageLabel(b)))
export const recognitionLanguageOptions = [...commonLanguages, ...otherLanguages]
  .map((language): [RecognitionLanguage, string] => [language, recognitionLanguageLabel(language)])
