## 1. RED
- [x] 1.1 Inspect real audio decode, lane refresh, gesture and save behavior on afca538.
- [x] 1.2 Measure baseline canvas writes and verify the trim window and late decode behavior in Chromium.

## 2. Implementation
- [x] 2.1 Reuse bounded waveform canvases without serializing view state.
- [x] 2.2 Update decoded clips in place and preview changed trim offsets.

## 3. Verification
- [x] 3.1 Re-run browser regressions on real PCM, including zoom, split, undo, playback and trim.
- [x] 3.2 Verify build, typecheck, units and strict OpenSpec.

## Measurement
Built the baseline afca538c3ec2f8a33c68d4b7666ee680e96d2b2a and the patch, using the same Chromium and a 5 s stereo WAV: 2.5 s of silence followed by a 440 Hz tone on the right channel only. Initial decoded 140 × 24 waveform pixels were byte-identical (raw RGBA SHA-256 6482e7f0bc149e2b34ae9ec6da85fe2879c4d465c16adcb85f83f37c879ebc29).

| Editor operation | Before | After |
| --- | ---: | ---: |
| Four mute toggles, one clip: waveform column draws | 560 | 0 |
| Same, four clips (three duplicates): waveform column draws | 2240 | 0 |
| Drag the left trim by 70 px, before release: raster width | 140 | 70 |
| Nontransparent rows in the first quarter after removing silence | 2 | 20 |
| Waveform count when PCM delivery is delayed until playback | 0 | 1 |

Only fillRect calls on waveform canvases were counted. These are not whole-editor render or FPS measurements. Initial decode, the 64 MiB analysis cutoff, 512 peak bins, and the 1024 px raster cap are unchanged. The delayed-delivery test pauses the decoded result, not the browser's PCM decoder. The original code failed all three new tests in Chromium. The patch passed all three in Chromium and WebKit (Linux, not physical iOS), strict TypeScript checking, 93 unit tests, build and OpenSpec strict validation (12 items).
