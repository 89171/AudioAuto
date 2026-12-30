import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Activity, AudioLines, BookOpen, Captions, Check, ChevronDown, ChevronRight, CircleHelp, Command, Cpu, Download,
  Ellipsis, ExternalLink, FileAudio, Globe2, Grip, Headphones, Languages, Layers, Mic,
  NotebookPen, PanelTop, Play, Radio, RefreshCw, Settings2, ShieldCheck, Square, Volume2, X
} from 'lucide-react'
import { defaults, languages, services, type Secrets, type Settings } from '../shared/config'
import { modelLabels, recognitionLanguageLabel } from '../shared/models'
import type { AppInfo, Page, Result, Snapshot } from '../shared/api'
import { preview } from './preview'
import { Capture } from './capture'
import { SettingsPage } from './settings'
import { LibraryPage } from './library'
import { GlossaryPage } from './glossary'
import { FileTranscript } from './file-transcript'
import { Brand, CaptionPreview, CaptionText, CardHead, modelStatusText, PunctuationNotice, Toggle } from './components'
import './styles.css'

const api = window.autotext ?? preview
const capture = new Capture()
const initial: Snapshot = {
  settings: defaults, keys: [], phase: 'idle', level: 0, segments: [], demo: false,
  overlayOpen: false, recognitionModel: { id: defaults.asrModel, phase: 'checking' }, update: { phase: 'unsupported' }
}
const navigation = [
  { id: 'live', label: '实时字幕', icon: AudioLines },
  { id: 'files', label: '音频文件', icon: FileAudio },
  { id: 'history', label: '转写库', icon: BookOpen },
  { id: 'recognition', label: '语音识别', icon: Cpu },
  { id: 'translation', label: '翻译服务', icon: Languages },
  { id: 'glossary', label: '翻译术语表', icon: NotebookPen },
  { id: 'overlay', label: '桌面字幕', icon: Layers },
  { id: 'about', label: '关于与更新', icon: CircleHelp }
] as const
const bars = [7, 11, 9, 14, 20, 12, 24, 31, 17, 28, 42, 27, 51, 59, 37, 24, 45, 62, 74, 42, 60, 28, 45, 33, 18, 36, 52, 68, 43, 28, 51, 44, 23, 31, 17, 23, 32, 20, 14, 17, 8, 11, 6]
const time = (seconds: number) => {
  const value = Math.max(0, Math.floor(seconds))
  return `${Math.floor(value / 60).toString().padStart(2, '0')}:${(value % 60).toString().padStart(2, '0')}`
}
const phases = { idle: '待命中', starting: '正在准备', running: '转写中', stopping: '正在收尾', error: '需要检查' }

function OverlayWindow({ state, close, browser = false }: { state: Snapshot; close: () => void; browser?: boolean }) {
  const settings = state.settings.overlay
  const segment = [...state.segments].reverse().find((item) => settings.mode === 'translation' ? item.translation : true)
  return <div className={`overlay-window ${browser ? 'browser-overlay' : ''} ${settings.position}`}>
    <div className="overlay-surface" style={{ '--caption-opacity': settings.opacity, '--overlay-size': `${settings.fontSize}px` } as CSSProperties}>
      <div className="overlay-toolbar"><span><Grip size={15} /> AutoText {state.demo && '· 示例字幕'}</span><button aria-label="隐藏桌面字幕" onClick={close}><X size={16} /></button></div>
      <CaptionText segment={segment} mode={settings.mode} fallback={state.phase === 'running' ? '正在聆听…' : '开始转写后显示实时字幕'} />
    </div>
  </div>
}

