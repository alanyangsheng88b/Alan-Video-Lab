## 1. Diagnose
- [x] 1.1 Reproduce in the natural performance using the original GLB and actual browser output at c425567.
- [x] 1.2 Capture RED regression for hip continuity around every contact switch.

## 2. Correct
- [x] 2.1 Ease balance transfer while preserving stance targets, explicit IK and deterministic playback.
- [x] 2.2 Repeat measurements and visual comparison, unit/browser checks, build, typecheck and OpenSpec validation.

## Evidence

- RED at c425567: the new test reported a 0.094181879 scene-unit hip discontinuity. On the unchanged 65-bone rig, the largest shift across 13 contact switches (±1 µs) is now 0.000001959. Peak 60 Hz hip displacement over 3–9 s fell from 0.101859 to 0.017531 scene units (−82.8%). Maximum horizontal locked-foot speed stayed at 0.074206 units/s and maximum anchor error at 0.007132 units. These are motion diagnostics, not a claim of zero slip.
- Chromium, natural performance demo at 1280×720/60: captured 43 matched editor frames (444–486) per build with identical time, size and presenter root position. In frames 464→465 the horizontal centroid of the cap top (x [500,710), y [214,248), red > 25) moved 8.60 px before vs 0.13 px after. This fixed-view image proxy is specific to this shot.
- Local verification: 100 node tests across core, scene IR and Alan assets; 5 Chromium editor tests covering NLA, locked-foot pose, running and pointing, hand edits and pinch; typecheck, build and strict OpenSpec validation.
