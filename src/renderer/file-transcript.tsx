import { useEffect, useRef, useState, type DragEvent } from 'react'
import { AudioLines, Captions, Copy, Cpu, Download, FileAudio, FolderOpen, Upload } from 'lucide-react'
import type { API, ModelStatus, PunctuationStatus, Result } from '../shared/api'
import type { TranscriptLine } from '../shared/library'
import type { Settings } from '../shared/config'
import { chunkEnd, encodeFileChunk, fileSampleRate, maxFileBytes, maxFileSeconds } from '../shared/file-audio'
import { modelLabels, recognitionLanguageLabel } from '../shared/models'
import { CardHead, modelStatusText, PunctuationNotice } from './components'

type Phase = 'ready' | 'decoding' | 'transcribing' | 'done' | 'cancelled' | 'error'

const statusText: Record<Phase, string> = {
  ready: '待转写', decoding: '正在读取音频', transcribing: '正在转写',
  done: '转写完成', cancelled: '已取消', error: '转写中断'
}
const audioFormats = '.wav,.mp3,.m4a,.aac,.flac,.ogg,.opus,.webm,audio/*'
const timestamp = (seconds: number) => {
  const minutes = Math.floor(seconds / 60)
  return `${String(minutes).padStart(2, '0')}:${String(Math.floor(seconds) % 60).padStart(2, '0')}`
}

