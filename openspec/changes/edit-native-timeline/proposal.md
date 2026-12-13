## Why
A beginner should see what is selected, where the cut lands, and how to recover without opening a second editor. The existing timeline offers a split command even at invalid points, separates selection from a mouse drop, and discards selection during undo.

## What Changes
- Keep the original tracks, playhead, inspector, media assets, history and toolbar.
- Expose direct scrubbing, contextual cut guidance, frame-accurate keyboard operation and selected trim grips.
- Keep a local edit anchored to one clip and carry valid clip-bound feedback with the same source frames.

## Capabilities
### Modified Capabilities
- `timeline-gestures`: selection, edit targeting, history, scrubbing and clip-bound feedback.

## Impact
Native editor, scale, interaction helpers and tests. No additional workspace, file migration, remote provider or deployment.
