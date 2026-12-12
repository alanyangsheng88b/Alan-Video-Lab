## 1. Reproduce and implement

- [x] 1.1 Reproduce `afca538`: the original `npm run film:produce -- <dir> "用6秒说明氮化镓的原理" --render` with `ALAN_DURATION=6` exited successfully with JSON/SRT/WAV/README but no MP4.
- [x] 1.2 Update `server/produce-science-film.mjs` to reuse guided timing, offline speech and the local renderer. Document usage and editing in `docs/alpha8-production.md`.
- [x] 1.3 Add `tests/science-voice.integration.mjs` and a parallel job in `.github/workflows/ci.yml`; preserve all existing gates.

## 2. Verification

- [x] 2.1 `npm run typecheck`, `npm run build`, and `node --import tsx --test tests/core.test.ts tests/scene-ir.test.mjs tests/alan-asset.test.mjs` (93/93).
- [x] 2.2 `node --test tests/science-voice.integration.mjs` (4/4): 6 s GaN, 1280×720 H.264/30, 180 frames, 48 kHz AAC. Decoded cue correlations with the source WAV at zero lag: 0.999789 and 0.999932. Both 100 ms tail RMS values were zero.
- [x] 2.3 Actual `npm run film:produce -- ./gan-film "用八秒讲清氮化镓的工作原理" --render` smoke using a fresh output directory: 172.394 s wall time on shared cloud Linux with Chromium 158 (SwiftShader), eSpeak NG 1.52.0 and FFmpeg 7.1.6. H.264, 1920×1080, 30 fps, 240 decoded frames. 48 kHz AAC and video both start at 0.000 s and end at 8.000 s. File size 959,164 bytes. FFmpeg full decode, three sampled frames and audio reviewed. SRT, actor and narration cuts: 0–4 and 4–8 s; decoded cue correlations 0.999815 and 0.999926. Not a realtime performance benchmark or forced phoneme alignment.
- [x] 2.4 `openspec validate --all --strict --json` and `openspec validate --archived`.
- [ ] 2.5 Verify GitHub Actions on the final integration SHA and separately validate physical devices before release. No hosted browser encoding or real-device claim.
