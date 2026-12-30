import { build } from 'electron-builder'

const address = process.env.AUTOTEXT_UPDATE_URL
if (!address) throw new Error('请在构建环境设置 AUTOTEXT_UPDATE_URL。')
const url = new URL(address)
if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) {
  throw new Error('更新源须为公开的 HTTPS 目录地址。')
}
if (!url.pathname.endsWith('/')) url.pathname += '/'
const options = { publish: [{ provider: 'generic', url: url.href }] }
if (process.platform === 'darwin') {
  options.forceCodeSigning = true
  options.mac = { notarize: true }
} else if (process.platform === 'win32') {
  options.forceCodeSigning = true
}

await build({ publish: 'always', config: options })
console.log('构建完成。将安装包、更新包和 blockmap 上传至更新目录，再上传对应的 latest*.yml。')
