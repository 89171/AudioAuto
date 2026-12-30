import { randomUUID } from 'node:crypto'
import { closeSync, mkdirSync, openSync, readFileSync, renameSync, rmSync, writeFileSync, writeSync } from 'node:fs'
import { readFile, readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { z } from 'zod'
import { fileSampleRate } from '../shared/file-audio'
import type { LineEdit, TranscriptEntry, TranscriptLine, TranscriptSource, TranscriptSummary } from '../shared/library'

const recordId = z.uuid()
const text = z.string().trim().min(1).max(7000)
const translation = z.string().trim().max(14000).optional()
export const lineEditSchema = z.object({ text, translation })
const lineSchema = z.object({
  ...lineEditSchema.shape,
  id: recordId,
  at: z.number().finite().nonnegative(),
  end: z.number().finite().nonnegative()
}).refine((line) => line.at < line.end)
export const transcriptLinesSchema = z.array(lineSchema).min(1).max(25_000)
const titleSchema = z.string().trim().min(1).max(120)
const entrySchema = z.object({
  id: recordId,
  title: titleSchema,
  createdAt: z.number().int().nonnegative(),
  source: z.enum(['meeting', 'live', 'file']),
  audioSeconds: z.number().positive().optional(),
  lines: z.array(lineSchema).max(25_000)
})

function writeAll(fd: number, bytes: Buffer, position: number) {
  for (let written = 0; written < bytes.length;) {
    const length = writeSync(fd, bytes, written, bytes.length - written, position + written)
    if (length <= 0) throw new Error('无法写入会议录音。')
    written += length
  }
}

export class WavRecording {
  private fd?: number
  private bytes = 0

  constructor(path: string) {
    const fd = openSync(path, 'wx', 0o600)
    try { writeAll(fd, Buffer.alloc(44), 0) }
    catch (error) { closeSync(fd); throw error }
    this.fd = fd
  }

  append(pcm: Buffer) {
    if (this.fd === undefined) return
    if (this.bytes + pcm.length > 0xffffffff - 36) throw new Error('会议录音已达到 WAV 文件大小上限。')
    writeAll(this.fd, pcm, 44 + this.bytes)
    this.bytes += pcm.length
  }

  finish() {
    const fd = this.fd
    if (fd === undefined) return this.seconds
    this.fd = undefined
    try {
      const wav = Buffer.alloc(44)
      wav.write('RIFF', 0)
      wav.writeUInt32LE(36 + this.bytes, 4)
      wav.write('WAVEfmt ', 8)
      wav.writeUInt32LE(16, 16)
      wav.writeUInt16LE(1, 20)
      wav.writeUInt16LE(1, 22)
      wav.writeUInt32LE(fileSampleRate, 24)
      wav.writeUInt32LE(fileSampleRate * 2, 28)
      wav.writeUInt16LE(2, 32)
      wav.writeUInt16LE(16, 34)
      wav.write('data', 36)
      wav.writeUInt32LE(this.bytes, 40)
      writeAll(fd, wav, 0)
    } finally { closeSync(fd) }
    return this.seconds
  }

  private get seconds() { return this.bytes / (fileSampleRate * 2) || undefined }
}

export class TranscriptLibrary {
  constructor(private readonly root: string) {}

  folder(id: unknown) { return join(this.root, recordId.parse(id)) }

  private manifest(id: unknown) { return join(this.folder(id), 'transcript.json') }

  audioPath(id: unknown) {
    if (!this.read(id).audioSeconds) throw new Error('此记录没有会议录音。')
    return join(this.folder(id), 'recording.wav')
  }

  startRecording(id: string) {
    const directory = this.folder(id)
    mkdirSync(directory, { recursive: true, mode: 0o700 })
    return new WavRecording(join(directory, 'recording.wav'))
  }

  private write(entry: TranscriptEntry) {
    const destination = this.manifest(entry.id)
    mkdirSync(this.folder(entry.id), { recursive: true, mode: 0o700 })
    const temporary = join(this.folder(entry.id), `.${randomUUID()}.tmp`)
    try {
      writeFileSync(temporary, JSON.stringify(entry), { mode: 0o600, flag: 'wx' })
      renameSync(temporary, destination)
    } finally { rmSync(temporary, { force: true }) }
  }

  add(source: TranscriptSource, title: string, lines: TranscriptLine[], audioSeconds?: number, createdAt = Date.now(), id: string = randomUUID()) {
    const entry = entrySchema.parse({ id, title, lines, createdAt, source, audioSeconds })
    this.write(entry)
    return entry
  }

  discardEmptyRecording(id: string) {
    rmSync(join(this.folder(id), 'recording.wav'), { force: true })
  }

  read(id: unknown) {
    return entrySchema.parse(JSON.parse(readFileSync(this.manifest(id), 'utf8')))
  }

  async list(query: unknown): Promise<TranscriptSummary[]> {
    const filter = z.string().max(160).parse(query).trim().toLowerCase()
    const folders = await readdir(this.root, { withFileTypes: true }).catch((error) => {
      if (error.code !== 'ENOENT') throw error
      return []
    })
    const records: TranscriptSummary[] = []
    for (const folder of folders) {
      if (!folder.isDirectory() || !recordId.safeParse(folder.name).success) continue
      try {
        const raw = await readFile(this.manifest(folder.name), 'utf8')
        const { lines, ...entry } = entrySchema.parse(JSON.parse(raw))
        if (entry.id !== folder.name) continue
        if (filter && !entry.title.toLowerCase().includes(filter) &&
          !lines.some(({ text, translation }) => [text, translation ?? ''].some((value) => value.toLowerCase().includes(filter)))) continue
        records.push({ ...entry, lineCount: lines.length, preview: lines[0]?.text.slice(0, 100) ?? '' })
      } catch { /* Ignore uncommitted, unreadable or removed entries. */ }
    }
    return records.sort((a, b) => b.createdAt - a.createdAt)
  }

  rename(id: unknown, title: unknown) {
    const entry = this.read(id)
    entry.title = titleSchema.parse(title)
    this.write(entry)
  }

  edit(id: unknown, lineId: unknown, value: unknown) {
    const entry = this.read(id)
    const line = entry.lines.find((candidate) => candidate.id === lineId)
    if (!line) throw new Error('找不到要编辑的字幕。')
    const edit: LineEdit = lineEditSchema.parse(value)
    line.text = edit.text
    line.translation = edit.translation ?? ''
    this.write(entry)
  }

  mergeTranslations(id: string, lines: TranscriptLine[]) {
    const entry = this.read(id)
    const byId = new Map(lines.map((line) => [line.id, line]))
    let changed = false
    for (const line of entry.lines) {
      const latest = byId.get(line.id)
      if (latest?.translation && latest.text === line.text && line.translation === undefined) {
        line.translation = latest.translation.slice(0, 14000)
        changed = true
      }
    }
    if (changed) this.write(entry)
  }
}
