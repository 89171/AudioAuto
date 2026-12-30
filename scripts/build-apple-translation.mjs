import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

if (process.platform !== 'darwin') process.exit(0)

const root = fileURLToPath(new URL('..', import.meta.url))
const source = join(root, 'native', 'apple-translation')
const bundle = join(root, 'build', 'apple-translation', 'AutoText Translation.app')
const executable = join(bundle, 'Contents', 'MacOS', 'AppleTranslation')
const directory = dirname(bundle)
const plist = join(source, 'Info.plist')
const swift = join(source, 'AppleTranslation.swift')
mkdirSync(directory, { recursive: true })
let sdkVersion = [0, 0]
try {
  sdkVersion = execFileSync('xcrun', ['--sdk', 'macosx', '--show-sdk-version'],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim().split('.').map(Number)
} catch { /* Other features can build without the macOS SDK. */ }
const [major, minor] = sdkVersion
if (!major || major < 26) {
  rmSync(executable, { force: true })
  console.warn('macOS 本地翻译需要 macOS 26 或更新版本的 SDK。此构建将跳过本地翻译助手。')
  process.exit(0)
}

const built = statSync(executable, { throwIfNoEntry: false })
if (built && [swift, plist, fileURLToPath(import.meta.url)].every((path) => statSync(path).mtimeMs <= built.mtimeMs)) process.exit(0)
mkdirSync(dirname(executable), { recursive: true })
writeFileSync(join(bundle, 'Contents', 'Info.plist'), readFileSync(plist))
const strategy = major > 26 || (major === 26 && minor >= 4) ? ['-D', 'AUTOTEXT_TRANSLATION_STRATEGY'] : []
const targets = ['arm64', 'x86_64'].map((arch) => {
  const path = join(directory, `AppleTranslation-${arch}`)
  execFileSync('xcrun', ['--sdk', 'macosx', 'swiftc', '-O', '-parse-as-library', '-target', `${arch}-apple-macosx26.0`,
    '-module-cache-path', join(directory, 'modules'),
    ...strategy, swift, '-o', path], { stdio: 'inherit' })
  return path
})
execFileSync('xcrun', ['lipo', '-create', ...targets, '-output', executable], { stdio: 'inherit' })
execFileSync('codesign', ['--force', '--sign', '-', bundle], { stdio: 'inherit' })
