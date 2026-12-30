import { useState } from 'react'
import { BookOpen, Languages, Plus, Trash2 } from 'lucide-react'
import type { Result } from '../shared/api'
import { languages, type GlossaryTerm, type Settings } from '../shared/config'
import { recognitionLanguageLabel, recognitionLanguageOptions } from '../shared/models'
import { CardHead } from './components'

const targets = Object.entries(languages).filter(([id]) => id !== 'auto')
const sameDirectionTerm = (a: GlossaryTerm, b: GlossaryTerm) =>
  a.source === b.source && a.target === b.target && a.term.toLowerCase() === b.term.toLowerCase()

export function GlossaryPage({ settings, save }: { settings: Settings; save: (settings: Settings) => Promise<Result> }) {
  const [source, setSource] = useState<GlossaryTerm['source']>(settings.sourceLanguage)
  const [target, setTarget] = useState<GlossaryTerm['target']>(settings.translation.target)
  const [term, setTerm] = useState('')
  const [replacement, setReplacement] = useState('')
  const [saving, setSaving] = useState(false)
  const terms = settings.translation.glossary
  const selected = { source, target, term: term.trim(), replacement: replacement.trim() }
  const existing = terms.findIndex((rule) => sameDirectionTerm(rule, selected))

  async function persist(glossary: GlossaryTerm[]) {
    setSaving(true)
    try { return await save({ ...settings, translation: { ...settings.translation, glossary } }) }
    finally { setSaving(false) }
  }

  async function add() {
    if (!selected.term || !selected.replacement) return
    const next = existing >= 0 ? terms.map((rule, index) => index === existing ? selected : rule) : [...terms, selected]
    if ((await persist(next)).ok) { setTerm(''); setReplacement('') }
  }

  return <>
    <header className="page-heading"><div><h1>翻译术语表</h1><p>为实时字幕中的专名、产品名和缩写设置固定译法。</p></div></header>
    <div className="settings-grid">
      <section className="card settings-card">
        <CardHead icon={<Languages size={18} />} title="设置术语" />
        <form className="form" onSubmit={(event) => { event.preventDefault(); void add() }}>
          <div className="glossary-direction">
            <label className="field"><span className="field-label">原文语言</span>
              <select value={source} onChange={(event) => setSource(event.target.value as GlossaryTerm['source'])}>
                {recognitionLanguageOptions.map(([value, label]) => <option key={value} value={value}>{value === 'auto' ? '任意识别语言' : label}</option>)}
              </select>
            </label>
            <label className="field"><span className="field-label">目标语言</span>
              <select value={target} onChange={(event) => setTarget(event.target.value as GlossaryTerm['target'])}>
                {targets.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>
          </div>
          <label className="field"><span className="field-label">原文术语</span>
            <input value={term} required maxLength={80} onChange={(event) => setTerm(event.target.value)} />
          </label>
          <label className="field"><span className="field-label">固定译法</span>
            <input value={replacement} required maxLength={120} onChange={(event) => setReplacement(event.target.value)} />
          </label>
          <div className="settings-actions"><button type="submit" className="button primary"
            disabled={saving || !selected.term || !selected.replacement || existing < 0 && terms.length >= 120}>
            <Plus size={15} /> {existing >= 0 ? '更新术语' : '添加术语'}
          </button></div>
          {terms.length >= 120 && <p className="form-description">已达到 120 条术语上限。</p>}
        </form>
      </section>
      <section className="card settings-card">
        <CardHead icon={<BookOpen size={18} />} title="已保存的术语" />
        <div className="form">
          {terms.map((rule, index) => <div className="glossary-row" key={`${rule.source}:${rule.target}:${rule.term}`}>
            <div><strong>{rule.term} → {rule.replacement}</strong>
              <small>{rule.source === 'auto' ? '任意识别语言' : recognitionLanguageLabel(rule.source)} → {languages[rule.target]}</small></div>
            <div className="record-actions">
              <button className="icon-button" type="button" disabled={saving} title="载入此术语" aria-label={`编辑 ${rule.term}`}
                onClick={() => { setSource(rule.source); setTarget(rule.target); setTerm(rule.term); setReplacement(rule.replacement) }}>编辑</button>
              <button className="icon-button" type="button" disabled={saving} aria-label={`删除 ${rule.term}`}
                onClick={() => void persist(terms.filter((_, candidate) => candidate !== index))}><Trash2 size={15} /></button>
            </div>
          </div>)}
          {!terms.length && <p className="form-description">暂无术语。</p>}
        </div>
      </section>
    </div>
  </>
}
