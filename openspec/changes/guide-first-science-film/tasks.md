## 1. Verify
- [x] 1.1 Inspect the Alpha 12 science panel, timeline, media persistence and export restrictions.
- [x] 1.2 Reproduce the missing quick-start route and add failing duration, draft editing and browser regressions.

## 2. Deliver
- [x] 2.1 Implement local topic and duration selection, review and optional recorded narration.
- [x] 2.2 Append atomically and verify project persistence, preview and export behavior.
- [x] 2.3 Run focused Chromium, unit, typecheck, build and strict OpenSpec validation.
- [ ] 2.4 Verify integrated CI and device results before release.

## Local evidence against 161efd0
- Red: both new unit checks failed without the module; Chromium could not find the guide launcher.
- Green: 86/86 unit tests, typecheck, production build and strict OpenSpec 7/7. Chromium: Chinese prompt, script edit, JSON download, playback and undo; 390 × 844 viewport: invalid topic cancellation, append, one-second WAV test tone, save and reload. The audio fixture is not synthesized speech. The file picker is localized to avoid conflicting native and custom labels.
- No external model, paid voice, device acceptance or production change. MP4 requires existing browser codec support.
