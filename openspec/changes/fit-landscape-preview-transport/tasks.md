## 1. Evidence and application

- [x] 1.1 Audit exact [PR #26](https://github.com/alanyangsheng88b/Alan-Video-Lab/pull/26) `69292cefba556b6364d269488c756db9b0c8cf15`. At 844×390, settled folded chrome starts the editor at y104; the inherited `src/alpha2-editor.css` 64px deduction leaves monitor and timeline ending at y430. Idle native Play and Seek touch targets y381–425, only 9px in view.
- [x] 1.2 Identical touch contract RED in Chromium 158 and Playwright WebKit 27.2 on the imported project (both `#play` bottom y405 > viewport bottom y390 after status row; not startup or earlier file-input selector error).
- [x] 1.3 One presentation-only change. GREEN 4/4 across the two engines: real coordinate Play → Pause → distinct Seek pixels; existing original touch subtitle/undo, nine-lane identity/order retained. Local build and strict OpenSpec 2.4.0 passed. No browser wait, scene, playback, renderer, timeline layout or project data source changes.
- [ ] 1.4 Record targeted desktop/portrait and first-frame recovery evidence, exact remote CI, independent review and any physical-device evidence separately. No release claim or old preview replacement.
