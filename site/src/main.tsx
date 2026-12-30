import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ArrowDownRight, ArrowRight, ArrowUpRight, AudioLines, BookOpen, Check, Code2, Copy,
  Cpu, Github, Languages, Mic, Monitor, Terminal
} from 'lucide-react'
import { version } from '../../package.json'
import icon from '../../build/icon.png'
import { modelIds, modelLabels } from '../../src/shared/models'
import './style.css'

const repo = 'https://github.com/89171/AudioAuto'
const liveScreenshot = `${import.meta.env.BASE_URL}autotext-live.webp`
const commands = ['npm ci', 'npm run dev']

const features = [
  { title: '系统音频实时字幕', detail: '采集浏览器、播放器和会议软件的声音。Linux 可通过 PipeWire 或 PulseAudio 的监听设备采集。', icon: AudioLines },
  { title: '双语桌面悬浮窗', detail: '自动翻译字幕，在其他窗口上方显示原文和译文。可配置翻译引擎，也可调整字幕位置和样式。', icon: Languages },
  { title: '会议录音', detail: '主动开启会议转写，结束后自动保存 WAV 录音与定稿字幕。', icon: Mic },
  { title: '音频文件与转写库', detail: '导入 WAV、MP3 等录音生成文字稿，在本地搜索、修订并导出 TXT 或 SRT。', icon: BookOpen }
] as const

function InstallCommands() {
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'unavailable'>('idle')

  async function copy() {
    try {
      await navigator.clipboard.writeText(commands.join('\n'))
      setCopyState('copied')
    } catch { setCopyState('unavailable') }
  }

  return <div className="terminal" aria-label="本地运行命令">
    <header>
      <span><Terminal size={16} /> 项目目录</span>
      <button type="button" onClick={() => void copy()}>
        {copyState === 'copied' ? <Check size={15} /> : <Copy size={15} />}
        {copyState === 'copied' ? '已复制' : '复制命令'}
      </button>
    </header>
    <pre><code>{commands.map((command) => <span className="terminal-line" key={command}>
      <span aria-hidden="true">$ </span>{command}
    </span>)}</code></pre>
    <span className="sr-only" role="status">{copyState === 'copied' ? '运行命令已复制。' : copyState === 'unavailable' ? '无法访问剪贴板，请选中命令复制。' : ''}</span>
  </div>
}

function Brand() {
  return <a href="#top" className="brand" aria-label="AutoText 首页"><img src={icon} alt="" width="33" height="33" /><span>AutoText</span></a>
}

function App() {
  return <>
    <a href="#content" className="skip">跳到主要内容</a>
    <header className="site-header dark" id="top">
      <div className="wrap nav">
        <Brand />
        <nav aria-label="网站导航">
          <a href="#features">功能</a>
          <a href="#models">模型</a>
          <a href="#install">安装</a>
          <a className="nav-repo" href={repo} aria-label="GitHub 源码"><Github size={18} /><span>GitHub</span><ArrowUpRight size={13} /></a>
        </nav>
      </div>
    </header>
    <main id="content">
      <div className="dark">
        <section className="hero wrap" aria-labelledby="hero-title">
          <div className="hero-copy">
            <h1 id="hero-title">电脑声音，<br /><em>实时转成字幕。</em></h1>
            <p>听会议、看视频，或整理一段录音。AutoText 在设备上识别语音，将原文和译文显示在桌面。</p>
            <div className="hero-actions">
              <a href="#install" className="button primary">安装方式 <ArrowRight size={17} /></a>
              <a href={repo} className="button secondary"><Github size={17} /> 查看源码</a>
            </div>
            <div className="platforms"><Monitor size={15} /> macOS 14.2+ · Windows · Linux</div>
          </div>
          <figure className="product">
            <a href={liveScreenshot} target="_blank" rel="noreferrer" aria-label="查看 AutoText 实时字幕界面大图">
              <img src={liveScreenshot} alt="AutoText 的实时字幕界面，左侧显示系统音频和双语记录，右侧显示桌面字幕预览。" width="1280" height="857" fetchPriority="high" />
            </a>
            <figcaption><span>AutoText 实时字幕 · 示例会话</span><a href={liveScreenshot} target="_blank" rel="noreferrer">查看大图 <ArrowUpRight size={13} /></a></figcaption>
          </figure>
        </section>
      </div>
      <section className="section features wrap" id="features" aria-labelledby="features-title">
        <header className="section-head">
          <h2 id="features-title">从声音到文字稿</h2>
          <p>实时听看与会后整理，都在同一个工作台完成。</p>
        </header>
        <div className="features-grid">
          {features.map(({ title, detail, icon: Icon }) => <article className="feature" key={title}>
            <span className="feature-icon"><Icon size={23} strokeWidth={1.75} /></span>
            <h3>{title}</h3>
            <p>{detail}</p>
          </article>)}
        </div>
      </section>
      <section className="model-section" id="models" aria-labelledby="models-title">
        <div className="section wrap model-layout">
          <header className="section-head">
            <span className="model-icon"><Cpu size={22} /></span>
            <h2 id="models-title">按语言选模型</h2>
            <p>首次使用时下载识别权重，之后可在本机离线转写。macOS 26 及更新版本还支持使用已安装的系统语言包翻译字幕。</p>
          </header>
          <dl className="models">
            {modelIds.map((id) => {
              const { name, detail, size } = modelLabels[id]
              return <div className="model" key={id}>
                <dt>{name}</dt>
                <dd>{detail}</dd>
                <dd className="model-size">{size}</dd>
              </div>
            })}
          </dl>
        </div>
      </section>
      <section className="section wrap install" id="install" aria-labelledby="install-title">
        <div className="install-copy">
          <header className="section-head">
            <h2 id="install-title">开始使用 AutoText</h2>
            <p>源码版本 v{version}。从 GitHub 获取项目后，在项目目录用 Node.js 22.12 或更新版本运行。</p>
          </header>
          <div className="install-links">
            <a className="button dark-button" href={repo}><Code2 size={18} /> 获取源码 <ArrowUpRight size={15} /></a>
            <a className="text-link" href={`${repo}#开发与发布`}>构建与打包说明 <ArrowDownRight size={16} /></a>
          </div>
        </div>
        <InstallCommands />
      </section>
    </main>
    <footer>
      <div className="wrap footer"><Brand /><a href={repo}>GitHub 项目 <ArrowUpRight size={15} /></a></div>
    </footer>
  </>
}

createRoot(document.getElementById('root')!).render(<App />)
