import { existsSync } from 'node:fs'
import { Worker } from 'node:worker_threads'
import type { ModelStatus, PunctuationStatus } from '../shared/api'
import type { Settings } from '../shared/config'
import { prepareAssets, preparePunctuation } from './model-assets'

type Configuration = Pick<Settings, 'asrModel' | 'sourceLanguage'>
type Reply = { request: number; text?: string; error?: string } | { ready: true } | { error: string }
type Pending = { resolve(text: string): void; reject(error: unknown): void }

function unpacked(path: string) {
  const diskPath = path.replace(/([\\/])app\.asar([\\/])/, '$1app.asar.unpacked$2')
  return diskPath !== path && existsSync(diskPath) ? diskPath : path
}

class Decoder {
  readonly ready: Promise<void>
  private readonly worker: Worker
  private readonly pending = new Map<number, Pending>()
  private sequence = 0
  private failure?: Error
  private failStartup!: (error: unknown) => void

  constructor(workerData: { id: Configuration['asrModel']; language: string; directory: string }, onFailure: (error: Error) => void) {
    this.worker = new Worker(unpacked(`${__dirname}/recognition-worker.js`), { workerData })
    this.ready = new Promise<void>((resolve, reject) => {
      this.failStartup = reject
      const fail = (error: Error) => {
        if (this.failure) return
        this.close(error)
        onFailure(error)
      }
      this.worker.on('message', (reply: Reply) => {
        if ('ready' in reply) { resolve(); return }
        if (!('request' in reply)) { fail(new Error(reply.error)); return }
        const call = this.pending.get(reply.request)
        if (reply.error) call?.reject(new Error(reply.error))
        else call?.resolve(reply.text ?? '')
      })
      this.worker.on('error', fail)
      this.worker.on('exit', () => fail(new Error('识别模型已退出，请重新加载。')))
    })
  }

  decode(pcm: Buffer, signal?: AbortSignal, punctuation?: string): Promise<string> {
    if (this.failure) return Promise.reject(this.failure)
    signal?.throwIfAborted()
    const request = ++this.sequence
    const audio = Uint8Array.from(pcm).buffer
    return new Promise((resolve, reject) => {
      const clear = () => {
        this.pending.delete(request)
        signal?.removeEventListener('abort', cancel)
      }
      const cancel = () => { clear(); reject(signal?.reason) }
      this.pending.set(request, {
        resolve: (text) => { clear(); resolve(text) },
        reject: (error) => { clear(); reject(error) }
      })
      signal?.addEventListener('abort', cancel, { once: true })
      try { this.worker.postMessage({ request, audio, punctuation }, [audio]) }
      catch (error) { clear(); reject(error) }
    })
  }

  close(error = new Error('识别模型已停止。')) {
    if (this.failure) return
    this.failure = error
    this.failStartup(error)
    for (const call of this.pending.values()) call.reject(error)
    void this.worker.terminate().catch(() => undefined)
  }
}

type Job = {
  key: string
  controller: AbortController
  download: boolean
  task?: Promise<Decoder | undefined>
  decoder?: Decoder
}

export class BuiltInRecognition {
  private job?: Job
  private punctuationTask?: Promise<void>
  private readonly punctuationController = new AbortController()

  constructor(
    private readonly cache: string,
    private readonly publish: (status: ModelStatus) => void,
    private readonly publishPunctuation: (status?: PunctuationStatus) => void,
    private punctuationPath?: string
  ) {}

  prepare(settings: Configuration, download: boolean): Promise<Decoder | undefined> {
    const id = settings.asrModel
    if (id === 'paraformer-zh' && download) this.ensurePunctuation()
    const key = `${id}:${settings.sourceLanguage}`
    if (this.job?.key === key) {
      this.job.download ||= download
      if (this.job.task) return this.job.task
    }
    this.closeJob()
    const job: Job = { key, controller: new AbortController(), download }
    this.job = job
    const signal = job.controller.signal
    const status = (phase: ModelStatus['phase'], detail?: string, progress?: number) => {
      if (this.job === job) this.publish({ id, phase, detail, progress })
    }
    const fail = (error: unknown) => {
      if (signal.aborted) return
      job.task = undefined
      status('error', error instanceof Error ? error.message : String(error))
    }
    job.task = (async () => {
      status('checking')
      try {
        const directory = await prepareAssets(this.cache, id, settings.sourceLanguage, () => job.download, (progress) => status('downloading', undefined, progress), signal)
        signal.throwIfAborted()
        if (!directory) {
          job.task = undefined
          status('missing')
          return
        }
        status('loading')
        const decoder = new Decoder({ id, directory, language: settings.sourceLanguage }, fail)
        job.decoder = decoder
        await decoder.ready
        signal.throwIfAborted()
        status('ready')
        return decoder
      } catch (error) {
        job.decoder?.close()
        fail(error)
      }
    })()
    return job.task
  }

  async decode(settings: Configuration, pcm: Buffer, signal?: AbortSignal) {
    signal?.throwIfAborted()
    const decoder = await this.prepare(settings, false)
    signal?.throwIfAborted()
    if (!decoder) throw new Error('识别模型未就绪，请在语音识别页面重试。')
    return decoder.decode(pcm, signal, this.punctuationFor(settings))
  }

  punctuationFor(settings: Configuration) {
    return settings.asrModel === 'paraformer-zh' ? this.punctuationPath : undefined
  }

  private ensurePunctuation() {
    if (this.punctuationPath || this.punctuationTask) return
    const signal = this.punctuationController.signal
    this.punctuationTask = preparePunctuation(this.cache, () => true,
      (progress) => this.publishPunctuation({ phase: 'downloading', progress }), signal)
      .then((path) => {
        this.punctuationPath = path
        this.publishPunctuation()
      })
      .catch((error) => {
        if (!signal.aborted) this.publishPunctuation({ phase: 'error', detail: error instanceof Error ? error.message : String(error) })
      })
      .finally(() => { this.punctuationTask = undefined })
  }

  close() {
    this.punctuationController.abort()
    this.closeJob()
  }

  private closeJob() {
    const job = this.job
    this.job = undefined
    job?.controller.abort()
    job?.decoder?.close()
  }
}
