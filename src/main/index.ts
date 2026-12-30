import {
  app, BrowserWindow, clipboard, desktopCapturer, dialog, globalShortcut, ipcMain, Menu, nativeImage, net, protocol,
  screen, session, shell, systemPreferences, Tray, type IpcMainInvokeEvent
} from 'electron'
import { autoUpdater } from 'electron-updater'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join, isAbsolute, relative, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { release } from 'node:os'
import { randomUUID } from 'node:crypto'
import { defaults, translatorIds, type Settings } from '../shared/config'
import { recognitionLanguageSchema, secretsSchema, settingsSchema } from '../shared/schema'
import { fileSampleRate, maxChunkSamples, maxFileSeconds } from '../shared/file-audio'
import { sample, type FileChunkResult, type ModelStatus, type Page, type PunctuationStatus, type Result, type Segment, type Snapshot, type Update } from '../shared/api'
import { createEngine, errorText, translate, type Engine, type ServiceCredential } from './services'
import { Credentials, loadSettings, storeSettings } from './store'
import { modelIds, preferredModel, supportsLanguage, type ModelId, type RecognitionLanguage } from '../shared/models'
import { BuiltInRecognition } from './built-in-recognition'
import { AppleTranslation } from './apple-translation'
import { punctuationFilename } from './model-assets'
import { finishSentence, formatPassage } from '../shared/transcript-text'
import type { TranscriptLine } from '../shared/library'
import { TranscriptLibrary, transcriptLinesSchema, type WavRecording } from './library'
import { translateWithGlossary } from './glossary'

const rendererDir = join(__dirname, '../renderer')
const appUrl = 'autotext://desktop/index.html'
protocol.registerSchemesAsPrivileged([{ scheme: 'autotext', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } }])
const preload = join(__dirname, '../preload/preload.js')
const devUrl = process.env.ELECTRON_RENDERER_URL
const darwin = process.platform === 'darwin'
const [darwinMajor, darwinMinor] = release().split('.').map(Number)
const appleTranslation = new AppleTranslation(darwin && darwinMajor >= 25)
const systemAudio = process.platform === 'win32' || (darwin && (darwinMajor > 23 || darwinMajor === 23 && darwinMinor >= 2))
const macMark = darwin ? '⌘⇧' : 'Ctrl+Shift+'
let main: BrowserWindow | null = null
let overlay: BrowserWindow | null = null
let tray: Tray | null = null
let quitting = false
let credentials = new Credentials()
let translationCredential: ServiceCredential | undefined
let engine: Engine | undefined
let recognition: BuiltInRecognition
let captureSettings = defaults
let library: TranscriptLibrary
let recordMeeting = false
let savedLiveId: string | undefined
let meeting: {
  id: string
  createdAt: number
  lines: Segment[]
  writer?: WavRecording
  audioSeconds?: number
  interrupted: boolean
} | undefined
const trashing = new Set<string>()
let run = 0
let began = 0
let signal = new AbortController()
let translations = Promise.resolve()
let translationCount = 0
let buffered: Segment | undefined
let levelAt = 0
let update: Update = { phase: 'unsupported' }
let fileJob: {
  id: string
  settings: Settings
  controller: AbortController
  samples: number
  running: boolean
} | undefined

const openedAudioSettings = new Set<Settings['audioSource']>()

const state: Snapshot = {
  settings: defaults, keys: [], phase: 'idle', level: 0,
  segments: [], overlayOpen: false, demo: true, recognitionModel: { id: defaults.asrModel, phase: 'checking' }, update
}

function trayImage() {
  const asset = darwin ? 'trayTemplate' : 'trayColor'
  const directory = join(app.getAppPath(), 'build')
  const image = nativeImage.createEmpty()
  image.addRepresentation({ scaleFactor: 1, buffer: readFileSync(join(directory, `${asset}.png`)) })
  image.addRepresentation({ scaleFactor: 2, buffer: readFileSync(join(directory, `${asset}@2x.png`)) })
  image.setTemplateImage(darwin)
  return image
}

function snapshot(forOverlay = false): Snapshot {
  const segments = state.demo ? sample : state.segments
  return {
    ...state, keys: credentials.keys, legacyKeys: credentials.hasLegacyKeys,
    segments: forOverlay ? segments.slice(-3) : segments
  }
}
function updateRecognitionModel(status: ModelStatus) {
  state.recognitionModel = status
  publishCapture()
}
function updatePunctuation(status?: PunctuationStatus) {
  state.punctuation = status
  publishCapture()
}
function applyRecognition(asrModel: ModelId, sourceLanguage: RecognitionLanguage): Result {
  if (asrModel !== state.settings.asrModel || sourceLanguage !== state.settings.sourceLanguage) {
    if (fileJob || !['idle', 'error'].includes(state.phase)) {
      return { ok: false, message: '请先结束转写，再更换识别模型或语言。' }
    }
    const next = { ...state.settings, asrModel, sourceLanguage }
    storeSettings(next, credentials)
    state.settings = next
  }
  void recognition.prepare(state.settings, true)
  publishCapture()
  return { ok: true }
}
function setPhase(phase: Snapshot['phase'], error?: string, audioSettingsSource?: Settings['audioSource']) {
  state.phase = phase
  state.error = error
  state.audioSettingsSource = audioSettingsSource
  if (phase !== 'running') state.level = 0
  publishCapture()
  refreshTray()
}

