import type { CSSProperties, ReactNode } from 'react'
import { AudioLines } from 'lucide-react'
import type { ModelStatus, PunctuationStatus, Segment } from '../shared/api'
import type { Settings } from '../shared/config'

export function modelStatusText(status: ModelStatus) {
  return {
    checking: '正在检查模型缓存…',
    missing: '模型待下载',
    downloading: `正在下载 · ${status.progress ?? 0}%`,
    loading: '正在加载模型…',
    ready: '模型已就绪',
    error: '模型加载失败'
  }[status.phase]
}

export function PunctuationNotice({ status }: { status?: PunctuationStatus }) {
  if (!status) return null
  return <div className="hint" role="status">{status.phase === 'downloading'
    ? `正在准备中英文标点模型 · ${status.progress}%`
    : '暂按语音停顿断句。标点模型下载失败，下次开始转写时会重试。'}</div>
}

export function Brand({ size = 20 }: { size?: number }) {
  return <div className="brand-mark"><AudioLines size={size} strokeWidth={2.6} /></div>
}
export function Toggle({ on, label, click, disabled }: { on: boolean; label: string; click: () => void; disabled?: boolean }) {
  return <button type="button" aria-label={label} role="switch" aria-checked={on} className={`toggle ${on ? 'on' : ''}`} onClick={click} disabled={disabled}><span /></button>
}
export function CardHead({ icon, title, secondary }: { icon: ReactNode; title: string; secondary?: ReactNode }) {
  return <div className="card-head"><div className="card-heading"><span className="section-icon">{icon}</span><h2>{title}</h2></div>{secondary}</div>
}

export function CaptionText({ segment, mode, fallback }: { segment?: Segment; mode: Settings['overlay']['mode']; fallback: string }) {
  if (!segment) return <div className="caption-original">{fallback}</div>
  if (mode === 'translation') return <div className="caption-original">{segment.translation || '等待译文…'}</div>
  return <>
    <div className="caption-original">{segment.text}</div>
    {mode === 'both' && segment.translation && <div className="caption-translation">{segment.translation}</div>}
  </>
}

export function CaptionPreview({ settings, segment, example }: { settings: Settings; segment?: Segment; example?: boolean }) {
  return <div className="preview-stage">
    <div className="preview-desktop"><span /><span /><span /></div>
    <div className={`caption-preview ${settings.overlay.position === 'top' ? 'preview-top' : ''}`}
      style={{ '--caption-opacity': settings.overlay.opacity, '--preview-size': `${Math.max(12, settings.overlay.fontSize * 0.58)}px` } as CSSProperties}>
      <div className="caption-label"><AudioLines size={12} /> {example ? '示例字幕' : 'AutoText'}</div>
      <CaptionText segment={segment} mode={settings.overlay.mode} fallback="实时字幕将在这里显示" />
    </div>
  </div>
}
