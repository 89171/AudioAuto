import { useEffect, useState } from 'react'
import { BookOpen, Captions, Download, Edit3, FileAudio, Play, Search, Trash2 } from 'lucide-react'
import type { API, Result } from '../shared/api'
import type { LineEdit, TranscriptEntry, TranscriptSummary } from '../shared/library'
import { CardHead } from './components'

const sourceNames = { meeting: '会议', live: '实时转写', file: '音频文件' }
const date = new Intl.DateTimeFormat('zh-CN', { dateStyle: 'medium', timeStyle: 'short' })
const clock = (seconds: number) => {
  const total = Math.floor(seconds)
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`
}

export function LibraryPage({ api, notify }: { api: API; notify: (result: Result) => void }) {
  const [query, setQuery] = useState('')
  const [entries, setEntries] = useState<TranscriptSummary[]>([])
  const [entry, setEntry] = useState<TranscriptEntry>()
  const [selected, setSelected] = useState<string>()
  const [refresh, setRefresh] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [title, setTitle] = useState<string>()
  const [editing, setEditing] = useState<{ id: string; value: LineEdit }>()
  const [confirmTrash, setConfirmTrash] = useState(false)

  useEffect(() => {
    let ignore = false
    const timer = setTimeout(() => {
      void api.historyList(query).then((items) => {
        if (ignore) return
        setEntries(items)
        setError('')
      }).catch(() => { if (!ignore) setError('无法读取转写库。') })
        .finally(() => { if (!ignore) setLoading(false) })
    }, query ? 180 : 0)
    return () => { ignore = true; clearTimeout(timer) }
  }, [api, query, refresh])

  useEffect(() => {
    if (!selected) { setEntry(undefined); return }
    let ignore = false
    void api.historyRead(selected).then((value) => { if (!ignore) setEntry(value) })
      .catch(() => { if (!ignore) { setSelected(undefined); setEntry(undefined); setError('找不到这条记录，请刷新转写库。') } })
    return () => { ignore = true }
  }, [api, selected, refresh])

  function select(id?: string) {
    setSelected(id)
    setEntry(undefined)
    setTitle(undefined)
    setEditing(undefined)
    setConfirmTrash(false)
  }

  async function action(work: () => Promise<Result>, done?: () => void) {
    setBusy(true)
    try {
      const result = await work()
      notify(result)
      if (result.ok) done?.()
    } catch { notify({ ok: false, message: '无法完成操作，请重试。' }) }
    finally { setBusy(false) }
  }

  function reload() { setRefresh((value) => value + 1) }

  return <>
    <header className="page-heading">
      <div><h1>转写库</h1><p>搜索保存在这台设备上的会议和文字稿。</p></div>
      <button type="button" className="button secondary" onClick={reload}>刷新记录</button>
    </header>
    {error && <div className="notice error" role="alert">{error}</div>}
    <div className="library-grid">
      <section className="card">
        <CardHead icon={<BookOpen size={18} />} title="记录" />
        <div className="form">
          <label className="field library-search">
            <span className="field-label"><Search size={14} /> 搜索标题或字幕</span>
            <input type="search" value={query} maxLength={160} onChange={(event) => setQuery(event.target.value)} />
          </label>
          <div className="library-list">
            {entries.map((item) => <button type="button" key={item.id} className="library-item" disabled={busy}
              aria-pressed={item.id === selected} onClick={() => { if (item.id !== selected) select(item.id) }}>
              <strong>{item.title}</strong><span>{sourceNames[item.source]} · {date.format(item.createdAt)}{item.audioSeconds ? ' · 有录音' : ''}</span>
              {item.preview && <small>{item.preview}</small>}
            </button>)}
            {!entries.length && <p className="form-description">{loading ? '正在读取…' : query ? '没有匹配的记录。' : '暂无记录。会议转写结束后会自动出现在这里。'}</p>}
          </div>
        </div>
      </section>
      <section className="card">
        <CardHead icon={<Captions size={18} />} title={entry?.title ?? '文字稿'} />
        {entry ? <>
          <div className="form">
            <div className="record-actions library-actions">
              {entry.audioSeconds && <button type="button" className="button secondary" disabled={busy}
                onClick={() => void action(() => api.historyOpenAudio(entry.id))}><Play size={15} /> 播放录音 · {clock(entry.audioSeconds)}</button>}
              {(['txt', 'srt'] as const).map((format) => <button type="button" className="button secondary" disabled={busy || !entry.lines.length}
                key={format} onClick={() => void action(() => api.historyExport(entry.id, format))}><Download size={15} /> {format.toUpperCase()}</button>)}
              <button type="button" className="button secondary" disabled={busy} onClick={() => setTitle(entry.title)}><Edit3 size={15} /> 改标题</button>
              <button type="button" className="button secondary" disabled={busy} onClick={() => setConfirmTrash(true)}><Trash2 size={15} /> 移入废纸篓</button>
            </div>
            {title !== undefined && <form className="library-inline" onSubmit={(event) => {
              event.preventDefault()
              void action(() => api.historyRename(entry.id, title), () => { setTitle(undefined); reload() })
            }}>
              <label className="field"><span className="field-label">记录标题</span>
                <input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={120} required />
              </label>
              <button className="button primary" type="submit" disabled={busy || !title.trim()}>保存标题</button>
              <button className="button secondary" type="button" onClick={() => setTitle(undefined)}>取消</button>
            </form>}
            {confirmTrash && <div className="notice" role="alert">
              <span>将此文字稿及相关录音移入系统废纸篓？</span>
              <button type="button" disabled={busy} onClick={() => void action(() => api.historyTrash(entry.id), () => { select(); reload() })}>确认移入</button>
              <button type="button" disabled={busy} onClick={() => setConfirmTrash(false)}>取消</button>
            </div>}
          </div>
          <div className="library-lines">
            {entry.lines.map((line) => <div className="transcript-row" key={line.id}>
              <span className="timestamp">{clock(line.at)}</span>
              {editing?.id === line.id ? <form className="library-editor" onSubmit={(event) => {
                event.preventDefault()
                void action(() => api.historyEdit(entry.id, line.id, editing.value), () => { setEditing(undefined); reload() })
              }}>
                <label className="field"><span className="field-label">原文</span>
                  <textarea value={editing.value.text} required maxLength={7000}
                    onChange={(event) => setEditing({ ...editing, value: { ...editing.value, text: event.target.value } })} /></label>
                <label className="field"><span className="field-label">译文</span>
                  <textarea value={editing.value.translation ?? ''} maxLength={14000}
                    onChange={(event) => setEditing({ ...editing, value: { ...editing.value, translation: event.target.value } })} /></label>
                <div className="record-actions">
                  <button type="submit" className="button primary" disabled={busy || !editing.value.text.trim()}>保存字幕</button>
                  <button type="button" className="button secondary" onClick={() => setEditing(undefined)}>取消</button>
                </div>
              </form> : <div className="library-line">
                <div><div className="original">{line.text}</div>{line.translation && <div className="translated">{line.translation}</div>}</div>
                <button type="button" className="icon-button" title="编辑此段字幕" aria-label={`编辑 ${clock(line.at)} 字幕`} disabled={busy}
                  onClick={() => setEditing({ id: line.id, value: { text: line.text, translation: line.translation } })}><Edit3 size={15} /></button>
              </div>}
            </div>)}
            {!entry.lines.length && <p className="form-description">这次会议未生成定稿字幕。</p>}
          </div>
        </> : <div className="empty"><FileAudio size={24} /><strong>{selected ? '正在读取文字稿…' : '选择一条记录'}</strong></div>}
      </section>
    </div>
  </>
}
