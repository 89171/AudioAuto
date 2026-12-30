import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { parentPort, workerData } from 'node:worker_threads'
import { gunzipSync } from 'node:zlib'
import type { ModelId } from '../shared/models'
import { tinyLanguageCode, tinyPackFor } from '../shared/tiny-models'

const { id, directory, language } = workerData as {
  id: ModelId; directory: string; language: string
}
const port = parentPort!
const rate = 16000

type TinyExports = {
  memory: WebAssembly.Memory
  tinyasr_alloc(bytes: number): number
  tinyasr_dealloc(ptr: number, bytes: number): void
  tinyasr_load(model: number, length: number, vad: number, vadLength: number, error: number, max: number): number
  tinyasr_file_new(model: number, language: number, beam: number, error: number, max: number): number
  tinyasr_file_push(handle: number, ptr: number, length: number): void
  tinyasr_file_finish(handle: number): void
  tinyasr_file_next(handle: number): number
  tinyasr_file_free(handle: number): void
}
type SherpaStream = { acceptWaveform(rate: number, samples: Float32Array): void; free(): void }
type SherpaRecognizer = { createStream(): SherpaStream; decode(stream: SherpaStream): void; getResult(stream: SherpaStream): { text: string } }
type SherpaSdk = {
  createOfflineRecognizer(config: object): SherpaRecognizer
  createOfflinePunctuation(config: object): { addPunct(text: string): string }
}

const westernMarks: Record<string, string> = { '，': ', ', '。': '. ', '！': '! ', '？': '? ', '；': '; ', '：': ': ' }
const words = (value: string) => value
  .replace(/((?<=\d)[.,，．](?=\d))|[\s.,!?;:，。！？；：、]/gu, (_mark, separator) => separator ?? '')
  .toLowerCase()

let restore: ((text: string) => string) | undefined
let punctuationUnavailable = false

function restorePunctuation(text: string, model: string) {
  if (!text || text.length > 1000 || punctuationUnavailable) return text
  try {
    if (!restore) {
      const { createOfflinePunctuation } = require('sherpa-onnx') as SherpaSdk
      const punctuation = createOfflinePunctuation({ model: { ctTransformer: model, numThreads: 1, provider: 'cpu' } })
      restore = (value) => punctuation.addPunct(value)
    }
    const restored = restore(text).trim()
    if (words(text) !== words(restored)) return text
    if (/\p{Script=Han}/u.test(text)) return restored
    return restored.replace(/[，。！？；：]\s*/gu, (match) => westernMarks[match[0]]).trim()
  } catch {
    punctuationUnavailable = true
    return text
  }
}

