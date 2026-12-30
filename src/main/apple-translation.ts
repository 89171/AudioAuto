import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { app } from 'electron'
import type { Settings } from '../shared/config'
import type { RecognitionLanguage } from '../shared/models'

type Target = Settings['translation']['target']
type Request = { source: RecognitionLanguage; target: Target } & (
  { action: 'status' } | { action: 'translate'; text: string }
)
type Reply = { id?: number; text?: string; status?: string; error?: string }
type Pending = { resolve(reply: Reply): void; reject(error: unknown): void }

const errors: Record<string, string> = {
  needsDownload: '请在「翻译服务 → macOS 本地翻译」中下载所需语言包。',
  unsupportedPair: 'macOS 本地翻译不支持此语言组合。',
  unknownSource: 'macOS 未能识别原文语言，请在「语音识别」指定语言。',
  cancelled: 'macOS 已取消翻译。',
  translationFailed: 'macOS 本地翻译失败，请检查语言包后重试。'
}
const translationError = (code: string) => new Error(errors[code] ?? errors.translationFailed)

export function appleTranslationPath() {
  const root = app.isPackaged ? process.resourcesPath : join(app.getAppPath(), 'build', 'apple-translation')
  return join(root, 'AutoText Translation.app', 'Contents', 'MacOS', 'AppleTranslation')
}

export class AppleTranslation {
  private worker?: ChildProcessWithoutNullStreams
  private sequence = 0
  private readonly pending = new Map<number, Pending>()

  constructor(readonly supported: boolean) {}

  get available() { return this.supported && existsSync(appleTranslationPath()) }

  private start() {
    if (this.worker) return this.worker
    if (!this.available) throw new Error('macOS 本地翻译需要 macOS 26 或更新版本以及随应用提供的翻译组件。')
    const worker = spawn(appleTranslationPath(), [], { stdio: 'pipe' })
    this.worker = worker
    worker.stderr.resume()
    worker.stdin.on('error', () => this.stopWorker(worker, new Error('macOS 翻译组件已断开。')))
    worker.once('error', () => this.stopWorker(worker, new Error('无法启动 macOS 翻译组件。')))
    worker.once('exit', () => this.stopWorker(worker, new Error('macOS 翻译组件已退出。')))
    createInterface({ input: worker.stdout }).on('line', (line) => {
      try {
        const reply: Reply = JSON.parse(line)
        if (this.worker === worker && Number.isInteger(reply.id)) this.pending.get(reply.id!)?.resolve(reply)
      } catch { /* Ignore diagnostics written by the system framework. */ }
    })
    return worker
  }

  private stopWorker(worker: ChildProcessWithoutNullStreams, error: Error) {
    if (this.worker !== worker) return
    this.worker = undefined
    for (const call of this.pending.values()) call.reject(error)
    if (worker.exitCode === null) worker.kill()
  }

  private async request(input: Request, signal?: AbortSignal): Promise<Reply> {
    signal?.throwIfAborted()
    const worker = this.start()
    const id = ++this.sequence
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => this.stopWorker(worker, new Error('macOS 翻译组件响应超时，请检查系统里的翻译语言包。')), 25_000)
      const clear = () => {
        clearTimeout(timeout)
        this.pending.delete(id)
        signal?.removeEventListener('abort', abort)
      }
      const abort = () => { clear(); reject(signal?.reason) }
      this.pending.set(id, {
        resolve: (reply) => { clear(); resolve(reply) },
        reject: (error) => { clear(); reject(error) }
      })
      signal?.addEventListener('abort', abort, { once: true })
      worker.stdin.write(JSON.stringify({ id, ...input }) + '\n')
    })
  }

  async translate(text: string, source: RecognitionLanguage, target: Target, signal?: AbortSignal) {
    const reply = await this.request({ action: 'translate', source, target, text }, signal)
    if (reply.error || !reply.text?.trim()) throw translationError(reply.error ?? 'translationFailed')
    return reply.text.trim()
  }

  async check(source: RecognitionLanguage, target: Target) {
    const reply = await this.request({ action: 'status', source, target })
    if (reply.status === 'installed' || reply.status === 'same') return reply.status
    throw translationError(reply.status ?? reply.error ?? 'translationFailed')
  }

  close() {
    if (this.worker) this.stopWorker(this.worker, new Error('macOS 翻译组件已停止。'))
  }
}
