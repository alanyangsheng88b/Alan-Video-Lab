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
export MINIMAX_REGION=cn  # omit for international endpoint
export ALLOWED_ORIGINS=https://feature-video-lab-v1-3-physi.alan-video-lab.pages.dev
npm run ai:local
```
For local-only LLM, set AI_PROVIDER=ollama with a locally installed model; the local bridge permits only explicit allowlisted browser origins. The service does not auto-enroll or clone voices. The user must own or have permission to use the voice ID. Real cloud calls may cost money. Chrome/Safari can block public HTTPS to local HTTP; if so open npm run dev on localhost instead.

## 3. Batch narration and export
Install ffmpeg/ffprobe (Mac: brew install ffmpeg espeak-ng). Offline mode requires espeak-ng. MiniMax mode requires the two voice credentials and explicit opt-in; no silent offline fallback.
```sh
ALAN_VOICE_PROVIDER=minimax ALAN_RATIO=4:3 ALAN_FPS=60 npm run film:produce -- science-output "制作60秒 GaN 科普"
# Or set ALAN_PROJECT_PATH=/absolute/path/to/AI-exported-project.json
npm run render:local -- science-output/science60.json science-output/silent.mp4 1080 mp4
ffmpeg -i science-output/silent.mp4 -i science-output/science60-narration.wav -map 0:v -map 1:a -c:v copy -c:a aac -b:a 160k -t 60 science-output/final.mp4
```
The local visual renderer accepts 30/60 fps and 4:3. The browser can import the WAV as a separate narration track. Batch mode time-fits each segment to its subtitle interval; the single-caption browser action preserves full generated audio and warns if it exceeds the subtitle duration.

## 4. Facial V4
The original 9796-vertex ALAN mesh gets 7 calibrated surface morph targets at runtime; the existing blink mesh is supported when imported. The mouth was painted onto a closed/fused surface: these are actual localized vertex deformations but do not create separated lips, teeth or an oral cavity. Chinese pinyin provides approximate viseme timing; real audio RMS gates amplitude. Import an ordered word/character timing JSON array relative to the selected actor clip: [{"text":"大家","start":0.1,"end":0.6}]. This is not forced phoneme alignment. The original and optional Lite assets remain intact.
