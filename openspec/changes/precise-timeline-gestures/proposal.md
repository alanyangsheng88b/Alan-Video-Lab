## Why
A clip grabbed in the middle jumps when dropped. Trims round against 30 fps even in a 60 fps project, and clicking an edge without moving it can consume an undo step. During playback the editor also searches the document for every playhead on every tick.

## What changes
- Preserve the clip grab point, existing track restrictions, and snap rules.
- Preview and commit a trim on the same project-frame grid. A cancelled or unchanged edit must not rebuild the timeline or consume history.
- Keep the eight playheads in step with seeks without repeated document-wide selection or redundant clock changes.
- Exercise the built editor with real pointer input and check undo, redo and playback.

## Capabilities
### New Capabilities
- `timeline-gestures`: Precise, undoable clip edits and efficient transport feedback.

## Impact
Bounded to timeline interactions and Playwright regression tests. No asset, storage, export, or public project-format changes.
