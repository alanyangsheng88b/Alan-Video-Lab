## 1. Interaction
- [x] 1.1 Reproduce native targeting and history gaps on the production studio base.
- [x] 1.2 Add selected-clip feedback, ruler scrubbing, keyboard transport and cut guards.
- [x] 1.3 Verify source-relative edits, history and unchanged neighboring clips.

## 2. Evidence
- [x] 2.1 Check unit, type, build and browser tests. Distinguish emulation from hardware.

## 3. Focused verification
- [x] 3.1 On efcbe9b, the native tests failed on missing selection identity and a drag still reading frame 0 rather than 90 before release.
- [x] 3.2 On 51e5686: Chromium 14/14 (timeline, native targeting, endpoints and waveform); Linux WebKit 2/2 native targeting; core + new timeline tests 12/12; typecheck, Vite build and OpenSpec strict validation passed.
- [x] 3.3 Staged single-workspace build with timeline fold: Chromium and Linux WebKit each verified five common rows, eight when expanded, six after adding a label, actual subtitle text, history restoration and eight visible rows on the ordinary unbundled route. No hardware or live deployment claims.
