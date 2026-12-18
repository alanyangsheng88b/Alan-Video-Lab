## 1. Reproduce
- [x] 1.1 Read the Alpha 16 player, hit test, project history and save paths. Coordinate the note scope contract.
- [x] 1.2 Demonstrate absent monitor annotation workflow before implementation.

## 2. Implement and verify
- [x] 2.1 Build normalized SVG feedback on the real monitor and attach frame/time/track/object selectors.
- [x] 2.2 Persist validated annotations and expose a scoped event, review API, and clean still capture.
- [x] 2.3 Verify browser editing, restoration, responsive layout, malformed input and exact scope. Run project and spec checks.

## Evidence (isolated feature branch)
- Before: the base monitor had no review entry point. The first implementation reproduced two false targets: retaining a previously hit mesh after a redraw in empty space and silently selecting the next clip across a cut.
- After: four browser cases passed on Chromium and touch-enabled WebKit. Covered 60 fps inclusive scopes, unmodified canvas bytes, still capture, undo/redo, local and portable JSON round trips, malformed input, responsive rotation, direct 3D ray hits, manual override, and explicit reselection at a cut. Added a separate 30 fps template-camera case.
- Typecheck, build, 117 existing unit tests and 26 strict OpenSpec entries passed. These are local browser engines, not physical iPhone/iPad or an end-to-end export measurement. Proposal acceptance belongs to the integrated review tests.
