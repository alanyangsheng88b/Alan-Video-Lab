## 1. Product evidence

- [x] 1.1 Exact [PR #25](https://github.com/alanyangsheng88b/Alan-Video-Lab/pull/25) baseline `7d73b78f5766e6c30cd9143aee69f8cc55d1f690`: incomplete SwiftShader cannot create WebGL2 and paints no pixels. Complete vendor extraction of the identical browser executable produces genuine pixels; WebKit independently does too.
- [x] 1.2 Retain the unchanged five-second marker expectation and assert varied real canvas pixels. Healthy Chromium/WebKit both passed at 1366×768.
- [x] 1.3 Discoverable on-canvas error and retry, cleared only by actual paint. Identical recovery test failed in both baseline browsers because the viewport message did not exist. Both candidate engines passed with genuine restored WebGL; project state unchanged. Baseline attempt that read the edit bridge before initialization was not counted as the RED result.
- [x] 1.4 Local Chromium actual UI opens, paints, plays/pauses, seeks, adds local image and subtitle, saves/reopens, exports 5.000s 1280×720 VP9/WebM with 150 decoded 30fps frames. WebKit export and physical device not claimed. Chromium targeted suite 9/9; supplemental WebKit regressions and exact-head CI tracked separately. Unit tests 447 passed, 2 existing skips; build, typecheck and pinned OpenSpec 2.4.0 strict passed.
- [ ] 1.5 Verify required exact-head remote CI, independent review, physical device and user-facing preview separately. Do not infer from local success or change any release gates.

## 2. Scope and evidence boundaries

`VIS-01 / UI-ED-03 / UI-ED-07`: improve preview failure and verify actual rendered pixels, not a renderer speedup. Keep the existing `UI-ED-09` mobile toolbar (subtitle and undo direct-touch regression) and original eight native tracks plus background proxy. Public preview asset, private high-quality Alan actor, physical iPhone, and each native codec are distinct evidence scopes. This patch does not touch renderer timing, model quality, production, protected branches, prior preview addresses, or existing acceptance thresholds.
