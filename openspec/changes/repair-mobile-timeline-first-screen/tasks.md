## 1. Narrow product slice
- [x] 1.1 Freeze UI-ED-09 scope and reproduce compact landscape clipping on the exact PR #24 candidate.
- [x] 1.2 Make the existing toolbar reachable on initial landscape view.
- [x] 1.3 Verify physical coordinate touch in simulated browser, native add/undo, nine lanes, and unaffected portrait/desktop regressions.
- [ ] 1.4 Record before/after evidence and independent review; keep physical device and final owner acceptance open.

### Evidence status

Exact baseline `53a1bbfd6ede29b353d759a2f793389e6ad2dfe5`: new direct-touch test rejected bottom y=425 at height 390 in both Chromium and WebKit; unrelated desktop canvas data-painted-time locally failed unchanged on baseline and candidate in Chromium. Candidate direct-touch regression passed both engines. This is a simulated viewport, not physical-iPhone acceptance. Full VIS-01, independent/owner release checks, and all other protected features remain open.
