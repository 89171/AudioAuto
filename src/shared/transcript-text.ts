const sentenceEnd = /[。！？!?．.…؟۔।॥။៕።፧։][\p{Pe}\p{Pf}"'”’]*$/u
const continuedSentence = /[,，、:：;；][\p{Pe}\p{Pf}"'”’]*$/u
const hasWords = /[\p{L}\p{N}]/u
const eastAsianLanguages = new Set(['zh', 'zh-Hant', 'yue', 'ja', 'ja-Hira', 'ja-Kana'])

export function finishSentence(value: string, language: string) {
  const text = value.trim()
  if (!hasWords.test(text) || sentenceEnd.test(text) || continuedSentence.test(text)) return text
  const eastAsian = eastAsianLanguages.has(language) || language === 'auto' && /\p{Script=Han}|\p{Script=Hiragana}|\p{Script=Katakana}/u.test(text)
  return text.replace(/[\p{Pe}\p{Pf}"'”’]*$/u, (closing) => (eastAsian ? '。' : '.') + closing)
}

const readableSentences = new Intl.Segmenter(undefined, { granularity: 'sentence' })

export function formatPassage(value: string, language: string) {
  const text = finishSentence(value, language)
  const paragraphs: string[] = []
  let current = ''
  let sentences = 0
  for (const { segment } of readableSentences.segment(text)) {
    current += segment
    sentences++
    if (sentences >= 3 || current.trim().length >= 120) {
      paragraphs.push(current.trim())
      current = ''
      sentences = 0
    }
  }
  if (current.trim()) paragraphs.push(current.trim())
  return paragraphs.join('\n\n')
}