function Live({
  state, info, onStart, go, save, notify
}: {
  state: Snapshot; info?: AppInfo; onStart: (recordMeeting?: boolean) => void; go: (page: Page) => void
  save: (settings: Settings, keys?: Secrets, quiet?: boolean) => Promise<Result>; notify: (result: Result) => void
}) {
  const [view, setView] = useState<'both' | 'original' | 'translation'>('both')
  const [menu, setMenu] = useState(false)
  const transcript = useRef<HTMLDivElement>(null)
  const exportMenu = useRef<HTMLDetailsElement>(null)
  const running = state.phase === 'running'
  const pending = state.phase === 'starting' || state.phase === 'stopping'
  const current = state.segments.at(-1)
  const count = state.segments.filter((item) => item.final).length
  const showTranslation = state.demo || state.settings.translation.enabled
  const modelStatus = state.recognitionModel
  const preparingModel = ['checking', 'downloading', 'loading'].includes(modelStatus.phase)
  useEffect(() => {
    const element = transcript.current
    if (element && running) element.scrollTop = element.scrollHeight
  }, [current?.id, current?.text, current?.translation, running])
  const exportText = async (format: 'txt' | 'srt') => {
    exportMenu.current?.removeAttribute('open')
    notify(await api.export(format))
  }
  return <>
    <header className="page-heading">
      <div><h1>实时字幕</h1><p>捕捉设备声音，让听到的内容即时可读。</p></div>
      <button className={`button ${state.overlayOpen ? 'soft' : 'secondary'}`} type="button" onClick={() => void api.overlay(!state.overlayOpen)}>
        <PanelTop size={17} /> {state.overlayOpen ? '隐藏桌面字幕' : '显示桌面字幕'} <ExternalLink size={13} className="muted-icon" />
      </button>
    </header>
    <div className="dashboard">
      <div className="dashboard-main">
        <section className="capture-card">
          <div className="capture-top">
            <span className="hero-icon">{state.settings.audioSource === 'system' ? <Volume2 size={22} /> : <Mic size={21} />}</span>
            <span className={`status-pill ${state.phase}`}><i />{state.meeting?.phase === 'recording' && running ? '会议录音中' : phases[state.phase]}</span>
          </div>
          <div className="capture-title">
            <h2>{state.settings.audioSource === 'system' ? '系统音频转写' : '输入设备转写'}</h2>
            <p>{state.settings.audioSource === 'system' ? '采集会议、浏览器和播放器的声音，实时生成字幕。' : '从麦克风或虚拟音频设备采集声音，实时生成字幕。'}</p>
          </div>
          <div className={`waveform ${running ? 'active' : ''}`} aria-label={running ? `当前音量 ${Math.round(state.level * 100)}%` : '音频电平预览'}>
            <span className="wave-grid" />
            <div className="wave-bars" aria-hidden="true">
              {bars.map((height, index) => <i key={index} style={{
                '--height': `${running ? Math.max(3, Math.min(84, height * (0.13 + state.level * 17))) : height * 0.7}px`,
                '--tone': Math.min(1, 0.32 + height / 82)
              } as CSSProperties} />)}
            </div>
            <span className="wave-tag"><Activity size={12} /> {running ? '实时电平' : '音频输入'}</span>
          </div>
          <div className="capture-actions">
            <button className={`button primary ${running ? 'recording' : ''}`} type="button" onClick={() => onStart()} disabled={state.phase === 'stopping' || !running && !pending && preparingModel}>
              {running ? <Square size={15} fill="currentColor" /> : pending || preparingModel ? <RefreshCw size={16} className="spin" /> : <Play size={16} fill="currentColor" />}
              {running ? '停止转写' : state.phase === 'starting' ? '取消采集' : state.phase === 'stopping' ? '正在收尾…' : preparingModel ? modelStatusText(modelStatus) : modelStatus.phase === 'error' ? '重试加载模型' : modelStatus.phase === 'missing' ? '下载模型' : '开始转写'}
            </button>
            {!running && !pending && <button className="button secondary" type="button"
              title="保存本地 WAV 录音和字幕" disabled={modelStatus.phase !== 'ready'} onClick={() => onStart(true)}>
              <Mic size={15} /> 会议转写
            </button>}
            <kbd>{info?.shortcut ?? '⌘⇧R'}</kbd>
            <button className="capture-engine" onClick={() => go('recognition')} type="button">
              <Cpu size={15} /><span>{modelLabels[state.settings.asrModel].name}</span>
              <small className="model-status">{modelStatusText(modelStatus)}</small>
              <ChevronDown size={14} />
            </button>
          </div>
        </section>
        {state.meeting?.detail && <div className={`notice ${state.meeting.phase === 'error' ? 'error' : 'success'}`} role="status">
          <span>{state.meeting.detail}</span>
          {state.meeting.phase === 'saved' && <button type="button" onClick={() => go('history')}>查看转写库 <ChevronRight size={14} /></button>}
        </div>}
        {state.error && <div className="notice error" role="alert"><span>{state.error}</span>
          <button type="button" onClick={() => {
            if (state.audioSettingsSource) void api.audioSettings(state.audioSettingsSource)
            else go('recognition')
          }}>{state.audioSettingsSource ? '打开系统设置' : '检查设置'} <ChevronRight size={14} /></button>
        </div>}
        {modelStatus.phase === 'error' &&
          <div className={`notice ${modelStatus.phase === 'error' ? 'error' : ''}`} role="status">
            <span>{modelStatus.detail || '模型加载失败，请重试。'}</span>
            <button type="button" onClick={() => go('recognition')}>识别设置 <ChevronRight size={14} /></button>
          </div>}
        <section className="card transcript">
          <CardHead icon={<Captions size={18} />} title="字幕记录" secondary={<div className="record-actions">
            <details className="action-menu" ref={exportMenu}>
              <summary aria-label="导出字幕" title="导出字幕"><Download size={17} /></summary>
              <div className="popup-menu"><button type="button" disabled={!count} onClick={() => void exportText('srt')}>导出 SRT</button><button type="button" disabled={!count} onClick={() => void exportText('txt')}>导出 TXT</button></div>
            </details>
            <div className="action-menu">
              <button type="button" className="icon-button" aria-label="字幕记录操作" aria-expanded={menu} onClick={() => setMenu(!menu)}><Ellipsis size={19} /></button>
              {menu && <div className="popup-menu">
                <button type="button" disabled={running || pending} onClick={() => { setMenu(false); void api.demo(!state.demo) }}>{state.demo ? '隐藏示例' : '查看示例'}</button>
                <button type="button" disabled={!count || running || pending || state.demo}
                  onClick={() => { setMenu(false); void api.historySaveLive().then(notify).catch(() => notify({ ok: false, message: '无法保存当前字幕。' })) }}>保存到转写库</button>
                <button type="button" disabled={!state.segments.length || running || pending}
                  onClick={() => { setMenu(false); void api.clear() }}>清空记录</button>
              </div>}
            </div>
          </div>} />
          <div className="transcript-tabs">
            <div role="group" aria-label="筛选字幕">
              {([['both', '双语'], ['original', '原文'], ['translation', '译文']] as const).map(([id, label]) =>
                <button type="button" key={id} aria-pressed={view === id} onClick={() => setView(id)}>{label}</button>)}
            </div>
            <span>{state.demo ? <><span className="demo-dot" /> 示例字幕</> : `${count} 条定稿`}</span>
          </div>
          <div className="transcript-list" ref={transcript}>
            {state.segments.length ? state.segments.map((item) => <div className={`transcript-row ${!item.final ? 'draft' : ''}`} key={item.id}>
              <span className="timestamp">{time(item.at)}</span>
              <div>
                {view !== 'translation' && <div className="original">{item.text}{!item.final && <span className="draft-indicator">识别中</span>}</div>}
                {view !== 'original' && (view === 'translation' || showTranslation) && <div className="translated">{item.translation || (state.settings.translation.enabled ? '等待译文…' : '未开启自动翻译')}</div>}
              </div>
            </div>) : <div className="empty"><Captions size={26} /><strong>{running ? '正在聆听音频' : '还没有字幕'}</strong><span>{running ? '检测到讲话后，字幕将出现在这里。' : '开始转写后，字幕将出现在这里。'}</span></div>}
          </div>
          {state.settings.asrModel === 'paraformer-zh' && <PunctuationNotice status={state.punctuation} />}
          {state.translationError && <div className="transcript-error" role="status">{state.translationError}</div>}
        </section>
      </div>
      <div className="dashboard-side">
        <section className="card preview-card">
          <CardHead icon={<Layers size={17} />} title="桌面字幕" secondary={<Toggle on={state.overlayOpen} label="开启桌面字幕" click={() => void api.overlay(!state.overlayOpen)} />} />
          <CaptionPreview settings={state.settings} segment={current} example={state.demo} />
          <button className="card-link" type="button" onClick={() => go('overlay')}><Settings2 size={15} /> 调整字幕外观 <ChevronRight size={16} /></button>
        </section>
        <section className="card quick-card">
          <CardHead icon={<Settings2 size={17} />} title="转写设置" />
          <button className="quick-row" type="button" onClick={() => go('recognition')}>
            <span className="quick-icon"><Headphones size={16} /></span><span><strong>音频来源</strong><small>{state.settings.audioSource === 'system' ? '系统音频' : '输入设备'}</small></span><ChevronRight size={16} />
          </button>
          <button className="quick-row" type="button" onClick={() => go('recognition')}>
            <span className="quick-icon"><Globe2 size={16} /></span><span><strong>识别语言</strong><small>{recognitionLanguageLabel(state.settings.sourceLanguage)}</small></span><ChevronRight size={16} />
          </button>
          <div className="quick-row">
            <button className="quick-link" type="button" onClick={() => go('translation')}>
              <span className="quick-icon"><Languages size={16} /></span><span><strong>自动翻译</strong><small>{state.settings.translation.enabled ? `${languages[state.settings.translation.target]} · ${services[state.settings.translation.provider].name}` : '已关闭'}</small></span>
            </button>
            <Toggle on={state.settings.translation.enabled} label="自动翻译" click={() => void save({ ...state.settings, translation: { ...state.settings.translation, enabled: !state.settings.translation.enabled } }, undefined, true)} />
          </div>
        </section>
        <div className="privacy-note"><ShieldCheck size={15} /><span>{state.settings.translation.enabled
          ? state.settings.translation.provider === 'apple' ? '转写与翻译均在本机完成。' : '音频在本机转写，译文使用所选服务。'
          : '音频在本机转写。普通会话可手动保存字幕。'}</span></div>
      </div>
    </div>
  </>
}