function owned(url: string) {
  try {
    if (devUrl) return new URL(url).origin === new URL(devUrl).origin
    const parsed = new URL(url)
    return parsed.protocol === 'autotext:' && parsed.host === 'desktop' && parsed.pathname === '/index.html'
  } catch { return false }
}
function secure(window: BrowserWindow) {
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  window.webContents.on('will-navigate', (event, url) => { if (!owned(url)) event.preventDefault() })
}
function load(window: BrowserWindow, kind?: string) {
  if (devUrl) void window.loadURL(kind ? new URL(`?window=${kind}`, devUrl).href : devUrl)
  else void window.loadURL(kind ? `${appUrl}?window=${kind}` : appUrl)
}

function createMain() {
  main = new BrowserWindow({
    width: 1320, height: 886, minWidth: 820, minHeight: 620, show: false,
    title: 'AutoText', backgroundColor: '#f8f9fd',
    ...(darwin ? { titleBarStyle: 'hiddenInset', trafficLightPosition: { x: 18, y: 20 } } : {}),
    webPreferences: { preload, sandbox: true, backgroundThrottling: false }
  })
  secure(main)
  main.once('ready-to-show', () => main?.show())
  main.on('close', (event) => {
    if (!quitting && tray) { event.preventDefault(); main?.hide() }
  })
  main.on('closed', () => { main = null; endFileJob(); void stopCapture() })
  main.webContents.on('render-process-gone', () => {
    endFileJob()
    failCapture(new Error('音频采集进程已退出。'))
  })
  main.webContents.on('did-start-navigation', (_event, navigationUrl, isInPlace, isMainFrame) => {
    if (isMainFrame && !isInPlace && owned(navigationUrl)) endFileJob()
  })
  load(main)
}

function showMain(page?: Page) {
  if (!main) createMain()
  main?.show()
  main?.focus()
  if (page && main) {
    const window = main
    if (window.webContents.isLoading()) window.webContents.once('did-finish-load', () => window.webContents.send('app:navigate', page))
    else window.webContents.send('app:navigate', page)
  }
}
function layoutOverlay(reposition = false) {
  if (!overlay) return
  const { workArea } = screen.getDisplayMatching(overlay.getBounds())
  const width = Math.min(900, workArea.width - 24)
  const height = Math.round(state.settings.overlay.fontSize * 5.2 + 24)
  const { x, y } = overlay.getBounds()
  const pad = 28
  const bottom = workArea.y + workArea.height - height - pad
  overlay.setBounds({
    width, height,
    x: reposition ? Math.round(workArea.x + (workArea.width - width) / 2) : Math.max(workArea.x, Math.min(x, workArea.x + workArea.width - width)),
    y: reposition ? (state.settings.overlay.position === 'top' ? workArea.y + pad : bottom) : Math.max(workArea.y, Math.min(y, workArea.y + workArea.height - height))
  })
  overlay.setIgnoreMouseEvents(state.settings.overlay.clickThrough)
}
function showOverlay(open: boolean) {
  if (open && !overlay) {
    const { workArea } = screen.getDisplayNearestPoint(screen.getCursorScreenPoint())
    overlay = new BrowserWindow({
      x: workArea.x + Math.round(workArea.width / 2), y: workArea.y + 45, width: 400, height: 160,
      title: 'AutoText 桌面字幕', transparent: true, frame: false, resizable: false, hasShadow: false,
      alwaysOnTop: true, skipTaskbar: true, show: false,
      webPreferences: { preload, sandbox: true, backgroundThrottling: false }
    })
    secure(overlay)
    overlay.setAlwaysOnTop(true, 'screen-saver')
    if (darwin) overlay.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })
    overlay.once('ready-to-show', () => overlay?.showInactive())
    overlay.on('closed', () => {
      overlay = null
      state.overlayOpen = false
      publishCapture()
      refreshTray()
    })
    layoutOverlay(true)
    load(overlay, 'overlay')
  } else if (!open) overlay?.close()
  state.overlayOpen = Boolean(overlay)
  publishCapture()
  refreshTray()
}
function requestCaptureToggle() {
  if (state.phase === 'running' || state.phase === 'starting') { void stopCapture(); return }
  if (state.phase === 'stopping') return
  // Electron marks this fixed, application-owned dispatch as a user gesture for the native picker.
  showMain('live')
  const launch = () => { void main?.webContents.executeJavaScript("window.dispatchEvent(new Event('autotext:capture'))", true).catch(() => undefined) }
  if (main?.webContents.isLoading()) main.webContents.once('did-finish-load', launch)
  else launch()
}
function refreshTray() {
  if (!tray) return
  const active = state.phase === 'running'
  tray.setToolTip(`AutoText · ${active ? (meeting?.writer ? '正在录音' : '正在转写') : state.phase === 'starting' ? '正在准备' : '待命'}`)
  if (darwin) tray.setTitle(active ? ' •' : '')
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: '打开 AutoText', click: () => showMain() },
    { label: active || state.phase === 'starting' ? '停止转写' : '开始转写', enabled: state.phase !== 'stopping', click: requestCaptureToggle },
    { label: state.overlayOpen ? '隐藏桌面字幕' : '显示桌面字幕', click: () => showOverlay(!state.overlayOpen) },
    { type: 'separator' },
    { label: '翻译设置', click: () => showMain('translation') },
    { label: '退出 AutoText', click: () => app.quit() }
  ]))
}

