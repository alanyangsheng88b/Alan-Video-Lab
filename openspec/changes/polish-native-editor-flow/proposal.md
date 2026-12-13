## Why
The single-page editor needs more predictable precision, faster visual feedback, and an easier way to see the entire cut without navigating elsewhere.

## What Changes
- Quantize a clip midpoint despite pixel rounding, and keep unchanged clip/ruler nodes while repositioning.
- Preview the same touch snap that will commit, moving only the drag preview and updating it once per display frame.
- Add Fit Timeline beside zoom and explain whether snap is enabled; neither changes the document or undo history.
- Keep face-panel regression tests on the new history behavior while still proving the real edit is undone.
- Keep the native editor and all previously published sites, and build an independent private preview.

## Capabilities
### Modified Capabilities
- `timeline-gestures`: clipping precision, snapped previews and navigation ergonomics.

## Impact
Editor, quick tools and browser/unit coverage. No project schema, rendering quality or production changes.
