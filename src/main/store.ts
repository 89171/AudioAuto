import { app, safeStorage } from 'electron'
import { readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { defaults, type Secrets, type ServiceId, type Settings } from '../shared/config'
import { secretIdsSchema, secretsSchema, settingsSchema } from '../shared/schema'
import type { ServiceCredential } from './services'

const file = () => join(app.getPath('userData'), 'preferences.json')

function secureStorage() {
  return safeStorage.isEncryptionAvailable() &&
    (process.platform !== 'linux' || safeStorage.getSelectedStorageBackend() !== 'basic_text')
}

export class Credentials {
  constructor(
    private readonly encrypted?: string,
    private keyIds: ServiceId[] | undefined = encrypted ? undefined : [],
    private decoded?: Secrets
  ) {}

  get keys() { return this.keyIds ?? [] }
  get hasLegacyKeys() { return Boolean(this.encrypted) && this.keyIds === undefined }

  forService(id: ServiceId): ServiceCredential {
    if (!this.encrypted || (this.keyIds && !this.keyIds.includes(id))) return ''
    let failed: unknown
    return {
      read: (allowLegacy) => {
        if (this.keyIds ? !this.keyIds.includes(id) : !allowLegacy) return ''
        if (failed) throw failed
        try { return this.readSecrets()[id] ?? '' }
        catch (error) { failed = error; throw error }
      }
    }
  }

  private readSecrets(): Secrets {
    if (this.decoded) return this.decoded
    if (!this.encrypted) return {}
    try {
      if (!secureStorage()) throw new Error()
      const decoded = secretsSchema.parse(JSON.parse(safeStorage.decryptString(Buffer.from(this.encrypted, 'base64'))))
      this.decoded = decoded
      this.keyIds = (Object.keys(decoded) as ServiceId[]).filter((id) => Boolean(decoded[id]))
      return decoded
    } catch {
      throw new Error('无法读取已保存的 API 密钥。请确认已允许访问系统钥匙串，再重试。')
    }
  }

  withChanges(changes: Secrets): Credentials {
    if (!Object.keys(changes).length) return this
    const needsExisting = this.keyIds === undefined ||
      this.keyIds.some((id) => !Object.hasOwn(changes, id))
    const merged = { ...(needsExisting ? this.readSecrets() : {}), ...changes }
    const keys = (Object.keys(merged) as ServiceId[]).filter((id) => Boolean(merged[id]))
    if (!keys.length) return new Credentials()
    const decoded: Secrets = Object.fromEntries(keys.map((id) => [id, merged[id]]))
    try {
      if (!secureStorage()) throw new Error()
      const encrypted = safeStorage.encryptString(JSON.stringify(decoded)).toString('base64')
      return new Credentials(encrypted, keys, decoded)
    } catch {
      throw new Error('无法加密保存 API 密钥。请确认已允许访问系统钥匙串，再重试。')
    }
  }

  serialize() { return { encrypted: this.encrypted, keyIds: this.keyIds } }
}

export function loadSettings(): { settings: Settings; credentials: Credentials } {
  try {
    const saved = JSON.parse(readFileSync(file(), 'utf8'))
    const priorSettings = saved.settings
    const previousModel = priorSettings?.asr
    const migratedModel = previousModel === 'whisper' || previousModel === 'compatible' ? 'whisper-tiny'
      : previousModel === 'funasr' ? 'paraformer-zh' : defaults.asrModel
    const parsed = settingsSchema.safeParse(priorSettings?.asrModel === undefined
      ? { ...priorSettings, asrModel: migratedModel } : priorSettings)
    const keyIds = secretIdsSchema.safeParse(saved.keyIds)
    const encrypted = typeof saved.encrypted === 'string' && saved.encrypted ? saved.encrypted : undefined
    return {
      settings: parsed.success ? parsed.data : defaults,
      credentials: new Credentials(encrypted, encrypted && keyIds.success ? keyIds.data : undefined)
    }
  } catch { return { settings: defaults, credentials: new Credentials() } }
}
export function storeSettings(settings: Settings, credentials: Credentials) {
  const tmp = `${file()}.tmp`
  writeFileSync(tmp, JSON.stringify({ settings, ...credentials.serialize() }, null, 2), { mode: 0o600 })
  renameSync(tmp, file())
}