function acceptSegment(text: string, final: boolean, start?: number, end?: number) {
  const previous = buffered
  buffered = undefined
  if (!text.trim()) { if (previous) publishCapture(); return }
  const elapsed = Math.max(0, (Date.now() - began) / 1000)
  const last = state.segments.at(-1)
  const at = start ?? previous?.at ?? Math.max(last?.end ?? 0, elapsed - 1.8)
  const original = final ? finishSentence(text, captureSettings.sourceLanguage) : text.trim()
  const segment: Segment = { id: previous?.id ?? randomUUID(), text: original.slice(0, 7000), at,
    end: Math.max(at + 0.1, end ?? elapsed), final }
  if (!final) {
    buffered = segment
  } else {
    state.segments.push(segment)
    meeting?.lines.push(segment)
    if (state.segments.length > 2500) state.segments.shift()
    queueTranslation(segment)
  }
  publishCapture()
}
function publishCapture() {
  const full = snapshot()
  if (buffered && !full.demo) full.segments = [...full.segments, buffered]
  main?.webContents.send('state:changed', full)
  overlay?.webContents.send('state:changed', { ...full, segments: full.segments.slice(-3) })
}
function queueTranslation(segment: Segment) {
  const settings = state.settings
  const provider = settings.translation.provider
  if (!settings.translation.enabled || signal.signal.aborted) return
  const source = captureSettings.sourceLanguage
  if (source === settings.translation.target) {
    segment.translation = segment.text
    return
  }
  if (translationCount >= 24) {
    state.translationError = '翻译服务处理较慢，部分字幕已跳过翻译。'
    return
  }
  const key = provider === 'apple' ? '' : (translationCredential ??= credentials.forService(provider))
  const abort = signal.signal
  const thisRun = run
  const meetingLine = Boolean(meeting)
  translationCount++
  translations = translations.then(async () => {
    if (abort.aborted || !meetingLine && !state.segments.includes(segment)) return
    try {
      const target = settings.translation.target
      const translated = await translateWithGlossary(segment.text, settings.translation.glossary, source, target, (text) =>
        provider === 'apple'
          ? appleTranslation.translate(text, source, target, abort)
          : translate(settings, provider, key, text, abort, source))
      segment.translation = translated.slice(0, 14000)
      if (abort.aborted) return
      state.translationError = undefined
    } catch (error) {
      if (abort.aborted) return
      state.translationError = errorText(error)
    }
    publishCapture()
  }).finally(() => { if (run === thisRun) translationCount-- })
}
function audioSettingsUrl(source: Settings['audioSource']) {
  if (darwin) return `x-apple.systempreferences:com.apple.preference.security?${source === 'input' ? 'Privacy_Microphone' : 'Privacy_ScreenCapture'}`
  if (process.platform === 'win32') return source === 'input' ? 'ms-settings:privacy-microphone' : 'ms-settings:sound'
  return undefined
}
async function openAudioSettings(source: Settings['audioSource'], automatic = false) {
  const url = audioSettingsUrl(source)
  if (!url || automatic && openedAudioSettings.has(source)) return
  if (automatic) openedAudioSettings.add(source)
  try { await shell.openExternal(url) } catch { openedAudioSettings.delete(source) }
}
function keepLateTranslations(id: string, lines: TranscriptLine[]) {
  void translations.then(() => {
    if (!trashing.has(id)) library.mergeTranslations(id, lines)
  }).catch(() => { /* The history entry may have been moved to the trash. */ })
}

function closeRecording(active: NonNullable<typeof meeting>) {
  if (!active.writer) return
  try { active.audioSeconds = active.writer.finish() }
  catch { active.interrupted = true }
  finally { active.writer = undefined }
}

