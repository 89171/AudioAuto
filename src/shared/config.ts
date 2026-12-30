import type { z } from 'zod'
import type { glossaryTermSchema, secretsSchema, settingsSchema } from './schema'
import { defaultModel } from './models'

export const languages = {
  auto: '自动检测',
  zh: '简体中文',
  en: '英语',
  ja: '日语',
  ko: '韩语',
  fr: '法语',
  de: '德语',
  es: '西班牙语',
  ru: '俄语',
  pt: '葡萄牙语'
} as const

export const serviceTranslatorIds = ['libre', 'openai', 'deepl'] as const
export type ServiceTranslatorId = typeof serviceTranslatorIds[number]
export const translatorIds = ['apple', ...serviceTranslatorIds] as const
export type TranslatorId = typeof translatorIds[number]
export type ServiceId = keyof Secrets

export const services: Record<TranslatorId, { name: string; description: string; badge: string }> = {
  apple: { name: 'macOS 本地翻译', description: '使用 Apple 的设备端翻译。语言包安装后即可离线翻译字幕。', badge: '本机 · Apple Translation' },
  libre: { name: 'LibreTranslate', description: '使用自托管的开源机器翻译服务。', badge: '开源 · 自托管' },
  openai: { name: 'OpenAI 兼容', description: '可接入 Ollama 或提供兼容接口的模型服务。', badge: '兼容 · 本地或云端' },
  deepl: { name: 'DeepL', description: '连接 DeepL API Free 或 Pro 账户。', badge: '云端 · API' }
}

export type Settings = z.infer<typeof settingsSchema>
export type GlossaryTerm = z.infer<typeof glossaryTermSchema>
export type Secrets = z.infer<typeof secretsSchema>

export const defaults: Settings = {
  asrModel: defaultModel,
  sourceLanguage: 'zh',
  audioSource: 'system',
  inputDevice: '',
  translation: {
    enabled: false, glossary: [], provider: 'libre', target: 'zh',
    profiles: {
      libre: { endpoint: 'http://127.0.0.1:5000/translate', model: '' },
      openai: { endpoint: 'http://127.0.0.1:11434/v1/chat/completions', model: 'qwen3:4b' },
      deepl: { endpoint: 'https://api-free.deepl.com/v2/translate', model: '' }
    }
  },
  overlay: { mode: 'both', fontSize: 22, opacity: 0.9, position: 'bottom', clickThrough: false }
}
