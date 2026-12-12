## 1. Reproduce
- [x] 1.1 Sweep six topics and 55 durations on 4c98fdb. Trace the 31-second GaN failure to a scene endpoint outside the declared range.
- [x] 1.2 Record failing tests for short narration and exact scene boundaries.

## 2. Implement and verify
- [x] 2.1 Correct scaling without relaxing Scene IR validation; fit complete Chinese cues to duration.
- [x] 2.2 Check authored and exported cue continuity for all 330 combinations, including the original 60-second GaN storyboard.
- [x] 2.3 Verify editor generation, rendering and JSON export in Chromium. Run unit tests, typecheck, build and strict OpenSpec validation.
- [ ] 2.4 Check integrated GitHub Actions, target-device and deployment evidence before release.

## Evidence (local branch against 4c98fdb)
- Red: all three new unit checks failed; Chromium returned `Scene IR: number out of range` instead of a 31-second timeline.
- Green: 83/83 Node tests passed (including the 330-case sweep), typecheck and production build passed, strict OpenSpec validation 4/4. Three Chromium checks passed: 31-second generation → JSON download → reopen → final shot, original 60-second timeline, and 4:3/60 fps save/reload.
- Local Chromium + FFmpeg rendered a 6-second GaN clip (1280 × 720, H.264, 180 frames at 30 fps, silent). Manual frame review shows the original presenter position partly behind the device; this needs separate framing work.
- No external model, paid voice, hardware-device testing or production deployment is implied by these checks.