function finishMeeting() {
  const active = meeting
  meeting = undefined
  recordMeeting = false
  if (!active) return
  closeRecording(active)
  try {
    if (!active.audioSeconds && !active.interrupted) library.discardEmptyRecording(active.id)
    if (!active.audioSeconds && !active.lines.length) {
      state.meeting = active.interrupted ? { phase: 'error', detail: '会议录音未能保存。' } : undefined
      return
    }
    const title = `会议 · ${new Date(active.createdAt).toLocaleString('zh-CN', { hour12: false })}`
    library.add('meeting', title, active.lines, active.audioSeconds, active.createdAt, active.id)
    savedLiveId = active.id
    keepLateTranslations(active.id, active.lines)
    let detail = '会议记录已保存到转写库。'
    if (active.interrupted) detail = active.audioSeconds ? '字幕和部分会议录音已保存。' : '字幕已保存，会议录音未能保存。'
    state.meeting = { phase: 'saved', detail }
  } catch {
    state.meeting = { phase: 'error', detail: '会议记录保存失败。可将当前字幕手动保存或导出。' }
  }
}

function failCapture(error: unknown, audioSettingsSource?: Settings['audioSource']) {
  run++
  engine?.abort()
  engine = undefined
  signal.abort()
  buffered = undefined
  finishMeeting()
  main?.webContents.send('capture:stop-renderer')
  setPhase('error', errorText(error), audioSettingsSource)
}
async function startEngine(): Promise<Result> {
  if (state.phase !== 'starting') return { ok: false, message: '采集已取消。' }
  const thisRun = run
  captureSettings = state.settings
  try {
    const settings = captureSettings
    const decoder = await recognition.prepare(settings, true)
    if (run !== thisRun) return { ok: false, message: '采集已取消。' }
    if (!decoder) throw new Error(state.recognitionModel.detail ?? '识别模型未就绪。')
    engine = createEngine((pcm, abort, final) => decoder.decode(pcm, abort,
      final ? recognition.punctuationFor(settings) : undefined), {
      text: (text, final, start, end) => { if (run === thisRun) acceptSegment(text, final, start, end) },
      fail: (error) => { if (run === thisRun) failCapture(error) }
    })
    buffered = undefined
    state.segments = []
    state.demo = false
    state.translationError = undefined
    began = Date.now()
    savedLiveId = undefined
    if (recordMeeting) {
      const id = randomUUID()
      meeting = { id, createdAt: began, lines: [], interrupted: false }
      try {
        meeting.writer = library.startRecording(id)
        state.meeting = { phase: 'recording' }
      } catch {
        meeting.interrupted = true
        state.meeting = { phase: 'error', detail: '无法写入录音，会议字幕仍会保存。' }
      }
    }
    setPhase('running')
    return { ok: true }
  } catch (error) {
    if (run === thisRun) failCapture(error)
    return { ok: false, message: errorText(error) }
  }
}
async function stopCapture() {
  if (state.phase !== 'running' && state.phase !== 'starting') return
  main?.webContents.send('capture:stop-renderer')
  const active = engine
  engine = undefined
  if (!active) {
    run++
    signal.abort()
    finishMeeting()
    setPhase('idle')
    return
  }
  const thisRun = run
  setPhase('stopping')
  await active.stop().catch((error) => { if (run === thisRun) failCapture(error) })
  if (run !== thisRun) return
  if (buffered) acceptSegment(buffered.text, true, buffered.at, buffered.end)
  finishMeeting()
  setPhase('idle')
}

function updateState(next: Update) {
  update = state.update = next
  publishCapture()
}
function configureUpdates() {
  if (!app.isPackaged || !existsSync(join(process.resourcesPath, 'app-update.yml'))) return
  autoUpdater.autoDownload = false
  autoUpdater.autoInstallOnAppQuit = false
  autoUpdater.on('checking-for-update', () => updateState({ phase: 'checking' }))
  autoUpdater.on('update-available', ({ version }) => updateState({ phase: 'available', detail: version }))
  autoUpdater.on('update-not-available', () => updateState({ phase: 'current' }))
  autoUpdater.on('download-progress', (progress) => updateState({ phase: 'downloading', progress: progress.percent }))
  autoUpdater.on('update-downloaded', ({ version }) => updateState({ phase: 'ready', detail: version }))
  autoUpdater.on('error', () => updateState({ phase: 'error', detail: '更新失败，请检查网络和发布服务器。' }))
  updateState({ phase: 'idle' })
  setTimeout(() => { if (update.phase === 'idle') void updateAction('check') }, 4000).unref()
}
async function updateAction(action: unknown) {
  try {
    if (action === 'check' && ['idle', 'current', 'error'].includes(update.phase)) {
      updateState({ phase: 'checking' })
      await autoUpdater.checkForUpdates()
    }
    if (action === 'download' && update.phase === 'available') {
      updateState({ phase: 'downloading', progress: 0 })
      await autoUpdater.downloadUpdate()
    }
    if (action === 'install' && update.phase === 'ready') {
      await stopCapture()
      quitting = true
      autoUpdater.quitAndInstall()
    }
  } catch { updateState({ phase: 'error', detail: '更新失败，请检查网络和发布服务器。' }) }
}
function srtTime(seconds: number) {
  const milliseconds = Math.round(seconds * 1000)
  const hours = Math.floor(milliseconds / 3_600_000).toString().padStart(2, '0')
  return `${hours}:${new Date(milliseconds % 3_600_000).toISOString().slice(14, 23).replace('.', ',')}`
}
function exportSession(format: unknown) {
  return exportSubtitles(format, snapshot().segments.filter((item) => item.final),
    `AutoText-${state.demo ? '示例' : new Date().toISOString().slice(0, 10)}`)
}

