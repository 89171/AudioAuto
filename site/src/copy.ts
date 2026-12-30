import type { ModelId } from '../../src/shared/models'

export type Locale = 'zh' | 'en'

type PageCopy = {
  htmlLang: string
  title: string
  description: string
  skip: string
  home: string
  navigation: string
  language: string
  features: string
  models: string
  install: string
  source: string
  headline: [string, string]
  intro: string
  screenshot: string
  screenshotAlt: string
  viewScreenshot: string
  demo: string
  play: string
  pause: string
  featuresHeading: string
  featuresList: { title: string; detail: string }[]
  modelHeading: string
  modelIntro: string
  modelLanguages: Record<ModelId, string>
  modelNote: string
  installHeading: string
  installIntro: string
  packaging: string
  commands: string
  copy: string
  copied: string
  copyError: string
}

export const pageCopy: Record<Locale, PageCopy> = {
  zh: {
    htmlLang: 'zh-CN',
    title: 'AutoText · 桌面实时字幕与录音转写',
    description: '在本机为电脑声音生成实时字幕，把录音转成可编辑的文字稿。',
    skip: '跳到主要内容', home: 'AutoText 首页', navigation: '网站导航', language: '页面语言',
    features: '功能', models: '模型', install: '安装', source: 'GitHub 源码',
    headline: ['桌面实时字幕', '录音转文字'],
    intro: '给会议和视频加上双语字幕，或导入录音生成文字稿。语音识别在电脑上运行。',
    screenshot: 'AutoText 实时字幕界面',
    screenshotAlt: 'AutoText 实时字幕工作台，左侧是音频采集和字幕记录，右侧是桌面字幕预览。',
    viewScreenshot: '查看大图', demo: '双语字幕示例', play: '播放示例', pause: '暂停',
    featuresHeading: '转写、翻译与导出',
    featuresList: [
      { title: '系统音频', detail: '为会议、浏览器和播放器生成字幕，也可选择麦克风。Linux 可通过 PipeWire 或 PulseAudio 的监听设备采集。' },
      { title: '双语置顶字幕', detail: '在其他窗口上方显示原文和译文。可调字号、透明度和鼠标穿透，支持 LibreTranslate、DeepL 和 OpenAI 兼容服务。' },
      { title: '会议录音', detail: '开启会议转写后，音频和定稿字幕会在结束时存入转写库。可以在文字稿旁播放 WAV 录音。' },
      { title: '音频文件与文字稿', detail: '拖入 WAV、MP3 等音频文件开始转写。在转写库搜索和修改字幕，再导出为 TXT 或 SRT。' }
    ],
    modelHeading: '本地识别模型',
    modelIntro: '根据识别语言选择兼容模型。首次下载权重后，转写可离线运行。',
    modelLanguages: { 'tiny-zh': '多语种，按语言下载', 'paraformer-zh': '普通话和英语', 'whisper-tiny': '多语种，支持自动检测' },
    modelNote: 'macOS 26 及更新版本也可使用系统语言包离线翻译。',
    installHeading: '从源码运行',
    installIntro: '需要 Node.js 22.12 或更新版本。',
    packaging: '构建与打包说明', commands: '终端命令', copy: '复制', copied: '已复制', copyError: '请选中命令手动复制。'
  },
  en: {
    htmlLang: 'en',
    title: 'AutoText · Live captions and audio transcription',
    description: 'Get live captions for desktop audio and turn recordings into editable transcripts, on your computer.',
    skip: 'Skip to content', home: 'AutoText home', navigation: 'Site navigation', language: 'Page language',
    features: 'Features', models: 'Models', install: 'Install', source: 'View source on GitHub',
    headline: ['Live captions', 'on your desktop'],
    intro: 'Add bilingual captions to meetings and videos, or turn an audio file into a transcript. Speech recognition runs on your computer.',
    screenshot: 'AutoText live captions (Chinese interface)',
    screenshotAlt: 'The AutoText workspace shows audio capture and caption history on the left, and a floating caption preview on the right.',
    viewScreenshot: 'Enlarge', demo: 'Bilingual caption sample', play: 'Play sample', pause: 'Pause',
    featuresHeading: 'From audio to transcript',
    featuresList: [
      { title: 'System audio', detail: 'Caption meetings, browser tabs and media players, or use your microphone. On Linux, capture desktop audio through a PipeWire or PulseAudio monitor.' },
      { title: 'Bilingual captions', detail: 'Keep original and translated captions above other windows. Adjust size, opacity and click-through, and use LibreTranslate, DeepL or an OpenAI-compatible service.' },
      { title: 'Meeting recordings', detail: 'Start a meeting session to save its audio and final captions when you stop. Play the WAV recording alongside the transcript.' },
      { title: 'Audio files and transcripts', detail: 'Drop in a WAV, MP3 or other audio file to transcribe it. Search and edit saved captions, then export them as TXT or SRT.' }
    ],
    modelHeading: 'On-device speech models',
    modelIntro: 'Choose a model that supports your language. After the first download, transcription works offline.',
    modelLanguages: { 'tiny-zh': 'Multilingual, per-language download', 'paraformer-zh': 'Mandarin and English', 'whisper-tiny': 'Multilingual with language detection' },
    modelNote: 'On macOS 26 and later, installed system language packs also support offline translation.',
    installHeading: 'Run from source',
    installIntro: 'Requires Node.js 22.12 or later.',
    packaging: 'Build and packaging guide (Chinese)', commands: 'Terminal commands', copy: 'Copy', copied: 'Copied', copyError: 'Select and copy the commands manually.'
  }
}

export const captionSamples = [
  { time: '00:00', en: 'Let’s start with a quick look at the agenda.', zh: '我们先快速过一下今天的议程。' },
  { time: '00:03', en: 'We have two updates to share before the discussion.', zh: '讨论开始前，我们先同步两项进展。' },
  { time: '00:06', en: 'I’ll hand it over to the design team in a moment.', zh: '稍后我会把时间交给设计团队。' }
]