export function FileTranscript({
  api, settings, modelStatus, punctuation, notify, desktop, openSettings
}: {
  api: API
  settings: Settings
  modelStatus: ModelStatus
  punctuation?: PunctuationStatus
  notify: (result: Result) => void
  desktop: boolean
  openSettings: () => void
}) {
  const [file, setFile] = useState<File>()
  const [phase, setPhase] = useState<Phase>('ready')
  const [progress, setProgress] = useState(0)
  const [passages, setPassages] = useState<TranscriptLine[]>([])
  const [saved, setSaved] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [dragging, setDragging] = useState(false)
  const [finishing, setFinishing] = useState(false)
  const [configuration, setConfiguration] = useState<Pick<Settings, 'asrModel' | 'sourceLanguage'>>()
  const input = useRef<HTMLInputElement>(null)
  const job = useRef<{ id: string; cancelled: boolean } | undefined>(undefined)
  const busy = phase === 'decoding' || phase === 'transcribing' || finishing

  useEffect(() => () => {
    if (job.current) void api.fileEnd(job.current.id).catch(() => undefined)
  }, [api])

  function select(files: FileList | null | undefined) {
    if (!files?.length || busy || saving) return
    if (files.length > 1) { setError('请每次选择一个音频文件。'); return }
    const chosen = files[0]
    if (!chosen.size || chosen.size > maxFileBytes) {
      setError(chosen.size ? '文件大小不能超过 150 MB。' : '这个文件是空的，请选择另一个音频文件。')
      return
    }
    if (!chosen.type.startsWith('audio/') && !/\.(wav|mp3|m4a|aac|flac|ogg|opus|webm)$/i.test(chosen.name)) {
      setError('请选择受支持的音频文件。')
      return
    }
    setFile(chosen)
    setConfiguration(undefined)
    setPhase('ready')
    setError('')
    setProgress(0)
    setPassages([])
    setSaved(false)
  }

  function drop(event: DragEvent) {
    event.preventDefault()
    setDragging(false)
    select(event.dataTransfer.files)
  }

  async function transcribe() {
    if (!file || job.current || saving) return
    if (!desktop) { notify({ ok: false, message: '请在 AutoText 桌面应用里转写文件。' }); return }
    const run = { id: crypto.randomUUID(), cancelled: false }
    job.current = run
    setPassages([])
    setSaved(false)
    setConfiguration({ asrModel: settings.asrModel, sourceLanguage: settings.sourceLanguage })
    setError('')
    setProgress(0)
    setPhase('decoding')
    try {
      const ready = await api.fileBegin(run.id)
      if (run.cancelled) return
      if (!ready.ok) throw new Error(ready.message)
      const encoded = await file.arrayBuffer()
      if (run.cancelled) return
      const context = new OfflineAudioContext(1, 1, fileSampleRate)
      let audio: AudioBuffer
      try { audio = await context.decodeAudioData(encoded) }
      catch { throw new Error('无法读取音频。请检查文件是否损坏，或转为 WAV、MP3 后重试。') }
      if (run.cancelled) return
      if (audio.duration > maxFileSeconds) throw new Error('音频时长不能超过 60 分钟，请分段导入。')
      if (!audio.length) throw new Error('文件中没有可读取的音频。')
      const channels = Array.from({ length: audio.numberOfChannels }, (_, index) => audio.getChannelData(index))
      setPhase('transcribing')
      let offset = 0
      while (offset < audio.length && !run.cancelled) {
        const end = chunkEnd(channels, offset)
        const pcm = encodeFileChunk(channels, offset, end)
        if (pcm) {
          const result = await api.fileChunk(run.id, pcm)
          if (run.cancelled) return
          if (!result.ok) throw new Error(result.message)
          const text = result.text.trim()
          const at = offset / fileSampleRate
          if (text) setPassages((items) => [...items, { id: crypto.randomUUID(), at, end: end / fileSampleRate, text }])
        } else {
          // Let progress and cancellation update even when several chunks are silent.
          await new Promise<void>((resolve) => setTimeout(resolve, 0))
          if (run.cancelled) return
        }
        setProgress(Math.floor(end / audio.length * 100))
        offset = end
      }
      if (!run.cancelled) setPhase('done')
    } catch (reason) {
      if (!run.cancelled) {
        setError(reason instanceof Error ? reason.message : '无法转写该文件。')
        setPhase('error')
      }
    } finally {
      job.current = undefined
      setFinishing(false)
      void api.fileEnd(run.id).catch(() => undefined)
    }
  }

  function cancel() {
    if (!job.current) return
    job.current.cancelled = true
    void api.fileEnd(job.current.id).catch(() => undefined)
    setPhase('cancelled')
    setFinishing(true)
  }

  async function output(format: 'copy' | 'txt') {
    const text = passages.map((item) => item.text).join('\n\n')
    if (!text) return
    try {
      notify(format === 'copy' ? await api.fileCopy(text) : await api.fileExport(file?.name ?? '', text))
    } catch {
      notify({ ok: false, message: format === 'copy' ? '无法复制文字稿。' : '无法保存文字稿。' })
    }
  }

  async function saveTranscript() {
    setSaving(true)
    try {
      const result = await api.historySaveFile(file?.name.replace(/\.[^.]+$/, '') ?? '音频文字稿', passages)
      if (result.ok) setSaved(true)
      notify(result)
    } catch { notify({ ok: false, message: '无法保存文字稿。' }) }
    finally { setSaving(false) }
  }

  return <>
    <header className="page-heading"><div>
      <h1>音频文件转写</h1><p>将已有录音转成可复制或导出的文字稿。</p>
    </div><button className="button secondary" type="button" onClick={openSettings}><Cpu size={16} /> 识别设置</button></header>
    <section className="card file-card">
      <CardHead icon={<FileAudio size={18} />} title="音频文件" />
      <div className="form">
        <input ref={input} type="file" accept={audioFormats} hidden onChange={(event) => {
          select(event.currentTarget.files)
          event.currentTarget.value = ''
        }} />
        <div className={`file-drop ${dragging ? 'dragging' : ''}`}
          onDragOver={(event) => { event.preventDefault(); if (!busy) setDragging(true) }}
          onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget instanceof Node ? event.relatedTarget : null)) setDragging(false) }}
          onDrop={drop}>
          <span className="hero-icon">{file ? <AudioLines size={22} /> : <Upload size={21} />}</span>
          <div>
            <strong>{file?.name ?? '拖放一个音频文件到这里'}</strong>
            <small>{file ? `${(file.size / 1024 / 1024).toFixed(2)} MB` : '支持 WAV、MP3、M4A、FLAC 等格式。单文件最多 150 MB、60 分钟。'}</small>
          </div>
          <button className="button secondary" type="button" disabled={busy || saving} onClick={() => input.current?.click()}>
            <FolderOpen size={16} /> {file ? '更换文件' : '选择文件'}
          </button>
        </div>
        <div className="file-actions">
          {phase === 'decoding' || phase === 'transcribing'
            ? <button className="button secondary" type="button" onClick={cancel}>取消转写</button>
            : <button className="button primary" type="button" disabled={!file || finishing || saving || !desktop}
              onClick={() => void transcribe()}>{['done', 'error', 'cancelled'].includes(phase) ? '重新转写' : '开始转写'}</button>}
          <span>{modelLabels[(configuration ?? settings).asrModel].name} · {recognitionLanguageLabel((configuration ?? settings).sourceLanguage)}</span>
        </div>
        {!desktop && <p className="muted small">请在桌面应用里开始转写。浏览器预览支持选择文件。</p>}
        <div className="file-progress" role="status">
          {phase !== 'ready' && <span>{phase === 'decoding' && modelStatus.phase !== 'ready' ? modelStatusText(modelStatus) : statusText[phase]}{phase === 'transcribing' && ` · ${progress}%`}</span>}
          {phase === 'decoding' && (modelStatus.phase === 'downloading'
            ? <progress aria-label="模型下载进度" max={100} value={modelStatus.progress ?? 0} />
            : <progress aria-label={modelStatus.phase === 'ready' ? '正在读取音频' : '模型准备进度'} />)}
          {phase === 'transcribing' && <progress aria-label="文件转写进度" max={100} value={progress} />}
        </div>
        {(configuration ?? settings).asrModel === 'paraformer-zh' && <PunctuationNotice status={punctuation} />}
        {error && <div className="notice error" role="alert">{error}</div>}
      </div>
    </section>
    <section className="card file-transcript">
      <CardHead icon={<Captions size={18} />} title="文字稿" secondary={<div className="record-actions">
        <button className="button secondary" type="button" disabled={busy || saving || saved || !passages.length}
          onClick={() => void saveTranscript()}>{saved ? '已保存' : '保存到转写库'}</button>
        <button className="button secondary" type="button" disabled={!passages.length} onClick={() => void output('copy')}><Copy size={15} /> 复制</button>
        <button className="button secondary" type="button" disabled={!passages.length} onClick={() => void output('txt')}><Download size={15} /> 导出 TXT</button>
      </div>} />
      {passages.length ? <div className="file-passages">{passages.map((item) =>
        <div className="transcript-row" key={item.id}><span className="timestamp">{timestamp(item.at)}</span>
          <p className="original">{item.text}</p></div>)}</div>
        : <div className="empty"><Captions size={24} /><strong>{phase === 'done' ? '未识别到语音' : '暂无文字稿'}</strong>
          {phase !== 'done' && <span>识别完成的段落将逐段显示。</span>}</div>}
    </section>
  </>
}
