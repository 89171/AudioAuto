import { randomBytes } from 'node:crypto'
import type { GlossaryTerm } from '../shared/config'
import type { RecognitionLanguage } from '../shared/models'

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const western = /[\p{Script=Latin}\p{Script=Cyrillic}\p{N}_]/u

export async function translateWithGlossary(
  text: string, terms: GlossaryTerm[], source: RecognitionLanguage, target: GlossaryTerm['target'],
  translate: (value: string) => Promise<string>
) {
  const exact = terms.filter((item) => item.target === target && (item.source === source || item.source === 'auto'))
  if (!exact.length) return translate(text)
  exact.sort((a, b) => b.term.length - a.term.length || Number(b.source === source) - Number(a.source === source))
  const replacements = new Map<string, string>()
  for (const item of exact) {
    if (!replacements.has(item.term.toLowerCase())) replacements.set(item.term.toLowerCase(), item.replacement)
  }
  const branches = Array.from(replacements.keys(), (term) =>
    (western.test(term[0]) ? '(?<![\\p{Script=Latin}\\p{Script=Cyrillic}\\p{N}_])' : '') + escape(term) +
    (western.test(term.at(-1)!) ? '(?![\\p{Script=Latin}\\p{Script=Cyrillic}\\p{N}_])' : ''))
  const matched: Array<{ marker: string; replacement: string }> = []
  const nonce = randomBytes(5).toString('hex').toUpperCase()
  const masked = text.replace(new RegExp(branches.join('|'), 'giu'), (term) => {
    const replacement = replacements.get(term.toLowerCase())
    if (!replacement || matched.length >= 50) return term
    const marker = `ZXQ${nonce}G${matched.length}QXZ`
    matched.push({ marker, replacement })
    return marker
  })
  if (!matched.length) return translate(text)
  const translated = await translate(masked)
  if (matched.some(({ marker }) => translated.split(marker).length !== 2)) return translate(text)
  return matched.reduce((value, { marker, replacement }) => value.replace(marker, () => replacement), translated)
}
