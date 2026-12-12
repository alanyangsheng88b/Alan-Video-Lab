## Context
The editor rebuilds lanes for committed changes. Desktop uses native drag and drop; touch uses pointer capture. History snapshots include the complete project, so pushing a no-op also discards redo.

## Decisions
- Keep existing drag payloads for the media library. Record a local source for internal clip drags and subtract the initial pointer offset before snapping. Reject changes on locked or incompatible tracks.
- Share the trim delta between preview and commit. Quantize the delta, not absolute clip time, to preserve imported timings; enforce the source offset and 0.1 s duration bounds. Cancel locally rather than re-rendering every lane.
- Cache playhead nodes for one lane generation and move them via transforms. Preserve synchronous transport updates, including one-frame stepping, while skipping unchanged display values.

## Risks and rollback
Keep pointer state transient. A click after the pointer release must not turn a no-op trim into a selection redraw. Verify locked tracks and redo in the real editor. Revert the feature commit if native dragging or transport regresses; no project migration is needed.

## Endpoint follow-up
A terminal playhead denotes a boundary, not an extra video frame. Only adapt the paused preview sample to the last valid export index. Do not clamp every clip, modify half-open cuts or fades, or change empty-project rehearsal, export clocks, or the restart condition.
