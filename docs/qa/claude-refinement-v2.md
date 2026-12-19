# Claude Refinement V2 · first implementation slice
Parent GitHub candidate: 93d2f35669c73f04dc6ef5c17ca54fa33e0a1fa7 (draft PR #22). Separate branch/candidate; no existing preview, release branch or project migration is changed.

| Area | Evidence/gate |
| --- | --- |
| Character navigation | PR #22 run 50437018120: 273 passes / 2 failures / 2 skips; both browsers failed the existing 1366×768 workspace hit requirement prior to editing. Browser measurements showed 60×28 vs the minimum 40. The new navigation target token restores the minimum without modifying source tests or other controls. |
| Stage layout | A matched scope removes a stale second-nav allocation when docked. Calculate effective picture from actual canvas and native aspect ratio, not its letterbox. |
| Timeline | Tight desktop layout removes the inherited vertical cap. A real Chromium/WebKit regression asserts nine full compact rows at 1440×900 (unexpanded); existing physical track IDs, context menu, playback, edit history and geometry remain unchanged. |
| Local media | Real files, decoded native thumbs/peaks, search by name, filter by format, two columns on desktop. Filtering changes view only; specialized workspace borrows the same list. Click and drag still call native actions. |
| Product boundary | Independent asset workspaces remain intact. This is one live local-media shelf, not eight finished catalogs; more inspector/visual work remains. Private model/voice, a 30-second authored V11.3 mixed project, true device and full CI remain separate gates. |

No new third-party download, inference or billing path.
