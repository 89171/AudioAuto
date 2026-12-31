import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ArrowRight, ArrowUpRight, AudioLines, Captions, Check, Copy, FileAudio,
  Github, Mic, Monitor, Pause, Play, Plus, Terminal
} from 'lucide-react'
import { version } from '../../package.json'
import icon from '../../build/icon.png'
import { defaults, type Settings } from '../../src/shared/config'
import { modelIds, modelLabels } from '../../src/shared/models'
import { captionSamples, pageCopy, type Locale } from './copy'
import './style.css'

const repo = 'https://github.com/89171/AudioAuto'
const screenshot = `${import.meta.env.BASE_URL}autotext-live.webp`
const commands = [`git clone ${repo}.git`, 'cd AudioAuto', 'npm ci', 'npm run dev']
const featureIcons = [AudioLines, Captions, Mic, FileAudio]
const languageKey = 'autotext-site-language'
const previewDefaults = {
  mode: defaults.overlay.mode,
  fontSize: defaults.overlay.fontSize,
  opacity: Math.round(defaults.overlay.opacity * 100)
}
const previewModes = ['both', 'original', 'translation'] as const

function initialLocale(): Locale {
  const query = new URLSearchParams(window.location.search).get('lang')
  if (query === 'en' || query === 'zh') return query

  try {
    return window.localStorage.getItem(languageKey) === 'en' ? 'en' : 'zh'
  } catch {
    return 'zh'
  }
}

function InstallCommands({ locale }: { locale: Locale }) {
  const t = pageCopy[locale]
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'unavailable'>('idle')

  async function copy() {
    try {
      await navigator.clipboard.writeText(commands.join('\n'))
      setCopyState('copied')
    } catch {
      setCopyState('unavailable')
    }
  }

  return (
    <div className="terminal">
      <div className="terminal-header">
        <span><Terminal size={15} /> {t.commands}</span>
        <button type="button" onClick={() => void copy()}>
          {copyState === 'copied' ? <Check size={14} /> : <Copy size={14} />}
          {copyState === 'copied' ? t.copied : t.copy}
        </button>
      </div>
      <pre><code>{commands.map((command) => (
        <span className="terminal-line" key={command}><span aria-hidden="true">$ </span>{command}</span>
      ))}</code></pre>
      <span className={copyState === 'unavailable' ? 'terminal-error' : 'sr-only'} role="status">
        {copyState === 'copied' ? t.copied : copyState === 'unavailable' ? t.copyError : ''}
      </span>
    </div>
  )
}

function CaptionDemo({ locale }: { locale: Locale }) {
  const t = pageCopy[locale]
  const [line, setLine] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [appearance, setAppearance] = useState(previewDefaults)
  const { fontSize, mode, opacity } = appearance
  const sample = captionSamples[line]
  const lastLine = captionSamples.length - 1

  useEffect(() => {
    if (!playing) return

    const timer = window.setTimeout(() => {
      if (line === lastLine) setPlaying(false)
      else setLine(line + 1)
    }, 3000)

    return () => window.clearTimeout(timer)
  }, [line, playing, lastLine])

  function togglePlayback() {
    if (!playing && line === lastLine) setLine(0)
    setPlaying(!playing)
  }

  return (
    <div className="caption-demo" data-playing={playing}>
      <div className="caption-stage">
        <div className="caption-top">
          <div className="caption-label">
            <span className="caption-signal" aria-hidden="true"><i /><i /><i /><i /></span>
            <span>{t.demo}</span>
            <span className="caption-time">{sample.time}</span>
          </div>
          <button type="button" onClick={togglePlayback}>
            {playing ? <Pause size={13} /> : <Play size={13} />}
            {playing ? t.pause : t.play}
          </button>
        </div>
        <div className="caption-lines" aria-live="polite" aria-atomic="true" style={{
          '--caption-size': `${fontSize}px`, '--caption-opacity': opacity / 100
        } as CSSProperties}>
          <div key={line}>
            {mode !== 'translation' && <p lang="en">{sample.en}</p>}
            {mode !== 'original' && <p lang="zh-CN">{sample.zh}</p>}
          </div>
        </div>
      </div>
      <fieldset className="caption-controls">
        <legend>{t.previewOptions}</legend>
        <label htmlFor="caption-size">{t.previewSize}<span aria-hidden="true">{fontSize} px</span></label>
        <input id="caption-size" type="range" min={16} max={34} value={fontSize} aria-valuetext={`${fontSize} px`}
          onChange={(event) => setAppearance({ ...appearance, fontSize: Number(event.target.value) })} />
        <label htmlFor="caption-opacity">{t.previewOpacity}<span aria-hidden="true">{opacity}%</span></label>
        <input id="caption-opacity" type="range" min={35} max={100} value={opacity} aria-valuetext={`${opacity}%`}
          onChange={(event) => setAppearance({ ...appearance, opacity: Number(event.target.value) })} />
        <label htmlFor="caption-mode">{t.previewMode}</label>
        <select id="caption-mode" value={mode}
          onChange={(event) => setAppearance({ ...appearance, mode: event.target.value as Settings['overlay']['mode'] })}>
          {previewModes.map((value) => <option key={value} value={value}>{t.previewModes[value]}</option>)}
        </select>
        <button className="caption-reset" type="button" onClick={() => setAppearance(previewDefaults)}>
          {t.previewReset}
        </button>
      </fieldset>
    </div>
  )
}

