# Opt-in authored WAV export audio windows

Current direct browser export uses the existing shared frame/sample clock and mux. A previous bounded audio option windows the mixed output but still calls full-file `decodeAudioData(await file.arrayBuffer())`. This candidate adds an explicit programmatic `exportVideo({...options, boundedWavAudio:true})` option to use the existing authored PCM16 RIFF reader instead. It is not enabled by the editor or any existing default. The direct browser limit remains 120 seconds; this is not ten-minute delivery.

**Supported:** authored 48 kHz PCM16 mono/stereo RIFF WAV, existing integer clip start/offset/duration/gain, explicit silent pictures, same source Blob reused across clips. Each output block uses at most 48,000 sample frames and existing bounded reader checks; the encoder consumes ordinary stereo AudioBuffer blocks on the existing video progress coordination. Existing `boundedAudio` and normal export are unchanged. Unsupported WAV headers, source-audio video, motion sound, missing assets, bad trims and cancellation are rejected, not silently converted to silence or fallback. Source PCM bytes are not all materialized on the candidate path. The mux and output target can still consume memory; no claim of globally bounded browser export.

## Scoped verification

Run:
```sh
node --check src/export.js
node --check src/audio-wav-window.mjs
node --test tests/native-wav-export-plan.integration.mjs
```

Actual Node 24.24.0 and FFmpeg 7.1.6 execution: three targeted tests passed. Synthetic public nonmusic pulses in a 75-second mono and 2-second stereo source are mixed over a 2.1-second timeline, across the 1-second window boundaries. All 201,600 stereo samples match the existing mixer fed independently FFmpeg-decoded source PCM exactly, including overlap, gain, duplicate Blob and silence. Mono source 7,200,044 bytes, 96,044 source bytes read; stereo 384,044 bytes, 192,044 source bytes read; no full Blob read. Unsupported input and in-flight cancellation produce no false PCM. These are sample-accurate helper results, **not actual encoded WebCodecs output or hardware sound**.

## Exit / next acceptance

This candidate is ready for code review and real browser integration testing, not default promotion. The focused environment lacked the existing mediabunny/Playwright dependency cache and Chromium executable, so no new dependencies were downloaded and real browser mux remains unverified. The next distinct test is a sandboxed supported browser running the actual opt-in exporter with the same synthetic authored WAV project for a short 2.1-second WebM/MP4 output, verify frame/packet counts, stereo track and decoded PCM tolerance/PTS at the output codec boundary, test cancellation and unsupported source behavior before any promotion; compare the legacy path under the same conditions. No need to re-encode the already accepted 75-second caption-only fixture or render 600 seconds for this increment. Preserve existing mode on any unsupported or failed integration result.