function App() {
  const [state, setState] = useState<Snapshot>(initial)
  const [info, setInfo] = useState<AppInfo>()
  const [page, setPage] = useState<Page>('live')
  const [toast, setToast] = useState<{ text: string; ok: boolean }>()
  const toastTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const overlayWindow = new URLSearchParams(location.search).get('window') === 'overlay'
  const live = useRef(state)
  live.current = state

  function notify(result: Result) {
    if (!result.message) return
    clearTimeout(toastTimer.current)
    setToast({ text: result.message, ok: result.ok })
    toastTimer.current = setTimeout(() => setToast(undefined), 4800)
  }

  async function save(settings: Settings, keys?: Secrets, quiet = false) {
    const result = await api.save(settings, keys)
    if (!quiet || !result.ok) notify(result)
    return result
  }

  function start(recordMeeting = false) {
    if (!window.autotext) {
      notify({ ok: false, message: '请在 AutoText 桌面应用中开始转写。' })
      return
    }
    const { phase, settings } = live.current
    if (phase === 'running' || phase === 'starting') {
      capture.dispose()
      void api.stop()
      return
    }
    if (phase === 'stopping') return
    const model = live.current.recognitionModel
    if (model.phase !== 'ready') {
      if (model.phase === 'missing' || model.phase === 'error') void api.prepareModel(settings.asrModel).then(notify)
      return
    }
    if (settings.audioSource === 'system' && info?.systemAudio === false) {
      notify({ ok: false, message: '此系统需要通过输入设备获取系统音频。' })
      setPage('recognition')
      return
    }
    void capture.start(api, settings, recordMeeting)
  }

  useEffect(() => {
    const unsubscribe = api.observe(setState)
    void api.state().then(setState)
    void api.info().then(setInfo)
    if (overlayWindow) return unsubscribe
    const stop = api.stopRequested(() => capture.dispose())
    const navigate = api.navigateRequested(setPage)
    return () => { unsubscribe(); stop(); navigate(); clearTimeout(toastTimer.current) }
  }, [overlayWindow])
  useEffect(() => {
    if (overlayWindow) return
    const toggleCapture = () => start()
    window.addEventListener('autotext:capture', toggleCapture)
    return () => window.removeEventListener('autotext:capture', toggleCapture)
  }, [overlayWindow, info])

  if (overlayWindow) return <OverlayWindow state={state} close={() => void api.overlay(false)} />
  return <div className={`shell ${info?.platform === 'darwin' ? 'native-mac' : ''}`}>
    <header className="titlebar">
      <div className="brand"><Brand /><strong>AutoText</strong></div>
      <div className="titlebar-info"><span className={`title-dot ${state.phase}`} /> {state.phase === 'running' ? '正在采集音频' : '实时字幕工作台'}</div>
      <button type="button" className="title-settings icon-button" aria-label="关于与更新" title="关于与更新" onClick={() => setPage('about')}><Settings2 size={17} /></button>
    </header>
    <aside className="sidebar">
      <div className="nav-caption">工作区</div>
      <nav aria-label="主导航">
        {navigation.map(({ id, label, icon: Icon }) => <button key={id} type="button" onClick={() => setPage(id)} aria-current={page === id ? 'page' : undefined}><Icon size={18} /><span>{label}</span>{page === id && <span className="nav-current" />}</button>)}
      </nav>
      <div className="sidebar-bottom">
        <div className="shortcut-card"><div className="shortcut-icon"><Command size={17} /></div><div><strong>转写快捷键</strong><kbd>{info?.shortcut ?? '⌘⇧R'}</kbd></div></div>
        <button type="button" className="version" onClick={() => setPage('about')}><span>AutoText</span><small>v{info?.version ?? '0.8.0'}</small></button>
      </div>
    </aside>
    <main className="workspace">
      <div className="workspace-inner">
        {page === 'live' ? <Live state={state} info={info} go={setPage} save={save} notify={notify} onStart={start} />
          : page === 'history' ? <LibraryPage api={api} notify={notify} />
          : page === 'glossary' ? <GlossaryPage settings={state.settings} save={save} />
          : page !== 'files' && <SettingsPage key={page} page={page} state={state} info={info} api={api} save={save} notify={notify} />}
        <div hidden={page !== 'files'}>
          <FileTranscript api={api} settings={state.settings} modelStatus={state.recognitionModel} punctuation={state.punctuation} notify={notify} desktop={Boolean(window.autotext)}
            openSettings={() => setPage('recognition')} />
        </div>
      </div>
    </main>
    {info?.platform === 'browser' && state.overlayOpen && <OverlayWindow state={state} browser close={() => void api.overlay(false)} />}
    {toast && <div className={`toast ${toast.ok ? '' : 'toast-error'}`} role="status">{toast.ok ? <Check size={17} /> : <Radio size={17} />}<span>{toast.text}</span><button aria-label="关闭通知" onClick={() => setToast(undefined)}><X size={15} /></button></div>}
  </div>
}

createRoot(document.getElementById('root')!).render(<App />)