function Brand({ label }: { label: string }) {
  return (
    <a href="#top" className="brand" aria-label={label}>
      <img src={icon} alt="" width="32" height="32" />
      <span>AutoText</span>
    </a>
  )
}

function App() {
  const [locale, setLocale] = useState(initialLocale)
  const header = useRef<HTMLElement>(null)
  const t = pageCopy[locale]

  function changeLocale(next: Locale) {
    setLocale(next)
    const url = new URL(window.location.href)
    url.searchParams.set('lang', next)
    window.history.replaceState(window.history.state, '', url)
    try {
      window.localStorage.setItem(languageKey, next)
    } catch {
      // The URL also retains the language when storage is unavailable.
    }
  }

  useLayoutEffect(() => {
    const element = header.current
    if (!element) return

    const rootStyle = document.documentElement.style
    const measureHeader = () => rootStyle.setProperty('--site-header-height', `${element.getBoundingClientRect().height}px`)
    measureHeader()

    const observer = new ResizeObserver(measureHeader)
    observer.observe(element)
    return () => {
      observer.disconnect()
      rootStyle.removeProperty('--site-header-height')
    }
  }, [])

  useEffect(() => {
    document.documentElement.lang = t.htmlLang
    document.title = t.title
    document.querySelector('meta[name="description"]')?.setAttribute('content', t.description)
    document.querySelector('meta[property="og:title"]')?.setAttribute('content', t.title)
    document.querySelector('meta[property="og:description"]')?.setAttribute('content', t.description)
  }, [t])

  useEffect(() => {
    const initialSection = document.getElementById(window.location.hash.slice(1))
    initialSection?.scrollIntoView({ behavior: 'instant' })

    if (!('IntersectionObserver' in window)) return

    const observer = new IntersectionObserver((entries) => {
      for (const { isIntersecting, target } of entries) {
        if (!isIntersecting) continue
        target.setAttribute('data-in-view', '')
        observer.unobserve(target)
      }
    }, { threshold: 0.1 })

    document.querySelectorAll('[data-reveal]').forEach((element) => observer.observe(element))
    return () => observer.disconnect()
  }, [])

  return (
    <>
      <a href="#content" className="skip">{t.skip}</a>
      <header className="site-header" ref={header}>
        <div className="wrap nav">
          <Brand label={t.home} />
          <nav aria-label={t.navigation}>
            <a href="#features">{t.features}</a>
            <a href="#quick-start">{t.quickStart}</a>
            <a href="#preview">{t.preview}</a>
            <a href="#models">{t.models}</a>
            <a href="#install">{t.install}</a>
            <a href="#faq">{t.faq}</a>
          </nav>
          <div className="nav-actions">
            <div className="language" role="group" aria-label={t.language}>
              <button type="button" lang="zh-CN" aria-pressed={locale === 'zh'} onClick={() => changeLocale('zh')}>中文</button>
              <button type="button" lang="en" aria-label="English" aria-pressed={locale === 'en'} onClick={() => changeLocale('en')}>EN</button>
            </div>
            <a className="nav-repo" href={repo} aria-label={t.source}><Github size={19} /></a>
          </div>
        </div>
      </header>
      <main id="content">
        <section className="hero wrap" aria-labelledby="hero-title">
          <div className="hero-copy">
            <h1 id="hero-title">{t.headline[0]}{' '}<span>{t.headline[1]}</span></h1>
            <p>{t.intro}</p>
            <div className="hero-actions">
              <a href="#install" className="button primary">{t.install} <ArrowRight size={17} /></a>
              <a href="#preview" className="button secondary"><Captions size={17} aria-hidden="true" /> {t.preview}</a>
            </div>
            <div className="platforms"><Monitor size={15} aria-hidden="true" /> macOS 14.2+ · Windows · Linux</div>
          </div>
          <div className="hero-visual">
            <figure className="product">
              <a href={screenshot} target="_blank" rel="noreferrer">
                <img src={screenshot} alt={t.screenshotAlt} width="1280" height="857" fetchPriority="high" />
              </a>
              <figcaption>
                <span>{t.screenshot}</span>
                <a href={screenshot} target="_blank" rel="noreferrer">{t.viewScreenshot} <ArrowUpRight size={13} /></a>
              </figcaption>
            </figure>
          </div>
        </section>
        <section className="section wrap" id="features" aria-labelledby="features-title">
          <div data-reveal>
            <h2 id="features-title">{t.featuresHeading}</h2>
            <div className="features-grid">
              {t.featuresList.map(({ title, detail }, index) => {
                const Icon = featureIcons[index]
                return (
                  <article className="feature" key={index}>
                    <Icon size={23} strokeWidth={1.65} aria-hidden="true" />
                    <div>
                      <h3>{title}</h3>
                      <p>{detail}</p>
                    </div>
                  </article>
                )
              })}
            </div>
          </div>
        </section>
        <section className="section wrap quick-start" id="quick-start" aria-labelledby="quick-start-title">
          <div data-reveal>
            <h2 id="quick-start-title">{t.quickStartHeading}</h2>
            <ol className="quick-start-steps">
              {t.quickStartSteps.map(({ title, detail }, index) => (
                <li key={index}>
                  <h3>{title}</h3>
                  <p>{detail}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>
        <section className="section wrap preview-section" id="preview" aria-labelledby="preview-title">
          <div data-reveal>
            <h2 id="preview-title">{t.previewHeading}</h2>
            <CaptionDemo locale={locale} />
          </div>
        </section>
        <section className="model-section" id="models" aria-labelledby="models-title">
          <div className="section wrap split" data-reveal>
            <div className="section-head">
              <h2 id="models-title">{t.modelHeading}</h2>
              <p>{t.modelIntro}</p>
              <p className="model-note">{t.modelNote}</p>
            </div>
            <dl className="models">
              {modelIds.map((id) => {
                const { name, size } = modelLabels[id]
                return (
                  <div className="model" key={id}>
                    <dt>{name}</dt>
                    <dd>{t.modelLanguages[id]}</dd>
                    <dd className="model-size">{locale === 'zh' ? size : size.replace('约 ', '~')}</dd>
                  </div>
                )
              })}
            </dl>
          </div>
        </section>
        <section className="section wrap split" id="install" aria-labelledby="install-title">
          <div className="section-head" data-reveal>
            <h2 id="install-title">{t.installHeading}</h2>
            <p>{t.installIntro}</p>
            <a className="text-link" href={`${repo}#开发与发布`}>{t.packaging} <ArrowUpRight size={16} /></a>
          </div>
          <InstallCommands locale={locale} />
        </section>
        <section className="section wrap split faq" id="faq" aria-labelledby="faq-title">
          <h2 id="faq-title" data-reveal>{t.faqHeading}</h2>
          <div className="faq-items">
            {t.faqItems.map(({ question, answer }, index) => (
              <details key={index}>
                <summary>{question}<Plus size={17} aria-hidden="true" /></summary>
                <p>{answer}</p>
              </details>
            ))}
          </div>
        </section>
      </main>
      <footer className="site-footer">
        <div className="wrap footer">
          <Brand label={t.home} />
          <span className="version">v{version}</span>
          <a href={repo} aria-label={t.source}><Github size={17} /> GitHub <ArrowUpRight size={13} /></a>
        </div>
      </footer>
    </>
  )
}

createRoot(document.getElementById('root')!).render(<App />)
