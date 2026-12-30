import type { Secrets, Settings, TranslatorId } from './config'
import type { ModelId, RecognitionLanguage } from './models'
import type { LineEdit, MeetingStatus, TranscriptEntry, TranscriptLine, TranscriptSummary } from './library'

export type CaptureIssue = 'permission' | 'inactive-track' | 'missing-track'
export type Phase = 'idle' | 'starting' | 'running' | 'stopping' | 'error'
export type Page = 'live' | 'files' | 'history' | 'glossary' | 'recognition' | 'translation' | 'overlay' | 'about'
export type Segment = { id: string; at: number; end: number; text: string; translation?: string; final: boolean }
export type Update = { phase: 'unsupported' | 'idle' | 'checking' | 'available' | 'current' | 'downloading' | 'ready' | 'error'; detail?: string; progress?: number }
export type ModelStatus = {
  id: ModelId
  phase: 'checking' | 'missing' | 'downloading' | 'loading' | 'ready' | 'error'
  progress?: number
  detail?: string
}
export type PunctuationStatus = { phase: 'downloading'; progress: number } | { phase: 'error'; detail: string }
export type Snapshot = {
  settings: Settings
  keys: (keyof Secrets)[]
  legacyKeys?: boolean
  phase: Phase
  level: number
  segments: Segment[]
  overlayOpen: boolean
  error?: string
  audioSettingsSource?: Settings['audioSource']
  translationError?: string
  recognitionModel: ModelStatus
  punctuation?: PunctuationStatus
  meeting?: MeetingStatus
  update: Update
  demo: boolean
}
export type AppInfo = { platform: string; version: string; systemAudio: boolean; appleTranslation: boolean; packaged: boolean; shortcut: string; overlayShortcut: string }
export type Result = { ok: true; message?: string } | { ok: false; message: string }
export type FileChunkResult = { ok: true; text: string } | { ok: false; message: string }
export interface API {
  info(): Promise<AppInfo>
  state(): Promise<Snapshot>
  observe(fn: (state: Snapshot) => void): () => void
  stopRequested(fn: () => void): () => void
  navigateRequested(fn: (page: Page) => void): () => void
  save(settings: Settings, keys?: Secrets): Promise<Result>
  selectRecognitionLanguage(language: RecognitionLanguage): Promise<Result>
  prepareModel(id: ModelId): Promise<Result>
  testTranslation(settings: Settings, provider: TranslatorId, keys?: Secrets, appleSource?: RecognitionLanguage): Promise<Result>
  openAppleTranslationSettings(): Promise<Result>
  preparing(recordMeeting?: boolean): Promise<boolean>
  captureReady(): Promise<Result>
  captureFailed(message: string, issue?: CaptureIssue): Promise<void>
  audio(pcm: ArrayBuffer, level: number): void
  stop(): Promise<void>
  overlay(open: boolean): Promise<void>
  demo(enabled: boolean): Promise<void>
  clear(): Promise<void>
  export(format: 'txt' | 'srt'): Promise<Result>
  historyList(query: string): Promise<TranscriptSummary[]>
  historyRead(id: string): Promise<TranscriptEntry>
  historySaveLive(): Promise<Result>
  historySaveFile(title: string, lines: TranscriptLine[]): Promise<Result>
  historyRename(id: string, title: string): Promise<Result>
  historyEdit(id: string, lineId: string, edit: LineEdit): Promise<Result>
  historyTrash(id: string): Promise<Result>
  historyOpenAudio(id: string): Promise<Result>
  historyExport(id: string, format: 'txt' | 'srt'): Promise<Result>
  update(action: 'check' | 'download' | 'install'): Promise<void>
  audioSettings(source?: Settings['audioSource']): Promise<void>
  fileBegin(id: string): Promise<Result>
  fileChunk(id: string, pcm: ArrayBuffer): Promise<FileChunkResult>
  fileEnd(id: string): Promise<void>
  fileCopy(text: string): Promise<Result>
  fileExport(name: string, text: string): Promise<Result>
}

declare global { interface Window { autotext?: API } }

export const sample: Segment[] = [
  { id: 'sample-1', at: 0, end: 5, text: 'Let’s start with a quick look at the agenda for today.', translation: '我们先快速看一下今天的议程。', final: true },
  { id: 'sample-2', at: 6, end: 11, text: 'We have two updates to share before the discussion.', translation: '在讨论之前，我们有两项进展要分享。', final: true },
  { id: 'sample-3', at: 12, end: 17, text: 'I’ll hand it over to the design team in a moment.', translation: '稍后我会把时间交给设计团队。', final: true }
]