async function exportSubtitles(format: unknown, items: TranscriptLine[], title: string): Promise<Result> {
  if (format !== 'srt' && format !== 'txt' || !main) return { ok: false, message: '不支持此导出格式。' }
  if (!items.length) return { ok: false, message: '暂无可导出的字幕。' }
  const output = items.map((item, index) => {
    const text = [item.text, item.translation].filter(Boolean).join('\n')
    if (format === 'txt') return text
    return `${index + 1}\n${srtTime(item.at)} --> ${srtTime(item.end)}\n${text.replace(/\n[ \t]*\n+/g, '\n')}`
  }).join('\n\n') + '\n'
  const result = await dialog.showSaveDialog(main, {
    title: '导出字幕', defaultPath: `${title.replace(/[<>:"/\\|?*\x00-\x1F]/g, '_').slice(0, 120)}.${format}`,
    filters: [{ name: format === 'srt' ? 'SubRip 字幕' : '纯文本', extensions: [format] }]
  })
  if (result.canceled || !result.filePath) return { ok: true }
  writeFileSync(result.filePath, output, 'utf8')
  return { ok: true, message: '字幕已导出。' }
}

function endFileJob(id?: string) {
  if (!fileJob || id && fileJob.id !== id) return
  fileJob.controller.abort()
  fileJob = undefined
}

async function fileChunk(id: unknown, pcm: unknown): Promise<FileChunkResult> {
  const current = fileJob
  if (!current || current.id !== id) return { ok: false, message: '文件转写已取消。' }
  if (current.running) return { ok: false, message: '正在处理上一段音频。' }
  if (!(pcm instanceof ArrayBuffer) || pcm.byteLength === 0 || pcm.byteLength % 2 || pcm.byteLength > maxChunkSamples * 2) {
    return { ok: false, message: '音频分段无效。' }
  }
  const samples = pcm.byteLength / 2
  if (current.samples + samples > fileSampleRate * maxFileSeconds) return { ok: false, message: '音频时长不能超过 60 分钟。' }
  current.running = true
  try {
    const text = await recognition.decode(current.settings, Buffer.from(pcm), current.controller.signal)
    current.controller.signal.throwIfAborted()
    current.samples += samples
    return { ok: true, text: formatPassage(text.slice(0, 7000), current.settings.sourceLanguage) }
  } catch (error) {
    return { ok: false, message: current.controller.signal.aborted ? '文件转写已取消。' : errorText(error) }
  } finally {
    current.running = false
  }
}

function transcriptText(value: unknown): string {
  if (typeof value !== 'string' || !value.trim() || value.length > 2000000) throw new Error('没有可用的文字稿。')
  return value
}

