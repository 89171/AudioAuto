import { net } from 'electron'
import { createHash, randomUUID } from 'node:crypto'
import { createReadStream, createWriteStream } from 'node:fs'
import { mkdir, rename, rm, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { Readable, Transform } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import type { ReadableStream } from 'node:stream/web'
import { modelLabels, type ModelId, type RecognitionLanguage } from '../shared/models'
import { tinyPackFor, type TinyPack } from '../shared/tiny-models'

type Asset = { name: string; url: string; size: number; sha256: string }

function asset(repo: string, revision: string, file: string, size: number, sha256: string): Asset {
  return { name: file.split('/').at(-1)!, url: `https://huggingface.co/${repo}/resolve/${revision}/${file}`, size, sha256 }
}

const tinyRepo = 'TelegramMessenger/TinyASR'
const tinyRevision = '0b8ad96c026b90e3d47e20fa2b3d7b0c87a68239'
const paraformerRepo = 'csukuangfj/sherpa-onnx-paraformer-zh-small-2024-03-09'
const paraformerRevision = '63ddc3cd0f2810b68289a7b3876e62ef5d53d6df'
const whisperRepo = 'csukuangfj/sherpa-onnx-whisper-tiny'
const whisperRevision = '65176e2deb88badc814a94058666cadccc29b61c'
const tinyFiles: Record<TinyPack, [size: number, sha256: string]> = {
  'am': [36730123, '51a75b6df8bdc1b1d220015c5a9849499dfe63b8e1c59b7e9d4fa5777f6bb827'],
  'ar': [31288180, 'ab77dcb6a17fd2b4b0d0ecf1534f6b1147ab28dbabcd6e5a4c4340bdd5eeb4e3'],
  'be': [36771925, '550c75a2e67f7d9a8f9a294a30d174ea3d4e6823035ce7905581f034c406f744'],
  'bg-sr-hr-bs-sl-mk': [36792910, '5a0818f88129b4ca15a6e5684901329a056661d9b8b8025d69ac8bb242d9d189'],
  'bn': [35834382, 'acf676cdf33b97072f83224a5af7af105f1a4d86d7e448b6a4afc5d387cba791'],
  'el': [35845004, 'd3f8672c1908d2bcc34c92ee33b32ea89deea0c0e94559b923d5b4a7f3cc2361'],
  'en-es-it-pt': [32201841, '7f2dcfcf16abd076769291aff538afa48ae08697c1ec69b90c7b9896f28b2e20'],
  'en-km': [30127841, '3c967ecf85208ef859f8610084df306b844f01a82f072aeda1413f960774d590'],
  'en-ru-uk': [33400935, '5215d4e6c90b9c119f1267862d83833ba5b6ea9c28c5df4ebefe4265e26f2f53'],
  'fa': [35815690, '88dce8f9af55e337f325834222808017fe5764a35e5a8ac52375b4779808e71f'],
  'fr-de': [32274593, 'bad824503ae2250abab9004e36e863746e540209e01200a2294314e185a6b226'],
  'gu-bn-pa-si-or-as': [38290793, '5199fb8981ed019731d7baa1b078043607814b9c10ee76f0ef741a4583d9c83d'],
  'he': [37799563, 'dcda824d137c690816796803af6dfccaab82beb3a1d9387e446803b12aa2d365'],
  'hi-mr-ur': [31845582, 'e3e961db0dfb0fc7508b70015280a1e7aae97d5a458840ca08b7d475e59a94ed'],
  'hu-fi-et': [37774766, '1a9748a89206e1dd0d34111d36e9c26e6ce81118da9258287601adcaaebca353'],
  'id-ms': [31307736, '5f4dc3a9a59b4ffbac3dfcef3cbd487c1859cb3967f38c1400e7a85230ae7eac'],
  'ja': [38764152, 'a45ae9ceefd835f445129186d305162ee40a2c7603b2c8bd762e4a51cbb303d7'],
  'ka-hy': [36813389, '28977ea8f4dae34968e1bc8f717dc8c34773fdbad97e5991c4fa369e22e5d73b'],
  'kk-ky': [37766858, '9af0bc3bb49824d7c5e02a9f81118b19d5d8984af75479a8ab18e8e0ccc7bd12'],
  'ko': [37771646, '90628502ceb88b0d06f7d47a0d01f2a2c5be7ff5df940050c8a58837396a24f0'],
  'ku': [36787158, '142e1985f19571e75761fecd7d40d27d67f6c21090e4245cdebbb28205b08ae8'],
  'lt-lv': [36807639, '908d833e27a77289c20ff114b9567e45836d33eb7b79af037df649906b7d6991'],
  'mn': [36715471, '4ad0c074a4996f2e7de27a96504b5967fb53dc218b1c701c7c7b34d87f50f295'],
  'my': [35838550, 'd0deec7b8c745e5f66424c3b98e745d300b0c5f881372a040216dfcbdffda7ce'],
  'nl-sv-no-da-is-af': [38278216, 'f3953e13b986071c11fc333ae6d9ca973fc0a67e9364fb5203e4ac7082e8d234'],
  'pl-cs-sk': [31813763, '66ecf9a7b787e9dc77e8b1eb56357e38f309101ea8c531825b34961f8da891fd'],
  'ro-sq': [36809390, '3ded1e7a2330cf38ebabbf1521d90f91ab6f3c32fbf01be009910fc190546d91'],
  'ta-te-kn-ml': [38749394, '650a602c38c3472f0edc7aed79419fa059dc1b8887dc2e49e2333503add04853'],
  'tg': [36742394, '362f72d70df36b7c7dfeb78b440165d2c3035468dcb39eed0997aa371ebe2f69'],
  'th-lo': [36804870, '0293cfe94a3a344c308365e348570427d6436f7bcc737da961d69eedc4c2b7d8'],
  'tk': [36778359, '17c8a03f92f6a80f3d20536fea81b685b8fe801f7b2226c767cf0f27fb27c967'],
  'tr-az': [31313496, '8c24de3262e4615cb0734a32be7ebf9e48eaddf60d9a9bfd4f95d16bb0691a78'],
  'tt-ba': [37754681, '3417ec872ce7cd9fff0935534a01d788d05b66d5c3e1b6c84f2b46d020442052'],
  'uz': [34192838, '28593eb4d94907077162a508c3953913e25ee1ae7e1c49888812e86e4a955546'],
  'vi': [36794068, '57435cb0ccc03aabd571b15fe550dcb5474f7abc75d4e7f541aaa7d5cf6d25fe'],
  'yue': [39728127, '8e7cce5aed5c546930259bb7f0eb5073b72194c2a403775b5b30e00c32fec29e'],
  'zh': [37248428, '533cd1ccf30fc6f4e0308dfa81f80f0323bacc51a927c1850a24e7a8e176bb59'],
}

const tinyRuntime: Asset[] = [
  asset(tinyRepo, tinyRevision, 'models/silero_vad.onnx.gz', 1936861, '4f4fd094f7d05a852d037c5c190c91fd2c0b87047f4f788da63ad7322e7fbc13'),
  {
    name: 'tinyasr.wasm',
    url: 'https://raw.githubusercontent.com/dkaraush/tinyasr/39021c5372df3d311c9968583c60331e03ab097b/web/tinyasr.wasm',
    size: 885977,
    sha256: 'feaf674f85b66ff80243397f3c10f103d5eef92ffae277490601ea45af2eb0e7'
  }
]

const files: Record<Exclude<ModelId, 'tiny-zh'>, Asset[]> = {
  'paraformer-zh': [
    asset(paraformerRepo, paraformerRevision, 'model.int8.onnx', 81828675, '3ef6c19369b912f7caf3cef8e545c5ccd1a33d9d7ec792a46668dc41c4b229ec'),
    asset(paraformerRepo, paraformerRevision, 'tokens.txt', 75352, '4b2d964e18b9cf139b473003b6698fb2ed9a2a5ec55b93daa677b28f578897aa')
  ],
  'whisper-tiny': [
    asset(whisperRepo, whisperRevision, 'tiny-encoder.int8.onnx', 12937772, 'd24fb083ae3b1041fc24e97971d60e280c9342201fbb67b0ab428a8b4a51a434'),
    asset(whisperRepo, whisperRevision, 'tiny-decoder.int8.onnx', 89855401, 'd2fece8dd42771f1df975c6c0445770d0c292bf7547c2cae04a6c0cc57540925'),
    asset(whisperRepo, whisperRevision, 'tiny-tokens.txt', 816730, 'b34b360dbb493e781e479794586d661700670d65564001f23024971d1f2fa126')
  ]
}

function modelFiles(id: ModelId, language: RecognitionLanguage) {
  if (id !== 'tiny-zh') return files[id]
  const pack = tinyPackFor(language)
  if (!pack) throw new Error('TinyASR 不支持所选语言。')
  return [...tinyRuntime, asset(tinyRepo, tinyRevision, `models/${pack}.tzf.gz`, ...tinyFiles[pack])]
}

async function cached(path: string, file: Asset, signal: AbortSignal) {
  const info = await stat(path).catch(() => undefined)
  if (!info?.isFile() || info.size !== file.size) return false
  const hash = createHash('sha256')
  for await (const chunk of createReadStream(path, { signal })) hash.update(chunk)
  return hash.digest('hex') === file.sha256
}

class DownloadError extends Error {
  constructor(message: string, readonly retryable = false) { super(message) }
}

async function transfer(file: Asset, temporary: string, report: (bytes: number) => void, signal: AbortSignal, retry: boolean) {
  const url = new URL(file.url)
  if (retry && url.hostname === 'huggingface.co') url.searchParams.set('download', 'true')
  const offset = (await stat(temporary).catch(() => undefined))?.size ?? 0
  const headers = offset ? { Range: `bytes=${offset}-` } : undefined
  const stalled = new AbortController()
  const network = AbortSignal.any([signal, stalled.signal])
  const timeout = () => setTimeout(() => stalled.abort(), 45_000)
  let timer = timeout()
  let host = url.hostname
  try {
    const response = await net.fetch(url.href, { credentials: 'omit', headers, signal: network })
    if (response.url) host = new URL(response.url).hostname
    if (!response.ok || !response.body) {
      void response.body?.cancel().catch(() => undefined)
      throw new DownloadError(`${host} 返回 HTTP ${response.status}。`, response.status >= 500 || [408, 429].includes(response.status))
    }
    let received = 0
    if (response.status === 206) {
      const range = response.headers.get('content-range')
      const expected = `bytes ${offset}-${file.size - 1}/${file.size}`
      if (range !== expected) {
        void response.body.cancel().catch(() => undefined)
        throw new DownloadError(`${host} 返回的下载范围不正确。`)
      }
      received = offset
    }
    let reported = 0
    await pipeline(Readable.fromWeb(response.body as ReadableStream<Uint8Array>), new Transform({
      transform(chunk: Buffer, _encoding, done) {
        clearTimeout(timer)
        timer = timeout()
        received += chunk.length
        if (received > file.size) { done(new DownloadError('文件大小不符合预期。')); return }
        if (Date.now() - reported >= 160 || received === file.size) {
          reported = Date.now()
          report(received)
        }
        done(null, chunk)
      }
    }), createWriteStream(temporary, { flags: response.status === 206 && offset ? 'a' : 'w' }), { signal: network })
    if (received !== file.size) throw new DownloadError(`${host} 提前断开连接。`, true)
  } catch (error) {
    signal.throwIfAborted()
    if (error instanceof DownloadError) throw error
    if (stalled.signal.aborted) throw new DownloadError(`连接 ${host} 超时。`, true)
    const code = (error as NodeJS.ErrnoException)?.code
    if (code && ['EACCES', 'EPERM', 'ENOSPC', 'EROFS'].includes(code)) {
      throw new DownloadError(`无法写入本地模型缓存（${code}）。`)
    }
    const reason = error instanceof Error ? error.message.match(/ERR_[A-Z_]+/)?.[0] : undefined
    throw new DownloadError(`与 ${host} 的连接中断${reason ? `（${reason}）` : ''}。`, true)
  } finally { clearTimeout(timer) }
}

async function download(path: string, file: Asset, report: (bytes: number) => void, signal: AbortSignal) {
  const timed = AbortSignal.any([signal, AbortSignal.timeout(20 * 60 * 1000)])
  const temporary = `${path}.${randomUUID()}.part`
  try {
    try { await transfer(file, temporary, report, timed, false) }
    catch (error) {
      timed.throwIfAborted()
      if (!(error instanceof DownloadError) || !error.retryable) throw error
      if (!await cached(temporary, file, timed)) await transfer(file, temporary, report, timed, true)
    }
    if (!await cached(temporary, file, timed)) throw new DownloadError('文件校验失败。')
    signal.throwIfAborted()
    await rename(temporary, path)
  } catch (error) {
    signal.throwIfAborted()
    const detail = timed.aborted ? '下载超时。' : error instanceof Error ? error.message : String(error)
    throw new Error(`下载 ${file.name} 失败。${detail}`)
  } finally { await rm(temporary, { force: true }).catch(() => undefined) }
}

export function prepareAssets(root: string, id: ModelId, language: RecognitionLanguage, allowDownload: () => boolean, progress: (percent: number) => void, signal: AbortSignal) {
  return prepareFiles(join(root, id), modelLabels[id].name, modelFiles(id, language), allowDownload, progress, signal)
}

export const punctuationFilename = 'punctuation-zh-en.onnx'
const punctuationAsset = {
  ...asset('ranger810/sherpa-onnx-punct-ct-transformer-zh-en-vocab272727-2024-04-12-int8',
    '5cccf43af83e4fc50d1d55b8410312e87709be70', 'model.int8.onnx', 75519198,
    '65a3fb9f5ad7bfb96bf69e0dc4481df97f6ee60513c1d94ce981ba6effd524b1'),
  name: punctuationFilename
}

export async function preparePunctuation(root: string, allowDownload: () => boolean, progress: (percent: number) => void, signal: AbortSignal) {
  const directory = await prepareFiles(root, '中英文标点模型', [punctuationAsset], allowDownload, progress, signal)
  return directory ? join(directory, punctuationFilename) : undefined
}

async function prepareFiles(
  directory: string, name: string, assets: readonly Asset[], allowDownload: () => boolean,
  progress: (percent: number) => void, signal: AbortSignal
) {
  const missing: Asset[] = []
  const total = assets.reduce((sum, file) => sum + file.size, 0)
  let available = 0
  for (const file of assets) {
    signal.throwIfAborted()
    if (await cached(join(directory, file.name), file, signal)) available += file.size
    else missing.push(file)
  }
  if (!missing.length) return directory
  if (!allowDownload()) return undefined
  await mkdir(directory, { recursive: true })
  const report = (bytes: number) => progress(Math.floor((available + bytes) / total * 100))
  report(0)
  for (const file of missing) {
    try { await download(join(directory, file.name), file, report, signal) }
    catch (error) {
      if (signal.aborted) throw error
      const message = error instanceof Error ? error.message : String(error)
      throw new Error(`${name}：${message}`)
    }
    available += file.size
  }
  return directory
}
