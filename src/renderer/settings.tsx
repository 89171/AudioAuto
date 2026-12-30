import { useEffect, useState, type ReactNode } from 'react'
import {
  AudioLines, Check, ChevronDown, CircleHelp, Cpu, Download, Eye, EyeOff, Globe2, HardDrive, Headphones,
  Languages, Layers, Monitor, Plug, RefreshCw, Save, ShieldCheck
} from 'lucide-react'
import type { API, AppInfo, Page, Result, Snapshot } from '../shared/api'
import { languages, services, translatorIds, type Secrets, type Settings, type TranslatorId } from '../shared/config'
import { modelIds, modelLabels, recognitionLanguageLabel, recognitionLanguageOptions, supportsLanguage, type ModelId, type RecognitionLanguage } from '../shared/models'
import { Brand, CaptionPreview, CardHead, modelStatusText, PunctuationNotice, Toggle } from './components'

type Props = {
  page: Exclude<Page, 'live' | 'files' | 'history' | 'glossary'>; state: Snapshot; info?: AppInfo; api: API
  save: (settings: Settings, keys?: Secrets, quiet?: boolean) => Promise<Result>
  notify: (result: Result) => void
}
const pageTitles = {
  recognition: ['语音识别', '选择内置模型、音频来源和识别语言。'],
  translation: ['翻译服务', '管理翻译服务和目标语言，为定稿字幕自动添加译文。'],
  overlay: ['桌面字幕', '在其他应用上方显示字幕，调整位置、字号与可见内容。'],
  about: ['关于与更新', '查看 AutoText 的版本和更新状态。']
} as const

