## 1. Verify
- [x] 1.1 Reproduce the absent 12-pose UI and channel editor against Alpha 15.
## 2. Implement
- [x] 2.1 Add accessible pose cards, intensity and channel controls using real runtime capabilities.
- [x] 2.2 Synchronize live crop, shared history and keyframe navigation.
## 3. Validate
- [x] 3.1 Test actual editor entry on phone and desktop and a generated in-memory GLB with moving and stationary targets. Do not commit model assets.

## Verification
- Baseline `927b3aec8bf890a6443b8dee49d790d72bbdf26b`: before implementation four checks failed (missing gallery on both browsers, wink state and independent jaw controls). The UI branch then fast-forwarded to the tested engine `1d045f6fdffc9c9344ffdcc9897aa86d172f5a4c`.
- Build, typecheck and strict OpenSpec passed. `node --test tests/face-expressions.test.mjs tests/alan-asset.test.mjs tests/scene-ir.test.mjs`: 109/109 passed.
- Chromium and WebKit passed the real model palette, current-frame crop, 50% strength (0.275 keyed smile), undo and local file import tests. The GLB test extends the repository's calibrated body geometry in memory. The four moving channels are measured, a zero-motion eyelid stays disabled, jaw 0.63 is applied, and subsequent imported jaw animation owns the channel. It does not depend on or distribute any private model.
- The twelve distinct pose cards occupy three rows at widths 320 and 390, two at 1280. Minimum dimensions were 63, 76 and 76 CSS px respectively, with no panel overflow. The default model only enables calm and smile. The local test fixture also enables a reduced laugh. This is a capability test, not a claim of twelve full-fidelity performances or physical iOS coverage.
- The face preview had sampled the preceding screen frame against current projected bones. Passing the current preview buffer corrected an observed clipped cap/face in the phone capture. The regression checks the centered lit face in the real crop; no second renderer was added.
- Final focused Playwright result: 15/15 passed (10 Chromium, 5 WebKit), including prior frame, timing, recording calibration, import, save/reload and mobile navigation coverage.
