## 1. Baseline and RED
- [x] 1.1 Inspect native drop, touch move, trim, history and transport on 4c98fdb.
- [x] 1.2 Reproduce failures in Chromium at the editor entry point.

## 2. Implementation
- [x] 2.1 Retain the desktop pointer anchor and validate track changes.
- [x] 2.2 Quantize trims with project fps and ignore cancelled/unchanged gestures.
- [x] 2.3 Avoid redundant transport DOM work.

## 3. Verification
- [x] 3.1 Repeat pointer, transport and history tests and record observations.
- [x] 3.2 Run build, typecheck, unit tests and strict OpenSpec validation.

## Evidence (built editor, Chromium)
On the parent commit, all four initial regression tests failed. The same four passed after the change.

| Test at 28 px/s | Before | After |
| --- | --- | --- |
| Move the middle of a 4 s subtitle by 56 px | start 112 px | start 56 px |
| Extend the right edge by 4 px at 60 fps | 4.133333 s (8 frames added) | 4.15 s (9 frames added) |
| Click the handle, then Undo | lane replaced, clip remains | lane retained, clip removed |
| 60 identical input events at 2 s | 60 clock text mutations | 1 clock text mutation |

Playwright: 7 timeline tests plus 4 existing editor scenarios passed (local template, parameter/subtitle editing, mock scene revision and keyframes, 60 fps science project). Includes touch emulation and a dispatched pointer-cancel event, not physical device testing. The mutation count is not an FPS benchmark.

Build and TypeScript checks passed, including a separate strict check for the new Playwright file. Unit tests: 80/80 via Node with the tsx loader. OpenSpec 2.4.0 strict validation: 4/4. Full CI, release and production verification are separate gates.

## 4. Preview/export endpoint parity
- [x] 4.1 Reproduce the missing actor when the 30 s performance reaches its end in Chromium.
- [x] 4.2 Hold the last exportable sample and verify the end clock and restart at both frame rates.

Chromium via the built editor: both 30/60 fps endpoint tests failed on 3538004 (presenter position disappeared at 30 s), then both passed after the preview-only patch. Verified the 30 s clock and Play restarting near zero. This checks pose continuity at the boundary, not pixel equivalence between different texture resolutions.
