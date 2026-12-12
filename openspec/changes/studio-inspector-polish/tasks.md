## 1. Reproduce
- [x] 1.1 Verify regression cases against Alpha 12.
## 2. Improve and verify
- [x] 2.1 Isolate the control grid and preserve the native disclosure.
- [x] 2.2 Make section jumps keyboard accessible and timing immediately editable.
- [x] 2.3 Run typecheck, production build, strict specs and both layout engines.

## Verification (Alpha 12 baseline 161efd0, isolated shell changes)
- Before: both engines failed the two new browser cases. At 390px, guidance occupied 92px of a 358px recording panel. The selected duration had intersection ratio 0. An additional clearance test in the first candidate exposed the next disclosure overlapping property content by >1000px in both engines.
- After: production build passed. Playwright: 19/19 (8 mobile/resize cases per Chromium and WebKit, plus Chromium parameter edits/subtitles/undo, real recording and joystick). Recording guide widths at 320/390/820 CSS px: 270/340/770px in both engines. Tested insertion of a 2s point action, changing duration to 1.5s, section jumps, Escape focus return, desktop resize, and non-overlapping property content. WebKit screenshots manually checked for readable dark selects.
- TypeScript and pinned strict OpenSpec validation passed (7/7). These are browser viewports, not physical iPhone/iPad/Mac tests. No production deployment or release version changes in this workstream.