async function exportFileTranscript(name: unknown, value: unknown): Promise<Result> {
  if (!main) return { ok: false, message: '导出窗口不可用。' }
  const text = transcriptText(value)
  const filename = typeof name === 'string' ? name.replace(/\.[^.]+$/, '').replace(/[<>:"/\\|?*\x00-\x1F]/g, '_').trim().slice(0, 120) : ''
  const target = await dialog.showSaveDialog(main, {
    title: '导出文字稿', defaultPath: `${filename || 'AutoText 文字稿'}.txt`,
    filters: [{ name: '纯文本', extensions: ['txt'] }]
  })
  if (target.canceled || !target.filePath) return { ok: true }
  writeFileSync(target.filePath, text + '\n', 'utf8')
  return { ok: true, message: '文字稿已导出。' }
}

function bindIpc() {
  const invoke = (name: string, handler: (...args: unknown[]) => unknown, forOverlay = false) => {
    ipcMain.handle(name, (event: IpcMainInvokeEvent, ...args) => {
      if (!event.senderFrame || !owned(event.senderFrame.url)) throw new Error('无效的应用窗口。')
      if (event.sender === main?.webContents) return handler(...args)
      if (forOverlay && event.sender === overlay?.webContents) {
        if (name === 'state:get') return snapshot(true)
        return handler(...args)
      }
      throw new Error('此窗口不能执行该操作。')
    })
  }
  const result = (work: (...args: unknown[]) => Promise<Result> | Result) => async (...args: unknown[]) => {
    try { return await work(...args) } catch (error) { return { ok: false, message: errorText(error) } }
  }
  invoke('app:info', () => ({
    platform: process.platform, version: app.getVersion(), systemAudio, appleTranslation: appleTranslation.available, packaged: app.isPackaged,
    shortcut: `${macMark}R`, overlayShortcut: `${macMark}U`
  }), true)
  invoke('state:get', () => ({ ...snapshot(), segments: state.demo || !buffered ? snapshot().segments : [...state.segments, buffered] }), true)
  invoke('settings:save', result((data, keys) => {
    const next = settingsSchema.parse(data)
    const modelChanged = next.asrModel !== state.settings.asrModel || next.sourceLanguage !== state.settings.sourceLanguage
    if (modelChanged && (fileJob || !['idle', 'error'].includes(state.phase))) {
      return { ok: false, message: '请先结束转写，再更换识别模型或语言。' }
    }
    const keyChanges = secretsSchema.parse(keys ?? {})
    const nextCredentials = credentials.withChanges(keyChanges)
    const reposition = next.overlay.position !== state.settings.overlay.position
    storeSettings(next, nextCredentials)
    credentials = nextCredentials
    translationCredential = undefined
    state.settings = next
    state.translationError = undefined
    if (modelChanged) void recognition.prepare(next, true)
    layoutOverlay(reposition)
    publishCapture()
    return { ok: true, message: '已保存设置。' }
  }))
  invoke('model:prepare', result((value) => {
    const asrModel = modelIds.find((id) => id === value)
    if (!asrModel) return { ok: false, message: '识别模型无效。' }
    const { sourceLanguage } = state.settings
    if (!supportsLanguage(asrModel, sourceLanguage)) return { ok: false, message: '此模型不支持所选语言。' }
    return applyRecognition(asrModel, sourceLanguage)
  }))
  invoke('model:language', result((value) => {
    const parsed = recognitionLanguageSchema.safeParse(value)
    if (!parsed.success) return { ok: false, message: '识别语言无效。' }
    const asrModel = preferredModel(parsed.data)
    if (!asrModel) return { ok: false, message: '没有支持该语言的内置模型。' }
    return applyRecognition(asrModel, parsed.data)
  }))
  invoke('translation:open-apple-settings', result(async () => {
    if (!appleTranslation.available) return { ok: false, message: '当前系统不支持 macOS 本地翻译。' }
    try {
      await shell.openExternal('x-apple.systempreferences:com.apple.Localization-Settings.extension?translation')
      return { ok: true, message: '请在「翻译语言」下载原文和目标语言包。' }
    } catch { return { ok: false, message: '请打开「系统设置 → 通用 → 语言与地区 → 翻译语言」。' } }
  }))
  invoke('translation:test', result(async (data, id, keys, appleSource) => {
    const settings = settingsSchema.parse(data)
    const provider = translatorIds.find((candidate) => candidate === id)
    if (!provider) return { ok: false, message: '翻译服务无效。' }
    if (provider === 'apple') {
      const source = recognitionLanguageSchema.parse(appleSource ?? settings.sourceLanguage)
      if (source === 'auto') return { ok: false, message: '请先选择用于测试的原文语言。' }
      const target = settings.translation.target
      if (source === target) return { ok: true, message: '原文和目标语言相同。' }
      const samples: Partial<Record<RecognitionLanguage, string>> = {
        zh: '实时字幕已就绪。', 'zh-Hant': '即時字幕已就緒。', en: 'Live captions are ready.',
        ja: '字幕の準備ができました。', ko: '자막이 준비되었습니다.', fr: 'Les sous-titres sont prêts.',
        de: 'Die Untertitel sind bereit.', es: 'Los subtítulos están listos.',
        ru: 'Субтитры готовы.', pt: 'As legendas estão prontas.'
      }
      const sample = samples[source]
      if (sample) return { ok: true, message: await appleTranslation.translate(sample, source, target) }
      await appleTranslation.check(source, target)
      return { ok: true, message: 'macOS 翻译语言包已就绪。' }
    }
    const overrides = secretsSchema.parse(keys ?? {})
    const key = overrides[provider] ?? credentials.forService(provider)
    const text = settings.translation.target === 'en' ? '实时字幕已就绪。' : 'Live captions are ready.'
    try {
      return { ok: true, message: await translate(settings, provider, key, text, undefined,
        settings.translation.target === 'en' ? 'zh' : 'en') }
    } finally { publishCapture() }
  }))
  invoke('file:begin', result(async (id) => {
    if (typeof id !== 'string' || !/^[a-f0-9-]{36}$/i.test(id)) return { ok: false, message: '转写任务无效。' }
    endFileJob()
    const settings = state.settings
    const job = { id, settings, controller: new AbortController(), samples: 0, running: false }
    fileJob = job
    const decoder = await recognition.prepare(settings, true)
    if (fileJob !== job) return { ok: false, message: '文件转写已取消。' }
    if (!decoder) {
      endFileJob(id)
      return { ok: false, message: state.recognitionModel.detail ?? '识别模型未就绪。' }
    }
    return { ok: true }
  }))
  invoke('file:chunk', fileChunk)
  invoke('file:end', (id) => { if (typeof id === 'string') endFileJob(id) })
  invoke('file:copy', result((text) => {
    clipboard.writeText(transcriptText(text))
    return { ok: true, message: '已复制文字稿。' }
  }))
  invoke('file:export', result(exportFileTranscript))
  invoke('history:list', (query) => library.list(query))
  invoke('history:read', (id) => library.read(id))
  invoke('history:save-live', result(() => {
    if (state.demo || !['idle', 'error'].includes(state.phase)) throw new Error('请先结束转写。')
    if (savedLiveId) return { ok: true, message: '本次转写已保存。' }
    const lines = state.segments.filter((segment) => segment.final)
    if (!lines.length) throw new Error('暂无可保存的字幕。')
    const entry = library.add('live', `实时转写 · ${new Date(began).toLocaleString('zh-CN', { hour12: false })}`,
      lines, undefined, began)
    savedLiveId = entry.id
    keepLateTranslations(entry.id, lines)
    return { ok: true, message: '已保存到转写库。' }
  }))
  invoke('history:save-file', result((title, lines) => {
    if (typeof title !== 'string') throw new Error('文件标题无效。')
    library.add('file', title.trim().slice(0, 120) || '音频文字稿', transcriptLinesSchema.parse(lines))
    return { ok: true, message: '已保存到转写库。' }
  }))
  invoke('history:rename', result((id, title) => {
    library.rename(id, title)
    return { ok: true, message: '标题已更新。' }
  }))
  invoke('history:edit', result((id, lineId, edit) => {
    library.edit(id, lineId, edit)
    return { ok: true, message: '字幕已更新。' }
  }))
  invoke('history:trash', result(async (id) => {
    const entry = library.read(id)
    if (trashing.has(entry.id)) throw new Error('这条记录正在移入废纸篓。')
    trashing.add(entry.id)
    try {
      await shell.trashItem(library.folder(entry.id))
      return { ok: true, message: '记录及相关录音已移入系统废纸篓。' }
    } finally { trashing.delete(entry.id) }
  }))
  invoke('history:open-audio', result(async (id) => {
    const error = await shell.openPath(library.audioPath(id))
    return error ? { ok: false, message: '无法打开会议录音。' } : { ok: true }
  }))
  invoke('history:export', result((id, format) => {
    const entry = library.read(id)
    return exportSubtitles(format, entry.lines, entry.title)
  }))
  invoke('capture:preparing', (meetingRequested) => {
    if (!['idle', 'error'].includes(state.phase)) return false
    signal.abort()
    signal = new AbortController()
    translations = Promise.resolve()
    translationCount = 0
    translationCredential = undefined
    run++
    recordMeeting = meetingRequested === true
    state.meeting = undefined
    setPhase('starting')
    return true
  })
  invoke('capture:ready', () => startEngine())
  invoke('capture:failed', (message, issue) => {
    if (state.phase !== 'starting' && state.phase !== 'running') return
    const source = state.settings.audioSource
    const audioIssue = issue === 'permission' || issue === 'inactive-track' || issue === 'missing-track'
    const help = audioIssue && audioSettingsUrl(source) ? source : undefined
    failCapture(new Error(String(message).slice(0, 300)), help)
    if (!help) return
    if (source === 'system' && darwin && issue === 'inactive-track') {
      void openAudioSettings(source, true)
    } else if (source === 'input') {
      const status = systemPreferences.getMediaAccessStatus('microphone')
      if (status === 'denied' || status === 'restricted') void openAudioSettings(source, true)
    }
  })
  invoke('capture:stop', () => stopCapture())
  ipcMain.on('capture:audio', (event, pcm, level) => {
    if (event.sender !== main?.webContents || state.phase !== 'running' ||
      !(pcm instanceof ArrayBuffer) || pcm.byteLength > 6400 || pcm.byteLength % 2 ||
      typeof level !== 'number' || !Number.isFinite(level)) return
    const safeLevel = Math.min(1, Math.max(0, level))
    const audio = Buffer.from(pcm)
    if (meeting?.writer) {
      try { meeting.writer.append(audio) }
      catch {
        meeting.interrupted = true
        closeRecording(meeting)
        state.meeting = { phase: 'error', detail: '录音写入中断，会议字幕仍会保存。' }
        refreshTray()
        publishCapture()
      }
    }
    engine?.push(audio, safeLevel)
    if (Date.now() - levelAt > 145 && Math.abs(state.level - safeLevel) > 0.002) {
      state.level = safeLevel
      levelAt = Date.now()
      publishCapture()
    }
  })
  invoke('overlay:set', (open) => { if (typeof open === 'boolean') showOverlay(open) }, true)
  invoke('session:demo', (enabled) => {
    if (typeof enabled !== 'boolean' || ['running', 'starting', 'stopping'].includes(state.phase)) return
    state.demo = enabled
    publishCapture()
  })
  invoke('session:clear', () => { if (meeting) return; state.segments = []; buffered = undefined; state.demo = false; publishCapture() })
  invoke('session:export', result((format) => exportSession(format)))
  invoke('update:action', (action) => updateAction(action))
  invoke('audio:settings', (source) =>
    openAudioSettings(source === 'system' || source === 'input' ? source : state.settings.audioSource))
}

if (!app.requestSingleInstanceLock()) app.quit()
else {
  app.on('second-instance', () => showMain())
  void app.whenReady().then(() => {
    protocol.handle('autotext', async (request) => {
      try {
        const url = new URL(request.url)
        const path = resolve(rendererDir, '.' + decodeURIComponent(url.pathname))
        const inside = relative(rendererDir, path)
        if (url.host !== 'desktop' || !inside || inside.startsWith('..') || isAbsolute(inside)) return new Response(null, { status: 404 })
        return await net.fetch(pathToFileURL(path).toString())
      } catch { return new Response(null, { status: 404 }) }
    })
    const saved = loadSettings()
    state.settings = saved.settings
    credentials = saved.credentials
    library = new TranscriptLibrary(join(app.getPath('userData'), 'transcripts'))
    const sessionInstance = session.defaultSession
    sessionInstance.setPermissionCheckHandler((contents, permission, origin, details) =>
      contents === main?.webContents && owned(details.requestingUrl || contents?.getURL() || origin) &&
      (String(permission) === 'display-capture' || permission === 'media' && details.mediaType === 'audio'))
    sessionInstance.setPermissionRequestHandler((contents, permission, callback, details) => {
      const trusted = contents === main?.webContents && owned(details.requestingUrl || contents.getURL())
      const audio = permission === 'media' && 'mediaTypes' in details && details.mediaTypes?.includes('audio') && !details.mediaTypes.includes('video')
      callback(Boolean(trusted && (permission === 'display-capture' || audio)))
    })
    sessionInstance.setDisplayMediaRequestHandler((request, callback) => {
      if (!request.frame || request.frame !== main?.webContents.mainFrame || !owned(request.frame.url) || !systemAudio || !request.audioRequested) {
        callback({})
        return
      }
      void desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: 0, height: 0 } })
        .then(([source]) => callback(source ? { video: source, audio: 'loopback' } : {}), () => callback({}))
    }, { useSystemPicker: darwin })
    const bundled = app.isPackaged ? join(process.resourcesPath, punctuationFilename) : undefined
    recognition = new BuiltInRecognition(join(app.getPath('userData'), 'models'), updateRecognitionModel, updatePunctuation,
      bundled && existsSync(bundled) ? bundled : undefined)
    bindIpc()
    configureUpdates()
    createMain()
    void recognition.prepare(state.settings, false)
    try {
      tray = new Tray(trayImage())
      tray.on('double-click', () => showMain())
      refreshTray()
    } catch { /* Desktop environments without a system tray keep the main window available. */ }
    Menu.setApplicationMenu(Menu.buildFromTemplate([
      ...(darwin ? [{ role: 'appMenu' as const }] : []),
      { label: '编辑', submenu: [{ role: 'undo' }, { role: 'redo' }, { type: 'separator' }, { role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' }] },
      { label: '窗口', submenu: [{ role: 'minimize' }, { label: '打开 AutoText', click: () => showMain() }] }
    ]))
    globalShortcut.register('CommandOrControl+Shift+R', requestCaptureToggle)
    globalShortcut.register('CommandOrControl+Shift+U', () => showOverlay(!state.overlayOpen))
    screen.on('display-removed', () => layoutOverlay(true))
    screen.on('display-metrics-changed', () => layoutOverlay())
    app.on('activate', () => showMain())
  })
}
app.on('window-all-closed', () => { if (!tray) app.quit() })
app.on('before-quit', () => { quitting = true; signal.abort(); engine?.abort(); finishMeeting(); endFileJob(); recognition?.close(); appleTranslation.close() })
app.on('will-quit', () => globalShortcut.unregisterAll())