function Field({ title, detail, children }: { title: string; detail?: string; children: ReactNode }) {
  return <label className="field"><span className="field-label">{title}</span>{children}{detail && <small>{detail}</small>}</label>
}
function Select<T extends string>({ value, change, options, disabled }: { value: T; change: (value: T) => void; options: [T, string][]; disabled?: boolean }) {
  return <span className="select-wrap"><select value={value} disabled={disabled} onChange={(event) => change(event.target.value as T)}>
    {options.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
  </select><ChevronDown size={15} /></span>
}
function ProviderList({ value, change, disabled }: { value: TranslatorId; change: (id: TranslatorId) => void; disabled?: boolean }) {
  return <div className="provider-list" role="group" aria-label="选择服务">
    {translatorIds.map((id) => <button type="button" className={`provider-choice ${id === value ? 'selected' : ''}`} aria-pressed={id === value} disabled={disabled} key={id} onClick={() => change(id)}>
      <span className="provider-icon">{id === 'apple' ? <Monitor size={19} /> : id === 'openai' ? <Plug size={18} /> : <Globe2 size={19} />}</span>
      <span className="provider-body"><strong>{services[id].name}</strong><small>{services[id].badge}</small></span>
      <span className="selection">{id === value && <Check size={13} />}</span>
    </button>)}
  </div>
}
function SecretField({ value, change, saved, legacy, clear, disabled }: {
  value?: string; change: (value: string) => void; saved: boolean; legacy?: boolean; clear: () => void; disabled: boolean
}) {
  const [visible, setVisible] = useState(false)
  return <div>
    <Field title="API 密钥" detail={disabled ? '当前环境无法使用系统密钥库。' : legacy
      ? '需要验证身份时，应用会读取旧版保存的密钥。'
      : '保存密钥或使用已保存的密钥时会访问系统钥匙串。'}>
      <span className="secret-input"><input type={visible ? 'text' : 'password'} autoComplete="off" spellCheck={false} value={value ?? ''}
        placeholder={saved && value === undefined ? '已保存密钥' : '输入服务密钥'} onChange={(event) => change(event.target.value)} disabled={disabled} />
        <button type="button" aria-label={visible ? '隐藏密钥' : '显示密钥'} onClick={() => setVisible(!visible)}>{visible ? <EyeOff size={16} /> : <Eye size={16} />}</button>
      </span>
    </Field>
    {saved && value === undefined && <button className="text-action" type="button" onClick={clear} disabled={disabled}>移除已保存密钥</button>}
    {saved && value === '' && <div className="muted small">保存后移除该密钥。</div>}
  </div>
}
const languageOptions = Object.entries(languages)
const translationTips = {
  libre: <>填写自托管服务的 <code>/translate</code> 地址。实例启用访问控制时需要填写密钥。</>,
  openai: <>填写 <code>/v1/chat/completions</code> 地址。使用 Ollama 时，先下载所填模型并启动本地服务。</>,
  deepl: <>免费 API 使用 <code>api-free.deepl.com</code>，付费 API 使用 <code>api.deepl.com</code>。两种服务都需要密钥。</>
}

export function SettingsPage({ page, state, info, api, save, notify }: Props) {
  const [draft, setDraft] = useState(state.settings)
  const [keys, setKeys] = useState<Secrets>({})
  const [testing, setTesting] = useState(false)
  const [saving, setSaving] = useState(false)
  const [result, setResult] = useState<Result>()
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([])
  const recognition = page === 'recognition'
  const translating = page === 'translation'
  const provider = draft.translation.provider
  const [appleSource, setAppleSource] = useState<RecognitionLanguage>()
  const modelStatus = state.recognitionModel
  const [selecting, setSelecting] = useState(false)
  const { asrModel, sourceLanguage } = state.settings
  const sourceForApple = sourceLanguage === 'auto'
    ? appleSource ?? (draft.translation.target === 'en' ? 'zh' : 'en')
    : sourceLanguage
  const browser = info?.platform === 'browser'
  const locked = ['running', 'starting', 'stopping'].includes(state.phase)
  const changed = JSON.stringify(draft) !== JSON.stringify(state.settings) || Object.keys(keys).length > 0
  const [title, description] = pageTitles[page]

  useEffect(() => {
    if (!recognition) return
    const list = () => { void navigator.mediaDevices?.enumerateDevices().then((items) => setDevices(items.filter((item) => item.kind === 'audioinput'))).catch(() => undefined) }
    list()
    navigator.mediaDevices?.addEventListener('devicechange', list)
    return () => navigator.mediaDevices?.removeEventListener('devicechange', list)
  }, [recognition])
  useEffect(() => {
    setDraft((current) => ({ ...current, asrModel, sourceLanguage }))
  }, [asrModel, sourceLanguage])

  const modelControlsLocked = locked || selecting || saving
  async function changeRecognition(change: () => Promise<Result>) {
    setSelecting(true)
    try { notify(await change()) }
    catch { notify({ ok: false, message: '无法更新语音识别设置，请重试。' }) }
    finally { setSelecting(false) }
  }

  const selectModel = (id: ModelId) => changeRecognition(() => api.prepareModel(id))
  const selectLanguage = (language: RecognitionLanguage) => changeRecognition(() => api.selectRecognitionLanguage(language))

  async function test() {
    setTesting(true)
    setResult(undefined)
    try {
      const response = await api.testTranslation(draft, provider, provider === 'apple' ? undefined : keys,
        provider === 'apple' ? sourceForApple : undefined)
      setResult(response)
    } catch {
      setResult({ ok: false, message: '测试失败，请重试。' })
    } finally { setTesting(false) }
  }
  async function openAppleSettings() {
    try { setResult(await api.openAppleTranslationSettings()) }
    catch { setResult({ ok: false, message: '请打开「系统设置 → 通用 → 语言与地区 → 翻译语言」。' }) }
  }
  async function persist() {
    setSaving(true)
    try {
      const response = await save(draft, keys)
      if (response.ok) setKeys({})
    } finally { setSaving(false) }
  }
  function changeProfile(field: 'endpoint' | 'model', value: string) {
    if (provider === 'apple') return
    const profile = draft.translation.profiles[provider]
    setResult(undefined)
    setDraft({
      ...draft, translation: { ...draft.translation, profiles: {
        ...draft.translation.profiles, [provider]: { ...profile, [field]: value }
      } }
    })
  }
  const saveButton = <button className="button primary" type="button" disabled={!changed || saving || recognition && (locked || selecting)
    || translating && provider === 'apple' && !info?.appleTranslation && draft.translation.enabled} onClick={() => void persist()}><Save size={16} /> {saving ? '正在保存…' : '保存设置'}</button>
  return <>
    <header className="page-heading"><div><h1>{title}</h1><p>{description}</p></div>{page !== 'about' && saveButton}</header>
    {page === 'about' ? <About state={state} info={info} api={api} /> : page === 'overlay' ?
      <div className="settings-grid">
        <section className="card settings-card">
          <CardHead icon={<Layers size={18} />} title="显示与位置" secondary={<Toggle on={state.overlayOpen} label="开启桌面字幕" click={() => void api.overlay(!state.overlayOpen)} />} />
          <div className="form">
            <Field title="字幕内容"><Select value={draft.overlay.mode} options={ [['both', '双语字幕'], ['original', '仅原文'], ['translation', '仅译文']] }
              change={(mode) => setDraft({ ...draft, overlay: { ...draft.overlay, mode: mode as Settings['overlay']['mode'] } })} /></Field>
            <Field title="窗口位置"><Select value={draft.overlay.position} options={ [['bottom', '屏幕底部'], ['top', '屏幕顶部']] }
              change={(position) => setDraft({ ...draft, overlay: { ...draft.overlay, position: position as Settings['overlay']['position'] } })} /></Field>
            <Field title={`字体大小 · ${draft.overlay.fontSize} px`}><input type="range" min={16} max={34} value={draft.overlay.fontSize} onChange={(event) => setDraft({ ...draft, overlay: { ...draft.overlay, fontSize: Number(event.target.value) } })} /></Field>
            <Field title={`背景不透明度 · ${Math.round(draft.overlay.opacity * 100)}%`}><input type="range" min={35} max={100} value={Math.round(draft.overlay.opacity * 100)} onChange={(event) => setDraft({ ...draft, overlay: { ...draft.overlay, opacity: Number(event.target.value) / 100 } })} /></Field>
            <div className="setting-toggle"><div><strong>鼠标穿透</strong><small>点击直接传给下方窗口。使用托盘或 {info?.overlayShortcut ?? '⌘⇧U'} 隐藏字幕。</small></div><Toggle label="鼠标穿透" on={draft.overlay.clickThrough} click={() => setDraft({ ...draft, overlay: { ...draft.overlay, clickThrough: !draft.overlay.clickThrough } })} /></div>
          </div>
        </section>
        <section className="card settings-card">
          <CardHead icon={<Monitor size={18} />} title="外观预览" />
          <div className="form"><CaptionPreview settings={draft} example segment={{ id: 'preview', at: 0, end: 3,
            text: 'Live captions are ready.', translation: '实时字幕已就绪。', final: true }} /><p className="hint"><CircleHelp size={17} /> 保存设置后应用到桌面窗口。可拖动字幕窗口顶部移动位置。</p></div>
        </section>
      </div> :
      <>
        {recognition && locked && <div className="notice">停止本次转写后可保存语音识别设置。</div>}
        <div className="settings-grid">
          <div className="settings-stack">
            <section className="card settings-card">
              <CardHead icon={recognition ? <Headphones size={18} /> : <Languages size={18} />} title={recognition ? '音频与语言' : '翻译选项'}
                secondary={translating && <Toggle on={draft.translation.enabled} label="自动翻译" click={() => setDraft({ ...draft, translation: { ...draft.translation, enabled: !draft.translation.enabled } })} />} />
              <div className="form">
                {recognition ? <>
                  <Field title="音频来源" detail={info?.systemAudio === false ? '请为当前系统配置虚拟音频输入或监听设备。' : '系统音频可捕获会议、浏览器与播放器的声音。'}>
                    <Select value={draft.audioSource} options={ [['system', '系统音频'], ['input', '音频输入设备']] }
                      change={(value) => setDraft({ ...draft, audioSource: value as Settings['audioSource'] })} />
                  </Field>
                  {draft.audioSource === 'input' && <Field title="输入设备" detail="系统可能在首次授权后才显示全部设备名称。">
                    <Select value={draft.inputDevice} options={ [
                      ['', '系统默认输入设备'],
                      ...devices.filter((device) => device.deviceId && device.deviceId !== 'default').map((device, i): [string, string] => [device.deviceId, device.label || `音频输入 ${i + 1}`]),
                      ...(draft.inputDevice && !devices.some((device) => device.deviceId === draft.inputDevice) ? [[draft.inputDevice, '上次选择的设备'] as [string, string]] : [])
                    ] } change={(inputDevice) => setDraft({ ...draft, inputDevice })} /></Field>}
                  <Field title="识别语言" detail="切换语言时，将按 Whisper、FunASR、TinyASR 的顺序选择支持该语言的模型。">
                    <Select value={sourceLanguage} options={recognitionLanguageOptions} disabled={modelControlsLocked}
                      change={(language) => void selectLanguage(language)} />
                  </Field>
                  {(info?.platform === 'darwin' || info?.platform === 'win32') && <button className="text-action" type="button" onClick={() => void api.audioSettings(draft.audioSource)}>打开系统录音设置</button>}
                </> : <Field title="目标语言"><Select value={draft.translation.target} disabled={testing} options={languageOptions.filter(([id]) => id !== 'auto')}
                  change={(target) => { setResult(undefined); setDraft({ ...draft, translation: { ...draft.translation, target: target as Settings['translation']['target'] } }) }} /></Field>}
              </div>
            </section>
            {!recognition && <section className="card settings-card">
              <CardHead icon={<Globe2 size={18} />} title="服务提供商" />
              <div className="form">
                <ProviderList value={provider} disabled={testing} change={(next) => { setResult(undefined); setDraft({ ...draft, translation: { ...draft.translation, provider: next } }) }} />
              </div>
            </section>}
          </div>
          {recognition ? <section className="card settings-card">
            <CardHead icon={<Cpu size={18} />} title="内置模型" />
            <div className="form">
              <p className="form-description">切换模型会自动下载并加载权重。下载完成后，可离线转写实时音频和音频文件。</p>
              <div className="provider-list" role="group" aria-label="选择识别模型">
                {modelIds.map((id) => {
                  const model = modelLabels[id]
                  const selected = id === asrModel
                  const supported = supportsLanguage(id, sourceLanguage)
                  return <button type="button" key={id} aria-pressed={selected} disabled={modelControlsLocked || !supported}
                    className={`provider-choice ${selected ? 'selected' : ''}`} onClick={() => void selectModel(id)}>
                    <span className="provider-icon"><Cpu size={19} /></span>
                    <span className="provider-body"><strong>{model.name}</strong><small>{supported ? `${model.detail} · ${model.size}` : '不支持当前语言'}</small></span>
                    <span className="selection">{selected && <Check size={13} />}</span>
                  </button>
                })}
              </div>
              <div className={`notice ${modelStatus.phase === 'error' ? 'error' : modelStatus.phase === 'ready' ? 'success' : ''}`} role="status">
                <span>{modelStatus.detail ?? modelStatusText(modelStatus)}</span>
                {['missing', 'error'].includes(modelStatus.phase) && <button type="button" disabled={modelControlsLocked}
                  onClick={() => void selectModel(asrModel)}>{modelStatus.phase === 'error' ? '重试' : '下载模型'}</button>}
              </div>
              {modelStatus.phase === 'downloading' && <progress className="model-progress" aria-label="模型下载进度" max={100} value={modelStatus.progress ?? 0} />}
              {asrModel === 'paraformer-zh' && <PunctuationNotice status={state.punctuation} />}
            </div>
          </section> : provider === 'apple' ? <section className="card settings-card">
            <CardHead icon={<Monitor size={18} />} title="macOS 本地翻译" />
            <div className="form">
              <p className="form-description">{services.apple.description}</p>
              {info?.appleTranslation ? <>
                {sourceLanguage === 'auto'
                  ? <Field title="测试原文语言" detail="实时翻译会识别原文语言，并使用已安装的语言包。">
                    <Select value={sourceForApple} options={recognitionLanguageOptions.filter(([id]) => id !== 'auto')}
                      disabled={testing} change={(value) => { setAppleSource(value); setResult(undefined) }} />
                  </Field>
                  : <p className="muted small">当前语言组合 · {recognitionLanguageLabel(sourceForApple)} → {languages[draft.translation.target]}</p>}
                <div className="settings-actions">
                  <button type="button" className="button secondary" disabled={testing} onClick={() => void openAppleSettings()}>
                    <Download size={16} /> 安装语言包
                  </button>
                  <button type="button" className="button secondary" disabled={testing} onClick={() => void test()}>
                    {testing ? '正在测试…' : '测试翻译'}
                  </button>
                </div>
              </> : <div className="notice" role="status">请使用装有翻译组件的 AutoText 桌面版（macOS 26 或更新版本）。</div>}
              {result && <div className={`notice ${result.ok ? 'success' : 'error'}`} role="status">{result.ok && <Check size={16} />} {result.message}</div>}
            </div>
          </section> : <section className="card settings-card">
            <CardHead icon={<Plug size={18} />} title={`${services[provider].name} 配置`} />
            <div className="form">
              <p className="form-description">{services[provider].description}</p>
              <Field title="服务地址"><input spellCheck={false} value={draft.translation.profiles[provider].endpoint} onChange={(event) => changeProfile('endpoint', event.target.value)} /></Field>
              {provider === 'openai' && <Field title="模型名称"><input spellCheck={false} value={draft.translation.profiles[provider].model} onChange={(event) => changeProfile('model', event.target.value)} /></Field>}
              <SecretField key={provider} value={keys[provider]} change={(value) => { setResult(undefined); setKeys({ ...keys, [provider]: value }) }}
                saved={state.keys.includes(provider)} legacy={state.legacyKeys} clear={() => setKeys({ ...keys, [provider]: '' })} disabled={browser} />
              <p className="hint"><CircleHelp size={17} /><span>{translationTips[provider]}</span></p>
              <div className="settings-actions"><button type="button" className="button secondary" disabled={testing} onClick={() => void test()}>
                {testing ? <RefreshCw size={16} className="spin" /> : <Plug size={16} />}{testing ? '正在测试…' : '测试连接'}</button></div>
              {result && <div className={`notice ${result.ok ? 'success' : 'error'}`} role="status">{result.ok && <Check size={16} />} {result.message}</div>}
            </div>
          </section>}
        </div>
      </>}
  </>
}

function About({ state, info, api }: { state: Snapshot; info?: AppInfo; api: API }) {
  const { update } = state
  const label = {
    unsupported: '当前构建未配置更新源', idle: '可以检查新版本', checking: '正在检查更新…',
    available: `发现新版本 v${update.detail}`, current: '当前已是最新版本',
    downloading: `正在下载 · ${Math.round(update.progress ?? 0)}%`, ready: `v${update.detail} 已下载`,
    error: update.detail ?? '更新失败'
  }[update.phase]
  return <div className="settings-grid">
    <section className="card settings-card">
      <CardHead icon={<HardDrive size={18} />} title="应用版本" />
      <div className="form">
        <div className="about-brand"><Brand size={24} /><div><strong>AutoText</strong><span>版本 {info?.version ?? '0.8.0'}</span></div></div>
        <div className="update-box" role="status"><div className="update-message"><span>{label}</span></div>
          {update.phase === 'downloading' && <progress max={100} value={update.progress ?? 0} />}
          {['idle', 'current', 'error', 'checking'].includes(update.phase) &&
            <button className="button secondary" type="button" disabled={update.phase === 'checking'} onClick={() => void api.update('check')}><RefreshCw size={16} /> 检查更新</button>}
          {update.phase === 'available' && <button type="button" className="button primary" onClick={() => void api.update('download')}>下载更新</button>}
          {update.phase === 'ready' && <button type="button" className="button primary" onClick={() => void api.update('install')}>重启并安装</button>}
        </div>
      </div>
    </section>
    <section className="card settings-card">
      <CardHead icon={<ShieldCheck size={18} />} title="音频与隐私" />
      <div className="form"><p className="form-description">音频在本机转写。使用 macOS 本地翻译时，译文也在设备上生成。其他翻译服务接收待翻译的字幕文本。</p>
        <div className="hint"><AudioLines size={17} /> 字幕记录保存在当前会话内，可在首页手动导出。</div>
      </div>
    </section>
  </div>
}
