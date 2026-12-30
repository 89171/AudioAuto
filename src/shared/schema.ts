import { z } from 'zod'
import { serviceTranslatorIds, translatorIds } from './config'
import { defaultModel, modelIds, preferredModel, recognitionLanguageIds, supportsLanguage } from './models'

export const recognitionLanguageSchema = z.enum(recognitionLanguageIds)
const language = z.enum(['auto', 'zh', 'en', 'ja', 'ko', 'fr', 'de', 'es', 'ru', 'pt'])
const endpoint = z.string().trim().max(2048)
const model = z.string().trim().max(240)
const profile = z.object({ endpoint, model })
export const glossaryTermSchema = z.object({
  source: recognitionLanguageSchema,
  target: language.exclude(['auto']),
  term: z.string().trim().min(1).max(80).refine((value) => !/[\r\n]/.test(value)),
  replacement: z.string().trim().min(1).max(120).refine((value) => !/[\r\n]/.test(value))
})
export const settingsSchema = z.object({
  asrModel: z.enum(modelIds).default(defaultModel),
  sourceLanguage: recognitionLanguageSchema,
  audioSource: z.enum(['system', 'input']),
  inputDevice: z.string().max(256),
  translation: z.object({
    enabled: z.boolean(),
    glossary: z.array(glossaryTermSchema).max(120).default([]),
    provider: z.enum(translatorIds),
    target: language.exclude(['auto']),
    profiles: z.object({ libre: profile, openai: profile, deepl: profile })
  }),
  overlay: z.object({
    mode: z.enum(['both', 'original', 'translation']),
    fontSize: z.number().int().min(16).max(34),
    opacity: z.number().min(0.35).max(1),
    position: z.enum(['top', 'bottom']),
    clickThrough: z.boolean()
  })
}).transform((settings) => {
  const { asrModel, sourceLanguage } = settings
  return supportsLanguage(asrModel, sourceLanguage)
    ? settings
    : { ...settings, asrModel: preferredModel(sourceLanguage) ?? defaultModel }
})
// Keep accepting existing encrypted credentials when reading older preference files.
const secretId = z.enum(['whisper', 'funasr', 'tinyasr', 'compatible', ...serviceTranslatorIds])
export const secretIdsSchema = z.array(secretId)
export const secretsSchema = z.partialRecord(secretId, z.string().trim().max(8192))
