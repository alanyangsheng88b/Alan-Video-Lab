## 1. Production
- [x] 1.1 Confirm native duration totals and match the exact PCM by hash.
- [x] 1.2 Implement bounded local generation and compile editable curves.
- [x] 1.3 Test on real stock Mandarin voice output, pauses and tampered inputs.
- [ ] 1.4 Verify exact GitHub CI, real devices and human review before rollout.

## Verification on the feature branch
- Base [c425567](https://github.com/alanyangsheng88b/Alan-Video-Lab/commit/c425567af70c079e19b9dd35fc2e1f16e05bd2a5). New tests initially could not resolve the absent adapter. With it: 101/101 Node tests, typecheck and Vite build passed in the cloud. Normal CI uses generated signals; no network voice, model or private data is required.
- Separate local integration with the verified full model: 1/1 passed, stock Mandarin “妈妈，爸爸发光。” produced 22 tokens and 129 native duration frames covering exactly 77,400 samples (3.225 s). Checked cropped actor placement, incompatible voice, unknown text, paired hash and no overwrite.
- Eight normalized GaN cues: 361 initial/final symbols, 193 tone markers and 41 control/punctuation entries. 2,122 frames × 600 = 1,273,200 native samples (53.05 s before padding). A second run had matching token durations for all eight lines but different PCM checksums. Never mix outputs across runs.
- Additional cloud Chromium/SwiftShader production-project smoke: 16/16 active and quiet seek samples (two per cue) matched expected six-weight vectors within 0.002 after JSON import at 30 fps. This tests playback parity, not human lip-reading or device acceptance. [Exact-head CI](https://github.com/alanyangsheng88b/Alan-Video-Lab/actions?query=branch%3Afeature%2Falpha15-speech-alignment) is separate.
