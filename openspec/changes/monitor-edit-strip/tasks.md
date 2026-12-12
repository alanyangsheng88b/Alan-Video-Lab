## 1. Reproduce
- [x] 1.1 Measure the baseline in Chromium and WebKit.
## 2. Verify
- [x] 2.1 Update monitor and timeline presentation without replacing original editor actions.
- [x] 2.2 Run browser, build and spec checks.

## Verification (isolated afca538c base)
- Red: four failures across Chromium and WebKit. At 390×844 the two-row edit header occupied 106px with a narrowest button of 38px. At 1440×900 monitor controls were 31px tall; visible canvas heights were 261px and 250px respectively.
- Green: production build and 4/4 new real browser cases passed. The compact strip occupies 59px and its smallest button is 57×48px at 390px and 46×48px at 320px. The 390px viewport includes the recording shortcut. At 1440×900 the canvas is 321px (Chromium) or 320px (WebKit), the minimum tool size is 44px and no tested toolbar overflows at widths 1025, 1280 or 1440. Verified real subtitle insertion, splitting, zooming, duplication, deletion, collapse/fullscreen transitions, active transforms and retained settings after resize.
- TypeScript and pinned OpenSpec strict validation passed (12/12). Results are browser viewports, not physical devices or a rendering performance claim.
