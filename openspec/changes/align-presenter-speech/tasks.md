## 1. Regression
- [x] 1.1 Reproduce the missing syllable after splitting a real presenter clip in Chromium.
- [x] 1.2 Add unit coverage for cropped clips, stale envelopes, malformed input and stereo PCM with source trims.

## 2. Implementation and verification
- [x] 2.1 Route the existing editor input to source-aware import and add an explicit narration pause action.
- [x] 2.2 Verify seeking, undo, save/restore, bounded key counts, typecheck, build and strict OpenSpec.
- [ ] 2.3 Check exact-head CI, physical target devices and owner review separately before production.

## Evidence on the isolated feature branch

- Base: [afca538](https://github.com/alanyangsheng88b/Alan-Video-Lab/commit/afca538c3ec2f8a33c68d4b7666ee680e96d2b2a). In cloud Chromium the new tests initially read 0 instead of 0.85 at 5.55 s after a 5 s split, and 0.151 instead of 0.85 on a guided script with stale intensity.
- After: 97/97 passed via `node --import tsx --test tests/core.test.ts tests/scene-ir.test.mjs tests/alan-asset.test.mjs`. Typecheck, Vite build and OpenSpec 2.4.0 strict checks passed. Chromium with software rendering: both cases in `tests/face-timing.spec.ts` plus the original face import and editor panel cases passed. WAV fixture: a synthetic tone with a 600 ms silent gap, not recorded speech.
- Optional `node tests/face-timing.bench.mjs`: 60 s of already-decoded 16 kHz dual-mono tones, five warmups and 30 measured runs; 242 keys and zero gate-state mismatches over 1,800 and 3,600 timeline samples at 30/60 fps. One shared cloud run: 7.23 ms p50, 11.42 ms p95, excluding decode and rendering. Not a frame-rate or lip-reading accuracy result.
- Check [branch Actions](https://github.com/alanyangsheng88b/Alan-Video-Lab/actions?query=branch%3Afeature%2Falpha14-face-engine) against the exact commit. These local checks are not target-device, hosted deployment, Mandarin speech alignment or production acceptance.
