## 1. Verify
- [x] 1.1 Record navigation and playback failures on Alpha 14.1.
## 2. Implement
- [x] 2.1 Add accessible shortcuts and live playback using existing controls.
- [x] 2.2 Confirm touch sizes, native timing/app errors and keyboard return in Chromium and WebKit.

## Verification
- On the original c425567af70c079e19b9dd35fc2e1f16e05bd2a5, both new cases failed in both browsers (four failures). The native summary started at y=2000/2004 on a 390 × 844 viewport in Chromium/WebKit.
- On the production build the monitor shortcut measured 79 × 44 at y=128. All five destinations/actions measured at least 47 px on 320 and 390 widths and 44 px at 1280, with no horizontal overflow. The preview status remains legible.
- Typecheck and build passed. Initial integration passed 28/28 scoped Playwright tests, including real face keyframes, recorded pause calibration, undo and reload in Chromium. After tightening the narrow monitor spacing, reran 6/6 phone navigation, playback and timeline scenarios in Chromium and WebKit. The tests check the playhead and UI state, not audible sound quality. Browser viewports are emulated, not physical iPhones.
- No changes to playback drivers, recognition, rendering or project persistence; no separate audio player or automatic voice generation.
