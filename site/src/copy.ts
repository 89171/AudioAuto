import type { ModelId } from '../../src/shared/models'
import type { Settings } from '../../src/shared/config'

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
  quickStart: string
  preview: string
  models: string
  install: string
  faq: string
  source: string
  headline: [string, string]
  intro: string
  screenshot: string
  screenshotAlt: string
  viewScreenshot: string
  demo: string
  play: string
  pause: string
  previewHeading: string
  previewOptions: string
  previewSize: string
  previewOpacity: string
  previewMode: string
  previewModes: Record<Settings['overlay']['mode'], string>
  previewReset: string
  featuresHeading: string
  featuresList: { title: string; detail: string }[]
  quickStartHeading: string
  quickStartSteps: { title: string; detail: string }[]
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
  faqHeading: string
  faqItems: { question: string; answer: string }[]
}

export const pageCopy: Record<Locale, PageCopy> = {
  zh: {
    htmlLang: 'zh-CN',
    title: 'AutoText · 桌面实时字幕与录音转写',
    description: '在本机为电脑声音生成实时字幕，把录音转成可编辑的文字稿。',
    skip: '跳到主要内容', home: 'AutoText 首页', navigation: '网站导航', language: '页面语言',
    features: '功能', quickStart: '上手', preview: '字幕预览', models: '模型', install: '安装', faq: '常见问题', source: 'GitHub 源码',
    headline: ['桌面实时字幕', '录音转文字'],
    intro: '给会议和视频加上双语字幕，或导入录音生成文字稿。语音识别在电脑上运行。',
    screenshot: 'AutoText 实时字幕界面',
    screenshotAlt: 'AutoText 实时字幕工作台，左侧是音频采集和字幕记录，右侧是桌面字幕预览。',
    viewScreenshot: '查看大图', demo: '双语字幕示例', play: '播放示例', pause: '暂停',
    previewHeading: '试试桌面字幕', previewOptions: '字幕样式', previewSize: '字号', previewOpacity: '背景不透明度', previewMode: '字幕内容',
    previewModes: { both: '双语字幕', original: '仅原文', translation: '仅译文' }, previewReset: '恢复默认',
    featuresHeading: '转写、翻译与导出',
    featuresList: [
      { title: '系统音频', detail: '为会议、浏览器和播放器生成字幕，也可选择麦克风。Linux 可通过 PipeWire 或 PulseAudio 的监听设备采集。' },
      { title: '双语置顶字幕', detail: '在其他窗口上方显示原文和译文。可调字号、透明度和鼠标穿透，支持 LibreTranslate、DeepL 和 OpenAI 兼容服务。' },
      { title: '会议录音', detail: '开启会议转写后，音频和定稿字幕会在结束时存入转写库。可以在文字稿旁播放 WAV 录音。' },
      { title: '音频文件与文字稿', detail: '拖入 WAV、MP3 等音频文件开始转写。在转写库搜索和修改字幕，再导出为 TXT 或 SRT。' }
    ],
    quickStartHeading: '三步开启实时字幕',
    quickStartSteps: [
      { title: '选音源和识别语言', detail: '打开「语音识别」，选择系统音频或输入设备，再选识别语言并保存设置。' },
      { title: '准备识别模型', detail: '如果显示「模型待下载」，点击「下载模型」，等状态变为「模型已就绪」。' },
      { title: '开始转写并显示字幕', detail: '在「实时字幕」点击「开始转写」，然后点击「显示桌面字幕」。双语字幕可在「翻译服务」开启自动翻译。' }
    ],
    modelHeading: '本地识别模型',
    modelIntro: '根据识别语言选择兼容模型。首次下载权重后，转写可离线运行。',
    modelLanguages: { 'tiny-zh': '多语种，按语言下载', 'paraformer-zh': '普通话和英语', 'whisper-tiny': '多语种，支持自动检测' },
    modelNote: 'macOS 26 及更新版本也可使用系统语言包离线翻译。',
    installHeading: '从源码运行',
    installIntro: '需要 Node.js 22.12 或更新版本。',
    packaging: '构建与打包说明', commands: '终端命令', copy: '复制', copied: '已复制', copyError: '请选中命令手动复制。',
    faqHeading: '常见问题',
    faqItems: [
      { question: '采集系统音频需要什么权限？', answer: '在 macOS 14.2 及更新版本上，按系统提示授权屏幕与系统音频录制，再选择共享声音的来源。用麦克风时按提示授予麦克风权限。采集失败时，可从 AutoText 的错误提示或「语音识别」打开系统设置。Windows 使用系统音频回环。Linux 可选 PipeWire 或 PulseAudio 的监听设备。' },
      { question: '模型下载失败怎么办？', answer: '检查能否访问 Hugging Face。TinyASR 首次准备时还需要访问 GitHub。恢复网络后，在「语音识别」点击「重试」。服务端支持时，下载会从中断处继续。' },
      { question: '可以离线转写吗？', answer: '可以。所选语言的模型下载并加载后，实时语音识别和本地音频文件转写都在设备上运行。每个需要单独下载的模型或语言首次使用时要联网。' },
      { question: '音频和字幕会发送到哪里？', answer: '语音识别在本机完成，音频保留在设备上。使用 macOS 本地翻译时，字幕文本也在本机处理。使用 DeepL、LibreTranslate 或 OpenAI 兼容服务时，待翻译文本会发送到你设置的服务地址。' }
    ]
  },
  en: {
    htmlLang: 'en',
    title: 'AutoText · Live captions and audio transcription',
    description: 'Get live captions for desktop audio and turn recordings into editable transcripts, on your computer.',
    skip: 'Skip to content', home: 'AutoText home', navigation: 'Site navigation', language: 'Page language',
    features: 'Features', quickStart: 'Quick start', preview: 'Caption preview', models: 'Models', install: 'Install', faq: 'FAQ', source: 'View source on GitHub',
    headline: ['Live captions', 'on your desktop'],
    intro: 'Add bilingual captions to meetings and videos, or turn an audio file into a transcript. Speech recognition runs on your computer.',
    screenshot: 'AutoText live captions (Chinese interface)',
    screenshotAlt: 'The AutoText workspace shows audio capture and caption history on the left, and a floating caption preview on the right.',
    viewScreenshot: 'Enlarge', demo: 'Bilingual caption sample', play: 'Play sample', pause: 'Pause',
    previewHeading: 'Try the floating captions', previewOptions: 'Caption style', previewSize: 'Font size', previewOpacity: 'Background opacity', previewMode: 'Caption content',
    previewModes: { both: 'Bilingual', original: 'Original only', translation: 'Translation only' }, previewReset: 'Reset to defaults',
    featuresHeading: 'From audio to transcript',
    featuresList: [
      { title: 'System audio', detail: 'Caption meetings, browser tabs and media players, or use your microphone. On Linux, capture desktop audio through a PipeWire or PulseAudio monitor.' },
      { title: 'Bilingual captions', detail: 'Keep original and translated captions above other windows. Adjust size, opacity and click-through, and use LibreTranslate, DeepL or an OpenAI-compatible service.' },
      { title: 'Meeting recordings', detail: 'Start a meeting session to save its audio and final captions when you stop. Play the WAV recording alongside the transcript.' },
      { title: 'Audio files and transcripts', detail: 'Drop in a WAV, MP3 or other audio file to transcribe it. Search and edit saved captions, then export them as TXT or SRT.' }
    ],
    quickStartHeading: 'Start captioning in three steps',
    quickStartSteps: [
      { title: 'Choose audio and language', detail: 'Open Speech Recognition. Choose system audio or an input device, select the recognition language, then save your settings.' },
      { title: 'Prepare the speech model', detail: 'If the model is missing, click Download Model and wait until AutoText reports that it is ready.' },
      { title: 'Start and show captions', detail: 'In Live Captions, start transcription and select Show Desktop Captions. Enable automatic translation in Translation Services for bilingual captions.' }
    ],
    modelHeading: 'On-device speech models',
    modelIntro: 'Choose a model that supports your language. After the first download, transcription works offline.',
    modelLanguages: { 'tiny-zh': 'Multilingual, per-language download', 'paraformer-zh': 'Mandarin and English', 'whisper-tiny': 'Multilingual with language detection' },
    modelNote: 'On macOS 26 and later, installed system language packs also support offline translation.',
    installHeading: 'Run from source',
    installIntro: 'Requires Node.js 22.12 or later.',
    packaging: 'Build and packaging guide (Chinese)', commands: 'Terminal commands', copy: 'Copy', copied: 'Copied', copyError: 'Select and copy the commands manually.',
    faqHeading: 'Frequently asked questions',
    faqItems: [
      { question: 'What permissions are needed for system audio?', answer: 'On macOS 14.2 and later, grant screen and system audio recording access when prompted, then choose a source to share. For microphone input, grant microphone access when prompted. If capture fails, open system settings from the error message or Speech Recognition. Windows uses system audio loopback. On Linux, choose a PipeWire or PulseAudio monitor device.' },
      { question: 'What if a model fails to download?', answer: 'Check that you can reach Hugging Face. TinyASR also needs GitHub during its initial setup. Once connected, select Retry in Speech Recognition. Downloads resume from where they stopped when the server supports it.' },
      { question: 'Does transcription work offline?', answer: 'Yes. Once your model is downloaded and loaded, live speech and local audio files are transcribed on your computer. New models or languages with separate weights need a connection for the initial download.' },
      { question: 'Where do audio and caption text go?', answer: 'Speech recognition processes audio on your computer. With automatic translation enabled, the macOS translation engine also processes text locally. If you use DeepL, LibreTranslate or an OpenAI-compatible service, the text to translate is sent to the endpoint you configure.' }
    ]
  }
}

export const captionSamples = [
  { time: '00:00', en: 'Let’s start with a quick look at the agenda.', zh: '我们先快速过一下今天的议程。' },
  { time: '00:03', en: 'We have two updates to share before the discussion.', zh: '讨论开始前，我们先同步两项进展。' },
  { time: '00:06', en: 'I’ll hand it over to the design team in a moment.', zh: '稍后我会把时间交给设计团队。' }
]