function tinyDecoder() {
  const module = new WebAssembly.Module(readFileSync(join(directory, 'tinyasr.wasm')))
  const { exports } = new WebAssembly.Instance(module, { env: { now: () => performance.now() / 1000 } })
  const wasm = exports as unknown as TinyExports
  const decoder = new TextDecoder()
  const memory = () => new Uint8Array(wasm.memory.buffer)
  const stringAt = (ptr: number) => {
    const bytes = memory()
    const end = bytes.indexOf(0, ptr)
    return decoder.decode(bytes.subarray(ptr, end < 0 ? undefined : end))
  }
  const withBytes = <T>(data: Uint8Array, use: (ptr: number) => T) => {
    const ptr = wasm.tinyasr_alloc(data.length)
    if (!ptr) throw new Error('TinyASR 内存不足。')
    try {
      memory().set(data, ptr)
      return use(ptr)
    } finally { wasm.tinyasr_dealloc(ptr, data.length) }
  }
  const checked = (use: (error: number, size: number) => number) => withBytes(new Uint8Array(512), (error) => {
    const handle = use(error, 512)
    if (!handle) throw new Error(stringAt(error) || 'TinyASR 无法加载模型。')
    return handle
  })

  const pack = tinyPackFor(language)
  if (!pack) throw new Error('TinyASR 不支持所选语言。')
  const model = gunzipSync(readFileSync(join(directory, `${pack}.tzf.gz`)))
  const vad = gunzipSync(readFileSync(join(directory, 'silero_vad.onnx.gz')))
  const handle = withBytes(model, (modelPtr) => withBytes(vad, (vadPtr) => checked((error, size) =>
    wasm.tinyasr_load(modelPtr, model.length, vadPtr, vad.length, error, size))))
  const languageCode = new TextEncoder().encode(`${tinyLanguageCode(language)}\0`)

  const newFile = () => withBytes(languageCode, (lang) => checked((error, size) => wasm.tinyasr_file_new(handle, lang, 1, error, size)))
  wasm.tinyasr_file_free(newFile())
  return (samples: Float32Array) => {
    const file = newFile()
    const lines: string[] = []
    function drain() {
      for (let next = wasm.tinyasr_file_next(file); next; next = wasm.tinyasr_file_next(file)) {
        const words: { text: string }[] = JSON.parse(stringAt(next))
        const text = words.map((word) => word.text).join(' ')
          .replace(/\s+([,.!?;:，。！？；：])/g, '$1')
          .replace(/(?<=\p{Script=Han})\s+(?=\p{Script=Han})/gu, '').trim()
        if (text) lines.push(text)
      }
    }
    try {
      for (let offset = 0; offset < samples.length; offset += rate * 5) {
        const chunk = samples.subarray(offset, offset + rate * 5)
        const bytes = new Uint8Array(chunk.buffer, chunk.byteOffset, chunk.byteLength)
        withBytes(bytes, (ptr) => wasm.tinyasr_file_push(file, ptr, chunk.length))
        drain()
      }
      wasm.tinyasr_file_finish(file)
      drain()
      return lines.join(' ')
    } finally { wasm.tinyasr_file_free(file) }
  }
}

function sherpaDecoder() {
  const { createOfflineRecognizer } = require('sherpa-onnx') as SherpaSdk
  const paraformer = id === 'paraformer-zh'
  const recognizer = createOfflineRecognizer({
    modelConfig: {
      tokens: join(directory, paraformer ? 'tokens.txt' : 'tiny-tokens.txt'),
      numThreads: 1,
      debug: 0,
      provider: 'cpu',
      ...(paraformer ? { paraformer: { model: join(directory, 'model.int8.onnx') } } : {
        whisper: {
          encoder: join(directory, 'tiny-encoder.int8.onnx'),
          decoder: join(directory, 'tiny-decoder.int8.onnx'),
          language: language === 'auto' ? '' : language,
          task: 'transcribe',
          tailPaddings: -1
        }
      })
    }
  })
  return (samples: Float32Array) => {
    const stream = recognizer.createStream()
    try {
      stream.acceptWaveform(rate, samples)
      recognizer.decode(stream)
      const text = recognizer.getResult(stream).text.trim()
      return /^[[(（【][^\n]{1,80}[\])）】]$/.test(text) ? '' : text
    } finally { stream.free() }
  }
}

try {
  const decode = id === 'tiny-zh' ? tinyDecoder() : sherpaDecoder()
  port.on('message', ({ request, audio, punctuation }: { request: number; audio: ArrayBuffer; punctuation?: string }) => {
    try {
      const pcm = new DataView(audio)
      const samples = new Float32Array(pcm.byteLength / 2)
      for (let i = 0; i < samples.length; i++) samples[i] = pcm.getInt16(i * 2, true) / 32768
      const text = decode(samples)
      port.postMessage({ request, text: punctuation ? restorePunctuation(text, punctuation) : text })
    } catch (error) {
      port.postMessage({ request, error: error instanceof Error ? error.message : String(error) })
    }
  })
  port.postMessage({ ready: true })
} catch (error) {
  port.postMessage({ error: error instanceof Error ? error.message : String(error) })
}
