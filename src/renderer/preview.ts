import { defaults } from '../shared/config'
import { modelIds, preferredModel, recognitionLanguageIds, supportsLanguage } from '../shared/models'
import { sample, type API, type Snapshot } from '../shared/api'

const listeners = new Set<(snapshot: Snapshot) => void>()
let settings = defaults
try {
  const stored = localStorage.getItem('autotext-preview')
  if (stored) {
    const saved = JSON.parse(stored) as Partial<typeof defaults>
    const asrModel = modelIds.find((id) => id === saved.asrModel) ?? defaults.asrModel
    settings = { ...defaults, ...saved, asrModel, translation: { ...defaults.translation, ...saved.translation } }
    if (!recognitionLanguageIds.includes(settings.sourceLanguage)) settings.sourceLanguage = defaults.sourceLanguage
    if (!supportsLanguage(asrModel, settings.sourceLanguage)) {
      settings.asrModel = preferredModel(settings.sourceLanguage) ?? defaults.asrModel
    }
  }
} catch { /* Browser previews can run without writable storage. */ }

const state: Snapshot = {
  settings, keys: [], phase: 'idle', level: 0, segments: sample,
  overlayOpen: false, demo: true, recognitionModel: { id: settings.asrModel, phase: 'missing' }, update: { phase: 'unsupported' }
}
const publish = () => listeners.forEach((listener) => listener({ ...state }))
const unavailable = { ok: false, message: '请在 AutoText 桌面应用中使用此功能。' } as const
export const preview: API = {
  async info() { return { platform: 'browser', version: '0.8.0', systemAudio: true, appleTranslation: false, packaged: false, shortcut: '⌘⇧R', overlayShortcut: '⌘⇧U' } },
  async state() { return { ...state } },
  observe(fn) { listeners.add(fn); return () => listeners.delete(fn) },
  stopRequested: () => () => undefined,
  navigateRequested: () => () => undefined,
  async save(next, keys) {
    if (keys && Object.keys(keys).length) return unavailable
    state.settings = next
    try { localStorage.setItem('autotext-preview', JSON.stringify(next)) } catch { /* volatile preview */ }
    publish()
    return { ok: true, message: '已保存预览设置。' }
  },
  async selectRecognitionLanguage(sourceLanguage) {
    const asrModel = preferredModel(sourceLanguage)
    if (!asrModel) return { ok: false, message: '没有支持该语言的内置模型。' }
    state.recognitionModel = { id: asrModel, phase: 'missing', detail: '请在桌面应用中下载模型。' }
    return preview.save({ ...state.settings, asrModel, sourceLanguage })
  },
  async prepareModel(asrModel) {
    if (!supportsLanguage(asrModel, state.settings.sourceLanguage)) return { ok: false, message: '此模型不支持所选语言。' }
    state.recognitionModel = { id: asrModel, phase: 'missing', detail: '请在桌面应用中下载模型。' }
    return preview.save({ ...state.settings, asrModel })
  },
  async testTranslation() { return unavailable },
  async openAppleTranslationSettings() { return unavailable },
  async preparing() { return false },
  async captureReady() { return unavailable },
  async captureFailed() {},
  audio() {},
  async stop() {},
  async overlay(open) { state.overlayOpen = open; publish() },
  async demo(enabled) { state.demo = enabled; state.segments = enabled ? sample : []; publish() },
  async clear() { state.demo = false; state.segments = []; publish() },
  async export(format) {
    const text = state.segments.map((item, index) => {
      const body = [item.text, item.translation].filter(Boolean).join('\n')
      const time = (seconds: number) => new Date(seconds * 1000).toISOString().slice(11, 23).replace('.', ',')
      return format === 'txt' ? body : `${index + 1}\n${time(item.at)} --> ${time(item.end)}\n${body}`
    }).join('\n\n')
    const link = document.createElement('a')
    link.download = `AutoText-示例.${format}`
    link.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' }))
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 1000)
    return { ok: true, message: '字幕已导出。' }
  },
  async historyList() { return [] },
  async historyRead() { throw new Error(unavailable.message) },
  async historySaveLive() { return unavailable },
  async historySaveFile() { return unavailable },
  async historyRename() { return unavailable },
  async historyEdit() { return unavailable },
  async historyTrash() { return unavailable },
  async historyOpenAudio() { return unavailable },
  async historyExport() { return unavailable },
  async update() {},
  async audioSettings() {},
  async fileBegin() { return unavailable },
  async fileChunk() { return unavailable },
  async fileEnd() {},
  async fileCopy() { return unavailable },
  async fileExport() { return unavailable }
}
