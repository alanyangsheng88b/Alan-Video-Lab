## 1. Reproduce
- [x] 1.1 Inspect the existing CLI and editor project export on 34ef300.
- [x] 1.2 Capture the missing option with a real local render and failing regression checks.

## 2. Deliver
- [x] 2.1 Validate the explicit WAV and isolate a single narration clip.
- [x] 2.2 Encode AAC with the actual source timing, preserving the silent path.
- [x] 2.3 Verify H.264, AAC, decoded signal and silence windows, duration, rejection cases and unchanged defaults.
- [x] 2.4 Run unit tests, typecheck, build and OpenSpec strict validation.
- [ ] 2.5 Check integrated GitHub Actions before release.

## Local validation against 34ef300
- Red: two new unit checks failed before implementation; the real renderer interpreted `--narration` as an invalid fps.
- Green: 93/93 Node tests, 11/11 strict OpenSpec checks, typecheck and production build passed. `node --test tests/narration-render.integration.mjs` passed with local Chromium and FFmpeg. A generated 440 Hz test tone is not a spoken voice.
- Silent default: one H.264 video stream. A 0.12 s WAV on a 0.20 s (6-frame) visual yielded H.264 + 48 kHz AAC; decoded signed 16-bit PCM RMS was 4245.11 in the tone and 0 in its padded tail. A 0.50 s visual at 60 fps (30 frames) with a trimmed and delayed recording at half gain yielded before/middle/after RMS 0 / 2121.22 / 0. Invalid WAV was rejected before creating the output.
- No hosted browser AAC, online TTS, device or deployment claim.
