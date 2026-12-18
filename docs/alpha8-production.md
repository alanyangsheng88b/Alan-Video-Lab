# Alpha 8 production workflow

## 1. Browser editor
Open the feature preview, expand 科普电影工厂, choose 应用大A 4:3 / 60 fps 规格. Local science templates work without keys. The 真实 AI 生成完整影片 button uses the explicitly configured local provider, validates every scene and compiles separate actor, subtitle, science and camera channels. Review technical content before publication.

## 2. Trusted Mac local service
Install Node 22 and dependencies. Set environment variables in the local terminal (never public repo or browser):
```sh
export AI_PROVIDER=openai
export AI_MODEL=YOUR_AUTHORIZED_MODEL
export AI_API_KEY=YOUR_LOCAL_KEY
export MINIMAX_API_KEY=YOUR_LOCAL_MINIMAX_KEY
export MINIMAX_VOICE_ID=YOUR_AUTHORIZED_CUSTOM_VOICE_ID
export MINIMAX_REGION=cn  # explicitly choose cn or global; never try both with one credential
export ALLOWED_ORIGINS=https://feature-video-lab-v1-3-physi.alan-video-lab.pages.dev
npm run ai:local
```
Private read-only check: run `node server/probe-minimax-voice.mjs` locally or send an empty JSON object to `POST /voice/status` on the local bridge. This sends only a list request and checks the exact configured ID locally. `listed` is not a paid synthesis test, and `not_listed` is not proof of deletion: an unused clone can be absent. Never upload or clone on a miss. The broker does not disclose the list or ID. Keep credentials in trusted process configuration, not project files or browser code.

The server defaults to **no MiniMax spending** even with credentials. After explicit owner budget approval only, launch it with the process-scoped setting `ALAN_MINIMAX_ALLOW_PAID=1`. Each browser `POST /voice` request also requires `confirmPaid:true` for the reviewed text. Never use that route to test a key or a connection. Choosing MiniMax for the batch CLI requires the same server-side opt-in; every caption may incur a charge. Don't auto-retry a timeout. See [CN voice inventory](https://platform.minimax.cn/docs/api-reference/voice-management-get), [global voice inventory](https://platform.minimax.io/docs/api-reference/voice-management-get) and [activation / audition billing](https://platform.minimax.cn/docs/api-reference/voice-cloning-clone).

For local-only LLM, set AI_PROVIDER=ollama with a locally installed model; the local bridge permits only explicit allowlisted browser origins. The service does not auto-enroll or clone voices. The user must own or have permission to use the voice ID. Real cloud calls may cost money. Chrome/Safari can block public HTTPS to local HTTP; if so open npm run dev on localhost instead.

## 一句话离线成片（Alpha 14）

Alpha 15 可选用[本机神经网络普通话旁白](alpha15-offline-voices.md)。未配置时仍使用 eSpeak NG。

这是本地命令行工具，不是网页编码器。先在仓库根目录安装依赖（Node 22、FFmpeg 和 ffprobe、eSpeak NG、中文字体），安装 Playwright Chromium 并构建一次：

```sh
npm install
npx playwright install chromium
npm run build
```

准备好后，使用一个新的输出目录：

```sh
npm run film:produce -- ./gan-film "用八秒讲清氮化镓的工作原理" --render
```

- 打开 `gan-film/science60.mp4`。默认横屏 1920×1080、30 fps、H.264 视频和 48 kHz AAC 普通话音轨。`science60` 是兼容旧工具的文件名前缀，不表示实际时长。
- 继续剪辑：在工作台导入 `science60.json`（场景、讲解员分镜、字幕、表情关键帧），将 `science60-narration.wav` 放到解说轨 0 秒处。JSON 不内嵌录音。`science60.srt` 可单独使用。
- 选择 `--render=720` 可降低试渲染成本。需要 60 fps 时，在命令前加 `ALAN_FPS=60`。支持 `ALAN_RATIO=16:9`、`9:16`、`4:3`、`1:1`。时长按 `ALAN_DURATION`、提示词里的时长、60 秒依次选取，仅接受 6 至 60 的整数秒。部分主题需要更多时间以放下完整字幕。
- 想用改过的台词重新合成，导出**只有场景和文字**的工程，在新目录执行 `ALAN_PROJECT_PATH=./edited.json npm run film:produce -- ./take-2 --render`。时长、画幅和帧率以工程为准。请勿同时传入新的提示词。已有录音应另用 `npm run render:local -- project.json voiced.mp4 1080 mp4 --narration voice.wav`，不要再次合成。
- 提示词最多 240 字符，沿用工作台的本地主题模板（GaN、SiC、MOSFET、ADC、运放、PCB），不是开放式大模型写稿。eSpeak NG 是离线测试音色，不是真人或大A定制音色；按字幕段落拟合音频，口型使用能量包络和拼音估算，并非逐音素强制对齐。科学内容发布前请复核。
- `--render` 只接受离线语音；如配置过其他语音服务，请先设置 `ALAN_VOICE_PROVIDER=offline`。该模式不调用付费服务，不上传工程，不覆盖同名成品或素材。渲染失败后，已生成的 JSON、SRT 和 WAV 会保留。修复环境后可另用上面的 `render:local` 命令重新编码。
- 不传 `--render` 保留原有批量素材流程与语音服务配置，不生成 MP4。回归命令：`node --test tests/science-voice.integration.mjs`。

## 3. Batch narration and export
Install ffmpeg/ffprobe (Mac: brew install ffmpeg espeak-ng). Offline mode requires espeak-ng. MiniMax mode requires the two voice credentials and explicit opt-in; no silent offline fallback.
```sh
# Billable example only after explicit approval of the full script and budget:
ALAN_MINIMAX_ALLOW_PAID=1 ALAN_VOICE_PROVIDER=minimax ALAN_RATIO=4:3 ALAN_FPS=60 npm run film:produce -- science-output "制作60秒 GaN 科普"
# Or set ALAN_PROJECT_PATH=/absolute/path/to/AI-exported-project.json
npm run render:local -- science-output/science60.json science-output/silent.mp4 1080 mp4
ffmpeg -i science-output/silent.mp4 -i science-output/science60-narration.wav -map 0:v -map 1:a -c:v copy -c:a aac -b:a 160k -t 60 science-output/final.mp4
```
The local visual renderer accepts 30/60 fps and 4:3. The browser can import the WAV as a separate narration track. Batch mode time-fits each segment to its subtitle interval; the single-caption browser action preserves full generated audio and warns if it exceeds the subtitle duration.

## 4. Facial V4
The original 9796-vertex ALAN mesh gets 7 calibrated surface morph targets at runtime; the existing blink mesh is supported when imported. The mouth was painted onto a closed/fused surface: these are actual localized vertex deformations but do not create separated lips, teeth or an oral cavity. Chinese pinyin provides approximate viseme timing; real audio RMS gates amplitude. Import an ordered word/character timing JSON array relative to the selected actor clip: [{"text":"大家","start":0.1,"end":0.6}]. This is not forced phoneme alignment. The original and optional Lite assets remain intact.
