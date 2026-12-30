# AutoText

AutoText 将电脑播放的声音或选中的输入设备转成实时字幕。字幕可以双语置顶，也可以保存会议录音，或把已有的音频文件转成文字稿。语音识别在设备上运行，模型下载后即可离线转写。

[开始使用](#开始使用) · [会议与转写库](#会议与转写库) · [模型与翻译](#模型与翻译) · [系统与权限](#系统与权限) · [开发与发布](#开发与发布)

## 开始使用

有桌面安装包时，安装后打开 AutoText。macOS 的 ZIP 需先解压。需要从源码构建时，见[开发与发布](#开发与发布)。

1. 在「语音识别」选择识别语言和音频来源。音频来源与输入设备通过「保存设置」应用。
2. 等待模型状态变为「模型已就绪」。如果显示「模型待下载」，点击「下载模型」。
3. 在「实时字幕」点击「开始转写」。要把字幕显示在其他应用上方，点击「显示桌面字幕」。

在「桌面字幕」可调整双语、仅原文或仅译文的显示方式，以及位置、字号、不透明度和鼠标穿透。关闭主窗口后，托盘可用时转写会继续。

| 操作 | macOS | Windows / Linux |
| --- | --- | --- |
| 开始或停止转写 | `⌘⇧R` | `Ctrl+Shift+R` |
| 显示或隐藏桌面字幕 | `⌘⇧U` | `Ctrl+Shift+U` |

## 会议与转写库

- **普通转写**。在「实时字幕」可以导出当前字幕为 TXT 或 SRT，也可以通过字幕记录菜单手动保存到转写库。
- **会议转写**。点击「会议转写」，按当前选中的音源录制 16 kHz 单声道 PCM WAV。停止后，录音、原文和已生成的译文会自动保存到本地转写库。
- **音频文件**。在「音频文件」选择或拖入录音，转写使用当前的识别模型和语言。常见格式包括 WAV、MP3、M4A、AAC、FLAC、OGG 和 Opus，实际可读性取决于编码。每次处理一个文件，上限为 150 MB、60 分钟。已完成的段落可以复制、导出 TXT 或保存到转写库。入库内容为文字稿。
- **查找与编辑**。在「转写库」可搜索标题、原文或译文，修改标题或单段字幕，播放会议录音，导出 TXT 或 SRT。移入系统废纸篓时，文字稿与关联录音会一起移动。

### 本地数据

转写库保存在应用数据目录的 `transcripts` 下。每条记录有自己的目录，包含 `transcript.json`。会议模式成功录制时还包含 `recording.wav`。只有主动点击「会议转写」才保存 WAV。

## 模型与翻译

### 语音识别

| 模型 | 语言与用途 | 首次下载量 |
| --- | --- | --- |
| TinyASR | 多语种，按语言加载权重，包括粤语和普通话繁体输出选项 | 约 33–43 MB |
| FunASR Paraformer | 普通话与英语 | 约 82 MB |
| Whisper Tiny | 多语种，支持自动检测语言 | 约 104 MB |

切换语言时，AutoText 按 Whisper → FunASR → TinyASR 的顺序选择支持该语言的模型。也可以手动选择兼容模型。权重经校验后缓存于应用数据目录的 `models` 中，后续启动时会加载当前已缓存的模型。首次下载需要访问 Hugging Face，TinyASR 运行时还需要访问 GitHub。下载中断时会自动重试，服务器支持时会续传。

FunASR Paraformer 使用 CT-Transformer 为中英文定稿恢复标点。包含标点模型的安装包可直接使用。其他构建会在首次使用时后台下载约 76 MB 的额外权重，准备期间按停顿断句。文字稿复制和导出会保留已整理的标点与段落。[标点模型文档](https://k2-fsa.github.io/sherpa/onnx/punctuation/pretrained_models.html)

识别在本地工作线程运行，Whisper 与 Paraformer 使用 sherpa-onnx WebAssembly，TinyASR 使用自己的 WebAssembly 运行时。[sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx) · [TinyASR](https://github.com/dkaraush/tinyasr/tree/39021c5372df3d311c9968583c60331e03ab097b)

### 字幕翻译

在「翻译服务」选择引擎和目标语言，测试后开启「自动翻译」并保存。译文会附在实时字幕定稿上。

| 引擎 | 配置 |
| --- | --- |
| macOS 本地翻译 | 需要 macOS 26 或更新版本。点击「安装语言包」，在系统设置中下载原文和目标语言，返回 AutoText 测试。语言包齐备后可离线翻译。 |
| LibreTranslate | 填写自托管实例的 `/translate` 地址，按实例要求填写 API 密钥。 |
| OpenAI 兼容 | 填写 `/v1/chat/completions` 地址和模型名。使用 Ollama 时，先下载模型并启动 Ollama。 |
| DeepL | 填写 API Free 或 Pro 的 `/v2/translate` 地址和对应的 API 密钥。 |

「翻译术语表」可按原文语言和目标语言为专名设置固定译法。自动检测时，可选「任意识别语言」匹配术语。翻译引擎未能保留术语标记时，AutoText 会回退到普通翻译。

使用 macOS 本地翻译时，字幕文本在设备上处理。使用其他引擎时，待翻译文本会发送至配置的服务。系统密钥库只在保存或使用已保存的 API 密钥时访问。[Apple 语言包安装说明](https://support.apple.com/guide/mac-help/mchldd8b3c15/mac)

## 系统与权限

| 系统 | 声音采集 |
| --- | --- |
| macOS 14.2+ | 支持系统音频与输入设备。按系统提示授权「屏幕与系统音频录制」或麦克风，并在系统选择器中选择可共享声音的来源。 |
| Windows | 使用系统音频回环或所选输入设备。 |
| Linux | 使用输入设备。采集系统声音时可选择 PipeWire 或 PulseAudio 的监听设备。 |

采集失败时，可从错误提示或「语音识别」打开对应的系统录音设置。macOS 开发模式下，系统可能要求为启动 Electron 的终端或 IDE 授权。导入已有音频文件需要所选文件的读权限。[Electron 音频采集文档](https://www.electronjs.org/docs/latest/api/desktop-capturer)

## 开发与发布

### 本地开发

需要 Node.js 22.12+。构建 macOS 本地翻译助手需安装带 macOS 26 或更新 SDK 的 Xcode。

```sh
npm ci
npm run dev
```

| 命令 | 用途 |
| --- | --- |
| `npm run preview:web` | 在浏览器预览界面、设置和示例字幕。实际采集、转写、翻译和托盘功能在桌面应用中运行。 |
| `npm run typecheck` | 检查 TypeScript 类型。 |
| `npm run build` | 生成应用代码到 `out/`。 |
| `npm run package` | 在 `dist/` 生成可直接运行的目录包。 |
| `npm run dist` | 在 `dist/` 生成当前平台的分发包。 |

技术栈为 Electron、TypeScript 和 React。`src/main/` 负责识别工作线程、翻译和本地存储，`src/renderer/` 负责主界面与字幕窗口，`src/preload.ts` 定义两者之间的接口。macOS 翻译助手位于 `native/apple-translation/`。

### 项目主页

主页源码位于 [`site/`](site/)。运行 `npm run site:dev` 启动开发服务器。运行 `npm run site:build` 生成 `site/dist/`，再运行 `npm run site:preview` 预览构建结果。GitHub Pages 采用 Actions 工作流部署，仓库首次发布时需在 Pages 设置中选择 GitHub Actions。[仓库的 Pages 设置](https://github.com/89171/AudioAuto/settings/pages)

### 分发与应用内更新

分发包按平台和架构构建。macOS 生成 DMG 与更新用 ZIP，Windows 生成 NSIS 安装包，Linux 生成 AppImage。

1. 更新 `package.json` 版本并同步锁文件，例如运行 `npm version patch --no-git-tag-version`。macOS 正式发布使用同一个 Developer ID Application 身份签名，并配置公证凭据。Windows 正式发布也需要签名。
2. 为当前平台及架构设置稳定的 HTTPS 更新目录，在发布机上执行 `npm run release`。

   ```sh
   AUTOTEXT_UPDATE_URL=https://updates.example.org/autotext/mac-arm64/ npm run release
   ```

   Windows PowerShell 可先设置 `$env:AUTOTEXT_UPDATE_URL = "https://updates.example.org/autotext/windows-x64/"`，再执行同一命令。
3. 把安装包、更新包和 `*.blockmap` 上传到更新目录，最后上传对应的 `latest*.yml`。保留产物文件名和上一版本的更新文件，以支持差量更新。
4. 从前一个正式签名版本的「关于与更新」检查、下载并重启，验证实际升级流程。Linux 应在 AppImage 中验证。[electron-builder 自动更新文档](https://www.electron.build/v26/docs/features/auto-update/)

本地构建包使用 `npm run package` 或 `npm run dist` 生成。应用内更新由带 HTTPS 更新源的正式构建启用。
